const { app, ipcMain, safeStorage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const GOOGLE = 'generativelanguage.googleapis.com';
const OLLAMA = 'http://127.0.0.1:11434';
const SYSTEM = 'Write a short narrated video of 5 scenes: {"scenes":[{"layout":"title|bullets|number|quote","heading":"short","items":["bullets only"],"narration":"one or two sentences"}]}. For number or quote, the heading is that number or quote.';

const file = () => path.join(app.getPath('userData'), 'settings.json');
function load() {
  const defaults = { provider: 'ollama', models: { gemini: 'gemini-4-live' }, keys: {}, baseUrl: 'https://api.openai.com/v1' };
  try {
    const saved = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return { ...defaults, ...saved, models: { ...defaults.models, ...saved.models } };
  } catch { return defaults; }
}
const store = (s) => fs.writeFileSync(file(), JSON.stringify(s));
const view = (s = load()) => ({ provider: s.provider, model: s.models[s.provider] ?? '', baseUrl: s.baseUrl, hasKey: !!s.keys[s.provider] });

function key(s) {
  if (!s.keys[s.provider]) throw new Error('Add your API key in AI settings.');
  return safeStorage.decryptString(Buffer.from(s.keys[s.provider], 'base64'));
}

async function request(url, options = {}) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(300000), ...options }); }
  catch { throw new Error(url.startsWith(OLLAMA) ? 'Ollama is not running. Install it from ollama.com or choose another provider.' : 'Could not reach the AI service. Check your internet connection.'); }
  if (!res.ok) throw new Error(`The AI service returned error ${res.status}. Check your key and model.`);
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}
const post = (url, body, headers = {}) => request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

// Live models answer with speech, so the script is collected through a function call.
function live(model, apiKey, prompt) {
  const text = { type: 'STRING' };
  const scene = { type: 'OBJECT', properties: { layout: text, heading: text, items: { type: 'ARRAY', items: text }, narration: text }, required: ['layout', 'heading', 'narration'] };
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`wss://${GOOGLE}/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`);
    const done = (error, value) => { clearTimeout(timer); ws.close(); error ? reject(new Error(error)) : resolve(value); };
    const timer = setTimeout(() => done('Gemini Live did not answer in time.'), 90000);
    const send = (data) => ws.send(JSON.stringify(data));
    ws.onopen = () => send({ setup: {
      model: `models/${model}`,
      generationConfig: { responseModalities: ['AUDIO'] },
      systemInstruction: { parts: [{ text: `${SYSTEM} Do not speak. Call save_script once with the result.` }] },
      tools: [{ functionDeclarations: [{ name: 'save_script', description: 'Save the video script', parameters: { type: 'OBJECT', properties: { scenes: { type: 'ARRAY', items: scene } }, required: ['scenes'] } }] }]
    } });
    ws.onmessage = async ({ data }) => {
      const message = JSON.parse(typeof data === 'string' ? data : await data.text());
      if (message.setupComplete) send({ realtimeInput: { text: prompt } });
      const call = message.toolCall?.functionCalls?.[0];
      if (call) done(null, JSON.stringify(call.args));
      else if (message.serverContent?.turnComplete) done('Gemini Live did not return a script.');
    };
    ws.onerror = () => done('Could not connect to Gemini Live. Check your key and internet.');
    ws.onclose = () => done('Gemini Live closed the connection. Check your key and model.');
  });
}

async function ask(s, prompt) {
  const model = s.models[s.provider] || (s.provider === 'ollama' && (await list())[0]);
  if (!model) throw new Error('Choose a model in AI settings.');
  if (s.provider === 'ollama') return (await post(`${OLLAMA}/api/generate`, { model, system: SYSTEM, prompt, format: 'json', stream: false })).response;
  if (s.provider === 'openai') {
    const messages = [{ role: 'system', content: `${SYSTEM} Reply with JSON only.` }, { role: 'user', content: prompt }];
    const reply = await post(`${s.baseUrl}/chat/completions`, { model, messages, response_format: { type: 'json_object' } }, { authorization: `Bearer ${key(s)}` });
    return reply.choices?.[0]?.message?.content ?? '';
  }
  if (model.includes('live')) return live(model, key(s), prompt);
  const reply = await post(`https://${GOOGLE}/v1beta/models/${model}:generateContent`, { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }, { 'x-goog-api-key': key(s) });
  return reply.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
}

async function list() {
  const s = load();
  if (s.provider === 'ollama') return (await request(`${OLLAMA}/api/tags`)).models.map((m) => m.name);
  if (s.provider === 'openai') return (await request(`${s.baseUrl}/models`, { headers: { authorization: `Bearer ${key(s)}` } })).data.map((m) => m.id).sort();
  const reply = await request(`https://${GOOGLE}/v1beta/models?pageSize=1000`, { headers: { 'x-goog-api-key': key(s) } });
  return reply.models.filter((m) => m.supportedGenerationMethods?.some((g) => /generateContent/i.test(g))).map((m) => m.name.replace('models/', ''));
}

const handle = (name, fn) => ipcMain.handle(name, async (_e, arg) => {
  try { return { value: await fn(arg) }; } catch (error) { return { error: error.message }; }
});

handle('settings-get', () => view());
handle('settings-save', ({ provider, model, apiKey, baseUrl }) => {
  if (!['ollama', 'gemini', 'openai'].includes(provider)) throw new Error('Unknown provider.');
  const s = load();
  s.provider = provider;
  if (model) s.models[provider] = model;
  if (baseUrl) s.baseUrl = new URL(baseUrl).href.replace(/\/$/, '');
  if (apiKey) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows cannot encrypt the key on this PC.');
    s.keys[provider] = safeStorage.encryptString(apiKey).toString('base64');
  }
  store(s);
  return view(s);
});
handle('models-list', list);
handle('models-pull', (name) => post(`${OLLAMA}/api/pull`, { model: name, stream: false }));
handle('models-delete', (name) => request(`${OLLAMA}/api/delete`, { method: 'DELETE', body: JSON.stringify({ model: name }) }));
handle('ai-write', async (prompt) => {
  const { parseScript } = await import('./shared.mjs');
  for (let attempt = 1; ; attempt++) {
    const reply = await ask(load(), prompt);
    try { return parseScript(reply); }
    catch (error) { if (attempt === 2) throw new Error(`The AI reply could not be used. ${error.message}`); }
  }
});

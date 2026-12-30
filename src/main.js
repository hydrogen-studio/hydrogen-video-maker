const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const OLLAMA = 'http://127.0.0.1:11434';

const TTS = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SetOutputToWaveFile($env:HVM_OUT)
$s.Speak([Console]::In.ReadToEnd())
$s.Dispose()`;

async function speak(text) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hvm-'));
  const out = path.join(dir, 'voice.wav');
  try {
    await new Promise((resolve, reject) => {
      const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(TTS, 'utf16le').toString('base64')], { env: { ...process.env, HVM_OUT: out }, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
      ps.on('error', reject);
      ps.on('close', (code) => (code === 0 ? resolve() : reject(new Error('Windows could not create the narration.'))));
      ps.stdin.end(text, 'utf8');
    });
    return await fs.readFile(out);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function ollama(route, body) {
  let res;
  try {
    res = await fetch(OLLAMA + route, body && { method: 'POST', body: JSON.stringify(body) });
  } catch {
    throw new Error('Ollama is not running. Install it from ollama.com, run "ollama pull llama3.2", or paste a script instead.');
  }
  if (!res.ok) throw new Error(`Ollama returned error ${res.status}.`);
  return res.json();
}

async function write(prompt) {
  const { parseScript } = await import('./shared.mjs');
  const model = (await ollama('/api/tags')).models?.[0]?.name;
  if (!model) throw new Error('Ollama has no model yet. Run "ollama pull llama3.2" and try again.');
  const system = 'Write a short narrated video. Reply with JSON only: {"scenes":[{"layout":"title|bullets|number|quote","heading":"short","items":["for bullets only"],"narration":"one or two sentences"}]}. Use 5 scenes. For number, the heading is the number. For quote, the heading is the quote.';
  for (let attempt = 1; ; attempt++) {
    const reply = await ollama('/api/generate', { model, system, prompt, format: 'json', stream: false });
    try { return parseScript(reply.response); }
    catch (error) { if (attempt === 2) throw new Error(`The AI reply could not be used. ${error.message}`); }
  }
}

app.whenReady().then(async () => {
  const smoke = process.argv.includes('--smoke');
  const win = new BrowserWindow({
    width: 1000, height: 800, show: !smoke, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  const handle = (name, fn) => ipcMain.handle(name, async (_e, ...args) => {
    try { return { value: await fn(...args) }; } catch (error) { return { error: error.message }; }
  });
  handle('write', write);
  handle('speak', speak);
  handle('save', async (ext, video, thumb) => {
    if (!['mp4', 'webm'].includes(ext)) throw new Error('Unknown video type.');
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: `video.${ext}`, filters: [{ name: 'Video', extensions: [ext] }] });
    if (!filePath) return null;
    await fs.writeFile(filePath, video);
    await fs.writeFile(filePath.replace(/\.\w+$/, '') + '.png', thumb);
    return filePath;
  });
  await win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (smoke) {
    try {
      const ready = await win.webContents.executeJavaScript('document.body.dataset.ready');
      if (ready !== 'yes') throw new Error('Screen script did not load.');
      if ((await speak('Hello.')).length < 1000) throw new Error('Voice file is empty.');
      app.exit(0);
    } catch (error) { console.error(error.message); app.exit(1); }
  }
});
app.on('window-all-closed', () => app.quit());

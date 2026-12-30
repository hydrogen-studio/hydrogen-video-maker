const $ = (id) => document.getElementById(id);
const say = (text) => { $('ai-status').textContent = text; };

function show(s) {
  $('provider').value = s.provider;
  $('model').value = s.model;
  $('base').value = s.baseUrl;
  $('key').value = '';
  $('key').placeholder = s.hasKey ? 'Key saved' : 'Paste your API key';
  $('key-row').hidden = s.provider === 'ollama';
  $('base-row').hidden = s.provider !== 'openai';
  $('ollama-row').hidden = s.provider !== 'ollama';
}
const save = async (extra) => show(await window.hvm.saveSettings({ provider: $('provider').value, ...extra }));
async function refresh() {
  const names = await window.hvm.listModels();
  $('models').replaceChildren(...names.map((name) => new Option(name)));
  say(`${names.length} models found. Click the Model box to pick one.`);
}
const run = (task) => async () => { say('Working...'); try { await task(); } catch (error) { say(error.message); } };

$('provider').addEventListener('change', run(async () => { await save(); $('models').replaceChildren(); say(''); }));
$('save').addEventListener('click', run(async () => {
  await save({ model: $('model').value.trim(), apiKey: $('key').value.trim(), baseUrl: $('base').value.trim() });
  say('Saved.');
}));
$('refresh').addEventListener('click', run(refresh));
$('pull').addEventListener('click', run(async () => {
  say('Downloading the model. This can take several minutes.');
  await window.hvm.pullModel($('model').value.trim());
  await refresh();
}));
let armed = '';
$('delete').addEventListener('click', run(async () => {
  const name = $('model').value.trim();
  if (armed !== name) { armed = name; say(`Click Delete again to remove ${name}.`); return; }
  armed = '';
  await window.hvm.deleteModel(name);
  await refresh();
}));
for (const chip of document.querySelectorAll('.chip')) chip.addEventListener('click', () => {
  $('prompt').value = chip.textContent;
  $('paste').checked = false;
  $('prompt').dispatchEvent(new Event('input'));
});
show(await window.hvm.getSettings());

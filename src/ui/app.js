import { parseScript, textScenes, captions, toSrt, LAYOUTS } from '../shared.mjs';
import { draw } from './draw.js';
import { startMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d');
const assets = []; // { name, image }
const narrations = new Map();
let scenes = [], selected = 0, mode = 'prompt';
let position = 0, playing = null, muted = false, busy = false, cancelled = false;

const say = (text) => { $('status').textContent = text; };
const check = () => { if (cancelled) throw new Error('Cancelled.'); };
const size = () => $('shape').value.split('x').map(Number);
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function narrate(text) {
  const voice = $('voice').value, rate = Number($('rate').value), key = `${voice}|${rate}|${text}`;
  if (!narrations.has(key)) {
    const wav = window.hvm.speak(text, voice, rate);
    narrations.set(key, wav);
    wav.catch(() => narrations.delete(key));
  }
  return narrations.get(key);
}

// Scene lengths are guessed from the word count until the narration exists.
const seconds = new Map();
const spokenFor = (scene) => seconds.get(`${$('voice').value}|${$('rate').value}|${scene.narration}`) ?? Math.max(2, scene.narration.split(/\s+/).length / 2.5);
const lengthOf = (scene) => spokenFor(scene) + 0.5;
const totalLength = () => scenes.reduce((sum, scene) => sum + lengthOf(scene), 0);
const startOf = (index) => scenes.slice(0, index).reduce((sum, scene) => sum + lengthOf(scene), 0);

function locate(at) {
  let start = 0;
  for (let i = 0; i < scenes.length; i++) {
    const length = lengthOf(scenes[i]);
    if (at < start + length || i === scenes.length - 1) return { i, t: Math.max(0, at - start) };
    start += length;
  }
}

function paint(target, index, time, extra = {}) {
  const scene = scenes[index];
  draw(target, scene, index, time, extra.caption ?? '', $('theme').value, { watermark: $('watermark').value.trim(), image: assets[scene.image]?.image, progress: extra.progress });
}

function showTime() {
  const total = totalLength();
  $('time').textContent = `${clock(position)} / ${clock(total)}`;
  $('seek').value = total ? Math.round((1000 * position) / total) : 0;
}

function frame(at, live) {
  position = at;
  showTime();
  if (!scenes.length) return;
  const { i, t } = locate(at);
  const spoken = spokenFor(scenes[i]);
  const caption = live && $('captions').checked ? captions(scenes[i].narration, spoken).find((c) => t >= c.start && t < c.end)?.text : '';
  paint(ctx, i, live ? t : Math.max(t, 1), { caption, progress: $('progress').checked && live ? at / totalLength() : undefined });
}

function refresh() {
  [canvas.width, canvas.height] = size();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  selected = Math.max(0, Math.min(selected, scenes.length - 1));
  const tiles = scenes.map((scene, i) => {
    const tile = document.createElement('button'), thumb = document.createElement('canvas'), label = document.createElement('span');
    tile.className = 'scene';
    tile.setAttribute('aria-pressed', i === selected);
    tile.setAttribute('aria-label', `Scene ${i + 1}: ${scene.heading}`);
    [thumb.width, thumb.height] = size();
    paint(thumb.getContext('2d'), i, 1);
    label.append(Object.assign(document.createElement('b'), { textContent: `Scene ${i + 1}` }), Object.assign(document.createElement('i'), { textContent: `${Math.round(lengthOf(scene))}s` }));
    tile.append(thumb, label);
    tile.addEventListener('click', () => { if (busy) return; stop(); selected = i; position = startOf(i); refresh(); });
    tile.addEventListener('dblclick', () => openEditor());
    return tile;
  });
  const add = document.createElement('button');
  add.className = 'add';
  add.textContent = '+ Add Scene';
  add.addEventListener('click', () => {
    if (busy || scenes.length >= 30) return;
    scenes.push({ layout: 'title', heading: 'New scene', items: [], narration: 'Describe this scene.' });
    selected = scenes.length - 1;
    changed();
    openEditor();
  });
  $('board').replaceChildren(...tiles, add);
  frame(scenes.length ? startOf(selected) : 0);
  $('estimate').textContent = scenes.length ? `Estimated Time: ~ ${Math.floor(totalLength())}s` : '';
  for (const id of ['edit', 'remove', 'play', 'make']) $(id).disabled = busy || !scenes.length;
}

function changed() {
  stop();
  $('json').value = scenes.length ? JSON.stringify({ scenes }, null, 2) : '';
  localStorage.setItem('scenes', $('json').value);
  position = startOf(selected);
  refresh();
}

function stop() {
  if (!playing) return;
  playing.stopped = true;
  playing.music?.stop();
  playing.audio.close();
  playing = null;
  $('play').classList.remove('on');
}

// Plays the storyboard from "from". With a recorder it also captures it.
async function run(from, { record } = {}) {
  stop();
  const session = { audio: new AudioContext(), stopped: false };
  playing = session;
  const { audio } = session;
  let recorder;
  try {
    const voices = [];
    for (const [i, scene] of scenes.entries()) {
      check();
      say(`Creating narration ${i + 1} of ${scenes.length}`);
      const wav = await narrate(scene.narration);
      if (session.stopped) return null;
      const voice = await audio.decodeAudioData(new Uint8Array(wav).slice().buffer);
      seconds.set(`${$('voice').value}|${$('rate').value}|${scene.narration}`, voice.duration);
      voices.push(voice);
    }
    const out = audio.createGain(), stream = audio.createMediaStreamDestination();
    if (record) out.connect(stream);
    else { out.gain.value = muted ? 0 : 1; out.connect(audio.destination); session.out = out; }
    const parts = [];
    let stopped;
    if (record) {
      const tracks = [...canvas.captureStream(30).getTracks(), ...($('audio').checked ? stream.stream.getTracks() : [])];
      recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: record.type, videoBitsPerSecond: Number($('quality').value) });
      recorder.ondataavailable = (e) => parts.push(e.data);
      stopped = new Promise((resolve) => (recorder.onstop = resolve));
      frame(0, true);
      recorder.start();
    }
    if ($('music').checked) session.music = startMusic(audio, out);
    const total = totalLength();
    const begin = audio.currentTime - from;
    voices.forEach((buffer, i) => {
      const start = startOf(i);
      if (start + buffer.duration <= from) return;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(out);
      source.start(begin + Math.max(start, from), Math.max(0, from - start));
    });
    $('play').classList.add('on');
    let thumb;
    for (let at = from; at < total; at = audio.currentTime - begin) {
      check();
      if (session.stopped) return null;
      const { i, t } = locate(at);
      session.music?.duck(t < voices[i].duration);
      frame(at, true);
      if (record) say(`Recording scene ${i + 1} of ${scenes.length}`);
      else say('Playing preview');
      if (!thumb && at > 0.7) thumb = canvas.toDataURL('image/png');
      await new Promise((resolve) => setTimeout(resolve, 33));
    }
    position = total;
    showTime();
    if (!record) { say('Preview finished.'); return null; }
    recorder.stop();
    await stopped;
    return { video: new Uint8Array(await new Blob(parts).arrayBuffer()), thumb: thumb ?? canvas.toDataURL('image/png') };
  } finally {
    if (recorder?.state === 'recording') recorder.stop();
    if (playing === session) stop();
  }
}

// One long job at a time, with editing locked and errors shown.
async function job(task) {
  if (busy) return;
  stop();
  busy = true;
  document.body.dataset.busy = 'yes';
  cancelled = false;
  const locked = ['script', 'make', 'edit', 'remove', 'play', 'apply', 'hear', 'theme', 'shape', 'voice', 'rate'];
  for (const id of locked) $(id).disabled = true;
  $('cancel').hidden = false;
  try { await task(); }
  catch (error) { say(error.message); }
  finally {
    busy = false;
    delete document.body.dataset.busy;
    for (const id of locked) $(id).disabled = false;
    $('cancel').hidden = true;
    refresh();
  }
}

const HINTS = {
  prompt: ['Describe your idea. The AI writes the script.', 'A beautiful sunset over a calm ocean, with a flying bird'],
  text: ['Your own words. Each line becomes a scene.', 'Type or paste the narration here'],
  image: ['Add pictures in Assets. Each line narrates one picture.', 'One line for each picture']
};
function setMode(next) {
  mode = next;
  for (const tab of document.querySelectorAll('[data-mode]')) tab.classList.toggle('on', tab.dataset.mode === mode);
  [$('hint').textContent, $('prompt').placeholder] = HINTS[mode];
  $('script').textContent = mode === 'prompt' ? 'Generate Script' : 'Make Storyboard';
  if (mode === 'image' && !assets.length) show('assets');
}
const count = () => { $('count').textContent = `${$('prompt').value.length} / 1000`; };

function show(page) {
  $('layout').dataset.view = page;
  for (const button of document.querySelectorAll('nav button')) button.classList.toggle('on', button.dataset.page === page);
}
for (const button of document.querySelectorAll('[data-page]')) button.addEventListener('click', () => show(button.dataset.page));
for (const tab of document.querySelectorAll('[data-mode]')) tab.addEventListener('click', () => setMode(tab.dataset.mode));
$('prompt').addEventListener('input', count);

$('script').addEventListener('click', () => job(async () => {
  const text = $('prompt').value.trim();
  if (mode === 'image') {
    if (!assets.length) { show('assets'); throw new Error('Add at least one picture first.'); }
    const lines = textScenes(text || assets.map((a) => a.name).join('\n'));
    scenes = assets.slice(0, 30).map((asset, i) => ({ ...(lines[i] ?? { layout: 'title', heading: asset.name, items: [], narration: asset.name }), image: i }));
  } else {
    if (!text) throw new Error('Type an idea first.');
    if (mode === 'text') scenes = textScenes(text);
    else {
      say('Writing the script');
      const result = await window.hvm.write(`${text}\n\nUse ${$('length').value} scenes. You may also use the layouts "timeline" (items are steps in order) and "comparison" (exactly two items).`);
      check();
      scenes = result;
    }
  }
  selected = 0;
  changed();
  say(`Storyboard ready: ${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'}. Press play, edit a scene, or export.`);
}));

$('make').addEventListener('click', () => job(async () => {
  const types = { mp4: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', webm: 'video/webm' };
  let ext = $('format').value;
  if (!MediaRecorder.isTypeSupported(types[ext])) ext = 'webm';
  [canvas.width, canvas.height] = size();
  const result = await run(0, { record: { type: types[ext] } });
  if (!result) return;
  const png = Uint8Array.from(atob(result.thumb.split(',')[1]), (c) => c.charCodeAt(0));
  let at = 0;
  const cues = scenes.flatMap((scene) => {
    const start = at;
    at += lengthOf(scene);
    return captions(scene.narration, spokenFor(scene)).map((c) => ({ text: c.text, start: start + c.start, end: start + c.end }));
  });
  const file = await window.hvm.save(ext, result.video, png, $('srt').checked ? toSrt(cues) : '');
  say(file ? `Saved to ${file}` : 'Not saved.');
}));

$('play').addEventListener('click', async () => {
  if (playing) { stop(); say('Paused.'); return; }
  cancelled = false;
  try { await run(position >= totalLength() - 0.1 ? 0 : position); }
  catch (error) { say(error.message); }
});
$('seek').addEventListener('input', () => {
  if (busy) return;
  stop();
  frame((totalLength() * $('seek').value) / 1000);
});
$('mute').addEventListener('click', () => {
  muted = !muted;
  $('mute').classList.toggle('on', muted);
  if (playing?.out) playing.out.gain.value = muted ? 0 : 1;
});
$('full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : $('player').requestFullscreen()));
$('cancel').addEventListener('click', () => { cancelled = true; say('Cancelling'); });

function openEditor() {
  const scene = scenes[selected];
  if (!scene || busy) return;
  stop();
  $('e-layout').replaceChildren(...LAYOUTS.map((name) => new Option(name)));
  $('e-image').replaceChildren(new Option('None', ''), ...assets.map((asset, i) => new Option(asset.name, i)));
  $('e-layout').value = scene.layout;
  $('e-heading').value = scene.heading;
  $('e-items').value = scene.items.join('\n');
  $('e-narration').value = scene.narration;
  $('e-image').value = assets[scene.image] ? scene.image : '';
  $('editor').returnValue = '';
  $('editor').showModal();
}
$('edit').addEventListener('click', openEditor);
$('editor').addEventListener('close', () => {
  if ($('editor').returnValue !== 'ok') return;
  const heading = $('e-heading').value.trim(), narration = $('e-narration').value.trim();
  if (!heading || !narration) { say('A scene needs a heading and narration.'); return; }
  const scene = { layout: $('e-layout').value, heading, narration, items: $('e-items').value.split('\n').map((v) => v.trim()).filter(Boolean).slice(0, 5) };
  if ($('e-image').value !== '') scene.image = Number($('e-image').value);
  scenes[selected] = scene;
  changed();
});
$('remove').addEventListener('click', () => { scenes.splice(selected, 1); changed(); say('Scene removed.'); });
$('apply').addEventListener('click', () => {
  try {
    scenes = parseScript($('json').value);
    selected = 0;
    changed();
    show('home');
    say('Script applied.');
  } catch (error) { say(error.message); }
});

$('files').addEventListener('change', async () => {
  for (const file of $('files').files) {
    try { assets.push({ name: file.name.replace(/\.\w+$/, ''), image: await createImageBitmap(file) }); }
    catch { say(`${file.name} could not be opened as a picture.`); continue; }
    const figure = document.createElement('figure'), thumb = document.createElement('canvas'), use = document.createElement('button'), caption = document.createElement('figcaption');
    const index = assets.length - 1, { image, name } = assets[index];
    thumb.width = 320;
    thumb.height = 180;
    thumb.getContext('2d').drawImage(image, 0, 0, 320, 180);
    caption.textContent = name;
    use.textContent = 'Use in selected scene';
    use.addEventListener('click', () => {
      if (busy || !scenes[selected]) { say('Make a storyboard first.'); return; }
      scenes[selected].image = index;
      changed();
      say(`Picture added to scene ${selected + 1}.`);
    });
    figure.append(thumb, caption, use);
    $('pictures').append(figure);
  }
  $('files').value = '';
  if (!busy) refresh();
});

for (const template of document.querySelectorAll('.template')) template.addEventListener('click', () => {
  if (busy) return;
  $('prompt').value = template.dataset.idea;
  $('prompt').dispatchEvent(new Event('input'));
  $('theme').value = template.dataset.style;
  $('shape').value = template.dataset.shape;
  setMode('prompt');
  show('home');
  refresh();
});

$('hear').addEventListener('click', async () => {
  const audio = new AudioContext();
  try {
    const source = audio.createBufferSource();
    source.buffer = await audio.decodeAudioData(new Uint8Array(await narrate('This is how your video will sound.')).slice().buffer);
    source.connect(audio.destination);
    source.onended = () => audio.close();
    source.start();
  } catch (error) {
    say(error.message);
    audio.close();
  }
});

$('studio').addEventListener('click', () => window.hvm.openStudio());

// Remember the video choices between launches.
const CHOICES = ['shape', 'length', 'theme', 'voice', 'rate', 'watermark', 'music', 'captions', 'progress', 'srt', 'format', 'quality', 'audio'];
const prop = (field) => (field.type === 'checkbox' ? 'checked' : 'value');
function restore(id) {
  const field = $(id), saved = localStorage.getItem(id);
  if (saved !== null) field[prop(field)] = field.type === 'checkbox' ? saved === 'true' : saved;
}
for (const id of CHOICES) {
  $(id).addEventListener('change', () => { localStorage.setItem(id, $(id)[prop($(id))]); if (!busy) { stop(); refresh(); } });
  restore(id);
}
window.hvm.voices().then((names) => {
  $('voice').append(...names.map((name) => new Option(name)));
  restore('voice');
  if ($('voice').selectedIndex < 0) $('voice').value = '';
}).catch(() => {});
window.hvm.freeSpace().then((bytes) => { $('disk').textContent = `${(bytes / 1024 ** 3).toFixed(1)} GB free`; }).catch(() => {});

// Pictures are not kept between launches, so their links are dropped.
try { scenes = parseScript(localStorage.getItem('scenes')).map(({ image, ...scene }) => scene); $('json').value = JSON.stringify({ scenes }, null, 2); } catch { scenes = []; }
setMode('prompt');
// update-ui.js restores the typed idea after this script runs.
setTimeout(count);
refresh();
document.body.dataset.ready = 'yes';

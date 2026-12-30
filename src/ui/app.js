import { parseScript, captions, toSrt } from '../shared.mjs';
import { draw } from './draw.js';
import { startMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d');
let cancelled = false;
const check = () => { if (cancelled) throw new Error('Cancelled.'); };
const narrate = (text) => window.hvm.speak(text, $('voice').value, Number($('rate').value));

async function record(scenes) {
  const audio = new AudioContext();
  let music, recorder;
  try {
    const out = audio.createMediaStreamDestination();
    const voices = [];
    for (const [i, scene] of scenes.entries()) {
      check();
      $('status').textContent = `Creating narration ${i + 1} of ${scenes.length}`;
      const wav = await narrate(scene.narration);
      voices.push(await audio.decodeAudioData(new Uint8Array(wav).buffer));
    }
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const stream = new MediaStream([...canvas.captureStream(30).getTracks(), ...out.stream.getTracks()]);
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    const theme = $('theme').value;
    const watermark = $('watermark').value.trim();
    const showCaptions = $('captions').checked, showProgress = $('progress').checked, saveSrt = $('srt').checked;
    const total = voices.reduce((sum, v) => sum + v.duration + 0.5, 0);
    const cues = [];
    let thumb;
    draw(ctx, scenes[0], 0, 0, '', theme, { watermark });
    recorder.start();
    const started = audio.currentTime;
    if ($('music').checked) music = startMusic(audio, out);
    for (const [i, scene] of scenes.entries()) {
      const source = audio.createBufferSource();
      source.buffer = voices[i];
      source.connect(out);
      const spoken = voices[i].duration;
      const lines = captions(scene.narration, spoken);
      const begin = audio.currentTime;
      source.start();
      cues.push(...lines.map((c) => ({ text: c.text, start: begin - started + c.start, end: begin - started + c.end })));
      for (let t = 0; t < spoken + 0.5; t = audio.currentTime - begin) {
        check();
        music?.duck(t < spoken);
        const line = showCaptions ? lines.find((c) => t >= c.start && t < c.end)?.text ?? '' : '';
        draw(ctx, scene, i, t, line, theme, { watermark, progress: showProgress ? (audio.currentTime - started) / total : undefined });
        $('status').textContent = `Recording scene ${i + 1} of ${scenes.length}`;
        if (i === 0 && !thumb && t > 0.7) thumb = canvas.toDataURL('image/png');
        await new Promise((resolve) => setTimeout(resolve, 33));
      }
    }
    recorder.stop();
    await stopped;
    const png = Uint8Array.from(atob((thumb ?? canvas.toDataURL()).split(',')[1]), (c) => c.charCodeAt(0));
    const video = new Uint8Array(await new Blob(parts).arrayBuffer());
    return await window.hvm.save(type.startsWith('video/mp4') ? 'mp4' : 'webm', video, png, saveSrt ? toSrt(cues) : '');
  } finally {
    music?.stop();
    if (recorder?.state === 'recording') recorder.stop();
    await audio.close();
  }
}

$('cancel').addEventListener('click', () => {
  cancelled = true;
  $('status').textContent = 'Cancelling';
});

// The script in the box, or a new one written by the AI from the idea in the box.
async function script() {
  const text = $('prompt').value.trim();
  if ($('paste').checked) return parseScript(text);
  $('status').textContent = 'Writing the script';
  const request = `${text}\n\nUse ${$('length').value} scenes. You may also use the layouts "timeline" (items are steps in order) and "comparison" (exactly two items).`;
  return window.hvm.write(request);
}

const size = () => $('shape').value.split('x').map(Number);

// Runs one job at a time, with the buttons locked and errors shown.
const job = (task) => async () => {
  if (!$('prompt').value.trim()) { $('status').textContent = 'Type an idea first.'; return; }
  cancelled = false;
  for (const id of ['make', 'script', 'preview', 'hear']) $(id).disabled = true;
  $('cancel').hidden = false;
  try {
    const scenes = await script();
    check();
    await task(scenes);
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    for (const id of ['make', 'script', 'preview', 'hear']) $(id).disabled = false;
    $('cancel').hidden = true;
  }
};

$('make').addEventListener('click', job(async (scenes) => {
  [canvas.width, canvas.height] = size();
  const file = await record(scenes);
  $('status').textContent = file ? `Saved to ${file}` : 'Not saved.';
}));

$('script').addEventListener('click', job(async (scenes) => {
  $('prompt').value = JSON.stringify({ scenes }, null, 2);
  $('prompt').rows = 16;
  $('paste').checked = true;
  $('prompt').dispatchEvent(new Event('input'));
  $('status').textContent = 'Edit the script above, then click Make video.';
}));

$('preview').addEventListener('click', job(async (scenes) => {
  const watermark = $('watermark').value.trim();
  $('board').replaceChildren(...scenes.map((scene, i) => {
    const frame = document.createElement('canvas');
    [frame.width, frame.height] = size();
    draw(frame.getContext('2d'), scene, i, 1, '', $('theme').value, { watermark });
    frame.setAttribute('aria-label', `Scene ${i + 1}: ${scene.heading}`);
    return frame;
  }));
  $('status').textContent = `${scenes.length} scenes.`;
}));

$('hear').addEventListener('click', async () => {
  const audio = new AudioContext();
  try {
    const source = audio.createBufferSource();
    source.buffer = await audio.decodeAudioData(new Uint8Array(await narrate('This is how your video will sound.')).buffer);
    source.connect(audio.destination);
    source.onended = () => audio.close();
    source.start();
  } catch (error) {
    $('status').textContent = error.message;
    audio.close();
  }
});

// Remember the video choices between launches.
for (const id of ['shape', 'length', 'theme', 'voice', 'rate', 'watermark', 'music', 'captions', 'progress', 'srt']) {
  const field = $(id), prop = field.type === 'checkbox' ? 'checked' : 'value';
  field.addEventListener('change', () => localStorage.setItem(id, field[prop]));
}
const restore = (id) => {
  const field = $(id), saved = localStorage.getItem(id);
  if (saved === null) return;
  if (field.type === 'checkbox') field.checked = saved === 'true';
  else field.value = saved;
};
for (const id of ['shape', 'length', 'theme', 'rate', 'watermark', 'music', 'captions', 'progress', 'srt']) restore(id);

window.hvm.voices().then((names) => {
  $('voice').append(...names.map((name) => new Option(name)));
  restore('voice');
  if ($('voice').selectedIndex < 0) $('voice').value = '';
}).catch(() => {});

document.body.dataset.ready = 'yes';

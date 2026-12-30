import { parseScript, captions } from '../shared.mjs';
import { draw } from './draw.js';
import { startMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d');
let cancelled = false;
const check = () => { if (cancelled) throw new Error('Cancelled.'); };

async function record(scenes) {
  const audio = new AudioContext();
  let music, recorder;
  try {
    const out = audio.createMediaStreamDestination();
    const voices = [];
    for (const [i, scene] of scenes.entries()) {
      check();
      $('status').textContent = `Creating narration ${i + 1} of ${scenes.length}`;
      const wav = await window.hvm.speak(scene.narration);
      voices.push(await audio.decodeAudioData(new Uint8Array(wav).buffer));
    }
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const stream = new MediaStream([...canvas.captureStream(30).getTracks(), ...out.stream.getTracks()]);
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    const theme = $('theme').value;
    let thumb;
    draw(ctx, scenes[0], 0, 0, '', theme);
    recorder.start();
    if ($('music').checked) music = startMusic(audio, out);
    for (const [i, scene] of scenes.entries()) {
      const source = audio.createBufferSource();
      source.buffer = voices[i];
      source.connect(out);
      const spoken = voices[i].duration;
      const lines = captions(scene.narration, spoken);
      const begin = audio.currentTime;
      source.start();
      for (let t = 0; t < spoken + 0.5; t = audio.currentTime - begin) {
        check();
        music?.duck(t < spoken);
        draw(ctx, scene, i, t, lines.find((c) => t >= c.start && t < c.end)?.text ?? '', theme);
        $('status').textContent = `Recording scene ${i + 1} of ${scenes.length}`;
        if (i === 0 && !thumb && t > 0.7) thumb = canvas.toDataURL('image/png');
        await new Promise((resolve) => setTimeout(resolve, 33));
      }
    }
    recorder.stop();
    await stopped;
    const png = Uint8Array.from(atob((thumb ?? canvas.toDataURL()).split(',')[1]), (c) => c.charCodeAt(0));
    const video = new Uint8Array(await new Blob(parts).arrayBuffer());
    return await window.hvm.save(type.startsWith('video/mp4') ? 'mp4' : 'webm', video, png);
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

$('make').addEventListener('click', async () => {
  const text = $('prompt').value.trim();
  if (!text) { $('status').textContent = 'Type an idea first.'; return; }
  cancelled = false;
  $('make').disabled = true;
  $('cancel').hidden = false;
  try {
    [canvas.width, canvas.height] = $('shape').value.split('x').map(Number);
    $('status').textContent = 'Writing the script';
    const request = `${text}\n\nUse ${$('length').value} scenes. You may also use the layouts "timeline" (items are steps in order) and "comparison" (exactly two items).`;
    const scenes = $('paste').checked ? parseScript(text) : await window.hvm.write(request);
    check();
    const file = await record(scenes);
    $('status').textContent = file ? `Saved to ${file}` : 'Not saved.';
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    $('make').disabled = false;
    $('cancel').hidden = true;
  }
});
document.body.dataset.ready = 'yes';

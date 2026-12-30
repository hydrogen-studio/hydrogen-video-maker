import { parseScript, captions } from '../shared.mjs';
import { draw } from './draw.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d');

async function record(scenes) {
  const audio = new AudioContext();
  const out = audio.createMediaStreamDestination();
  const voices = [];
  for (const [i, scene] of scenes.entries()) {
    $('status').textContent = `Creating narration ${i + 1} of ${scenes.length}`;
    const wav = await window.hvm.speak(scene.narration);
    voices.push(await audio.decodeAudioData(new Uint8Array(wav).buffer));
  }
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const stream = new MediaStream([...canvas.captureStream(30).getTracks(), ...out.stream.getTracks()]);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
  const parts = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  const stopped = new Promise((resolve) => (recorder.onstop = resolve));
  let thumb;
  draw(ctx, scenes[0], 0, 0, '');
  recorder.start();
  for (const [i, scene] of scenes.entries()) {
    const source = audio.createBufferSource();
    source.buffer = voices[i];
    source.connect(out);
    const length = voices[i].duration + 0.5;
    const lines = captions(scene.narration, voices[i].duration);
    const begin = audio.currentTime;
    source.start();
    for (let t = 0; t < length; t = audio.currentTime - begin) {
      draw(ctx, scene, i, t, lines.find((c) => t >= c.start && t < c.end)?.text ?? '');
      $('status').textContent = `Recording scene ${i + 1} of ${scenes.length}`;
      if (i === 0 && !thumb && t > 0.7) thumb = canvas.toDataURL('image/png');
      await new Promise((resolve) => setTimeout(resolve, 33));
    }
  }
  recorder.stop();
  await stopped;
  await audio.close();
  const png = Uint8Array.from(atob((thumb ?? canvas.toDataURL()).split(',')[1]), (c) => c.charCodeAt(0));
  const video = new Uint8Array(await new Blob(parts).arrayBuffer());
  return window.hvm.save(type.startsWith('video/mp4') ? 'mp4' : 'webm', video, png);
}

$('make').addEventListener('click', async () => {
  const text = $('prompt').value.trim();
  if (!text) { $('status').textContent = 'Type an idea first.'; return; }
  $('make').disabled = true;
  try {
    [canvas.width, canvas.height] = $('shape').value.split('x').map(Number);
    $('status').textContent = 'Writing the script';
    const scenes = $('paste').checked ? parseScript(text) : await window.hvm.write(text);
    const file = await record(scenes);
    $('status').textContent = file ? `Saved to ${file}` : 'Not saved.';
  } catch (error) {
    $('status').textContent = error.message;
  } finally {
    $('make').disabled = false;
  }
});
document.body.dataset.ready = 'yes';

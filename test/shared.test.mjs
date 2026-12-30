import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScript, fitText, captions, toSrt, textScenes } from '../src/shared.mjs';

const measure = (t, size) => t.length * size * 0.5;

test('accepts a good script and defaults unknown layouts', () => {
  const [scene] = parseScript('{"scenes":[{"layout":"x","heading":"Hi","narration":"Hello"}]}');
  assert.equal(scene.layout, 'title');
});
test('rejects bad scripts', () => {
  assert.throws(() => parseScript('nope'));
  assert.throws(() => parseScript('{"scenes":[]}'));
  assert.throws(() => parseScript('{"scenes":[{"heading":"Hi"}]}'));
});
test('long text stays inside its box', () => {
  for (const text of ['word '.repeat(80), 'x'.repeat(200)]) {
    const { size, lines } = fitText(measure, text, 400, 300, 80);
    assert.ok(lines.every((l) => measure(l, size) <= 400));
    assert.ok(lines.length * size * 1.25 <= 300);
  }
});
test('captions cover the narration time', () => {
  assert.ok(Math.abs(captions('one two three four five six seven eight', 4).at(-1).end - 4) < 1e-9);
});
test('writes SubRip subtitles', () => {
  const srt = toSrt([{ text: 'Hi', start: 0, end: 1.5 }, { text: 'Bye', start: 3599.9996, end: 3661.25 }]);
  assert.equal(srt, '1\n00:00:00,000 --> 00:00:01,500\nHi\n\n2\n01:00:00,000 --> 01:01:01,250\nBye\n');
});
test('makes one scene for each line of text', () => {
  const scenes = textScenes('one two three four five six seven\n\n Second line ');
  assert.equal(scenes.length, 2);
  assert.equal(scenes[0].heading, 'one two three four five six…');
  assert.equal(scenes[1].narration, 'Second line');
});

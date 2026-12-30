import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScript, fitText, captions } from '../src/shared.mjs';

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

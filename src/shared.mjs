export const LAYOUTS = ['title', 'bullets', 'number', 'quote', 'timeline', 'comparison'];

export function parseScript(text) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  let data;
  try { data = JSON.parse(text.slice(start, end + 1)); } catch { throw new Error('The script is not valid JSON.'); }
  if (!Array.isArray(data?.scenes) || !data.scenes.length || data.scenes.length > 30) throw new Error('The script needs 1 to 30 scenes.');
  return data.scenes.map((s, i) => {
    const str = (v) => (typeof v === 'string' ? v.trim() : '');
    const scene = {
      layout: LAYOUTS.includes(s?.layout) ? s.layout : 'title',
      heading: str(s?.heading),
      items: Array.isArray(s?.items) ? s.items.map(str).filter(Boolean).slice(0, 5) : [],
      narration: str(s?.narration)
    };
    if (Number.isInteger(s?.image) && s.image >= 0) scene.image = s.image;
    if (!scene.heading || !scene.narration) throw new Error(`Scene ${i + 1} needs a heading and narration.`);
    return scene;
  });
}

// Shrinks the font until every line fits inside the box.
export function fitText(measure, text, maxW, maxH, size) {
  for (; ; size -= 2) {
    const lines = [];
    let line = '';
    for (const piece of text.split(/(\s+)/).flatMap((w) => (measure(w, size) > maxW ? [...w] : [w]))) {
      if (line && measure(line + piece, size) > maxW) { lines.push(line.trim()); line = piece.trimStart(); }
      else line += piece;
    }
    if (line.trim()) lines.push(line.trim());
    if (lines.length * size * 1.25 <= maxH || size <= 8) return { size, lines };
  }
}

export function captions(narration, seconds) {
  const words = narration.split(/\s+/), chunks = [];
  for (let i = 0; i < words.length; i += 7) chunks.push(words.slice(i, i + 7).join(' '));
  const total = chunks.join('').length;
  let at = 0;
  return chunks.map((text) => ({ text, start: at, end: (at += (seconds * text.length) / total) }));
}

// SubRip subtitles from captions timed against the whole video, in seconds.
export function toSrt(cues) {
  const stamp = (seconds) => {
    const ms = Math.round(seconds * 1000);
    const two = (n) => String(Math.floor(n)).padStart(2, '0');
    return `${two(ms / 3600000)}:${two((ms / 60000) % 60)}:${two((ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`;
  };
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n');
}

// Turns the person's own text into scenes: one for each line.
export function textScenes(text) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 30);
  return lines.map((narration) => {
    const words = narration.split(/\s+/);
    const heading = words.slice(0, 6).join(' ') + (words.length > 6 ? '…' : '');
    return { layout: 'title', heading, items: [], narration };
  });
}

import { fitText } from '../shared.mjs';

const font = (size) => `600 ${size}px 'Segoe UI', sans-serif`;
const ACCENTS = ['#ff6b76', '#3cc3e0', '#a296ff'];

function block(ctx, text, x, y, w, h, size, color) {
  const fit = fitText((t, s) => { ctx.font = font(s); return ctx.measureText(t).width; }, text, w, h, size);
  ctx.font = font(fit.size);
  ctx.fillStyle = color;
  const top = y + (h - fit.lines.length * fit.size * 1.25) / 2;
  fit.lines.forEach((line, i) => ctx.fillText(line, x + w / 2, top + (i + 0.5) * fit.size * 1.25));
}

export function draw(ctx, scene, index, time, caption) {
  const { width: W, height: H } = ctx.canvas;
  const unit = Math.min(W, H) / 720, accent = ACCENTS[index % 3];
  const ease = 1 - (1 - Math.min(1, time / 0.6)) ** 3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#17202e';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(W * 0.9, H * 0.12 + Math.sin(time) * 12 * unit, 150 * unit * ease, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = ease;
  const x = W * 0.08, w = W * 0.84, slide = (1 - ease) * 40 * unit;
  if (scene.layout === 'bullets' && scene.items.length) {
    block(ctx, scene.heading, x, H * 0.08 + slide, w, H * 0.2, 64 * unit, accent);
    const row = (H * 0.48) / scene.items.length;
    scene.items.forEach((item, i) => block(ctx, `• ${item}`, x, H * 0.3 + i * row + slide, w, row, 42 * unit, '#fff'));
  } else {
    const big = scene.layout === 'number' ? 200 : 80;
    const text = scene.layout === 'quote' ? `“${scene.heading}”` : scene.heading;
    block(ctx, text, x, H * 0.18 + slide, w, H * 0.55, big * unit, scene.layout === 'number' ? accent : '#fff');
  }
  ctx.globalAlpha = 1;
  block(ctx, caption, x, H * 0.8, w, H * 0.17, 32 * unit, '#dbe2ee');
}

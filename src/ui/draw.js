import { fitText } from '../shared.mjs';
import { scenery, picture } from './scenery.js';

const font = (size) => `600 ${size}px 'Segoe UI', sans-serif`;
const THEMES = {
  scenery: { bg: '#1f5fc4', text: '#fff', caption: '#fff', accents: ['#ffe08a', '#ffffff', '#bfeaff'] },
  midnight: { bg: '#17202e', text: '#fff', caption: '#dbe2ee', accents: ['#ff6b76', '#3cc3e0', '#a296ff'] },
  paper: { bg: '#f7f8fa', text: '#17202e', caption: '#3a4660', accents: ['#c22f40', '#0f7c99', '#4a39c4'] },
  ocean: { bg: '#062a3d', text: '#eefaff', caption: '#c3e4f2', accents: ['#38d9c4', '#5ab0ff', '#ffd27a'] },
  forest: { bg: '#10251b', text: '#f1f8ee', caption: '#cfe3c8', accents: ['#8ddb6c', '#e8c35a', '#6fd3b0'] },
  sunset: { bg: '#2b1233', text: '#fff4e8', caption: '#f2d9e6', accents: ['#ff9e4f', '#ff5f8f', '#ffd166'] }
};

function block(ctx, text, x, y, w, h, size, color) {
  const fit = fitText((t, s) => { ctx.font = font(s); return ctx.measureText(t).width; }, text, w, h, size);
  ctx.font = font(fit.size);
  ctx.fillStyle = color;
  const top = y + (h - fit.lines.length * fit.size * 1.25) / 2;
  fit.lines.forEach((line, i) => ctx.fillText(line, x + w / 2, top + (i + 0.5) * fit.size * 1.25));
}

export function draw(ctx, scene, index, time, caption, themeName, { watermark = '', progress, image } = {}) {
  const painted = image || themeName === 'scenery';
  const theme = painted ? THEMES.scenery : THEMES[themeName] ?? THEMES.midnight;
  const { width: W, height: H } = ctx.canvas;
  const unit = Math.min(W, H) / 720, accent = theme.accents[index % 3];
  const ease = 1 - (1 - Math.min(1, time / 0.6)) ** 3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.shadowBlur = 0;
  if (painted) {
    if (image) picture(ctx, image, time);
    else scenery(ctx, index, time);
    // Darken a little and add a shadow so the words stay readable.
    ctx.fillStyle = '#00102a55';
    ctx.fillRect(0, 0, W, H);
    ctx.shadowColor = '#000c';
    ctx.shadowBlur = 12 * unit;
  } else {
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(W * 0.9, H * 0.12 + Math.sin(time) * 12 * unit, 150 * unit * ease, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = ease;
  const x = W * 0.08, w = W * 0.84, slide = (1 - ease) * 40 * unit;
  const { layout, items, heading } = scene;
  const title = () => block(ctx, heading, x, H * 0.08 + slide, w, H * 0.2, 64 * unit, accent);
  const row = (H * 0.48) / (items.length || 1), top = H * 0.3 + slide;
  if (layout === 'comparison' && items.length >= 2) {
    title();
    const half = w * 0.48;
    items.slice(0, 2).forEach((item, i) => {
      const left = x + i * (w - half);
      ctx.strokeStyle = theme.accents[(index + i) % 3];
      ctx.lineWidth = 6 * unit;
      ctx.strokeRect(left, top, half, H * 0.46);
      block(ctx, item, left + half * 0.08, top, half * 0.84, H * 0.46, 48 * unit, theme.text);
    });
  } else if (layout === 'timeline' && items.length) {
    title();
    ctx.fillStyle = accent;
    ctx.fillRect(x + 10 * unit, top + row / 2, 4 * unit, row * (items.length - 1) * ease);
    items.forEach((item, i) => {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x + 12 * unit, top + (i + 0.5) * row, 12 * unit, 0, Math.PI * 2);
      ctx.fill();
      block(ctx, item, x + 48 * unit, top + i * row, w - 48 * unit, row, 40 * unit, theme.text);
    });
  } else if (layout === 'bullets' && items.length) {
    title();
    items.forEach((item, i) => block(ctx, `• ${item}`, x, top + i * row, w, row, 42 * unit, theme.text));
  } else {
    const big = layout === 'number' ? 200 : 80;
    const text = layout === 'quote' ? `“${heading}”` : heading;
    block(ctx, text, x, H * 0.18 + slide, w, H * 0.55, big * unit, layout === 'number' ? accent : theme.text);
  }
  ctx.globalAlpha = 1;
  block(ctx, caption, x, H * 0.8, w, H * 0.17, 32 * unit, theme.caption);
  ctx.shadowBlur = 0;
  if (watermark) {
    ctx.globalAlpha = 0.7;
    ctx.textAlign = 'left';
    ctx.font = font(22 * unit);
    ctx.fillStyle = theme.text;
    ctx.fillText(watermark, 24 * unit, 32 * unit, W * 0.6);
    ctx.textAlign = 'center';
    ctx.globalAlpha = 1;
  }
  if (progress !== undefined) {
    ctx.fillStyle = accent;
    ctx.fillRect(0, H - 8 * unit, W * Math.min(1, progress), 8 * unit);
  }
}

// Painted backgrounds drawn in code: sunset sea, gull, cloudy sky and lighthouse.
function sky(ctx, W, H, colors) {
  const fill = ctx.createLinearGradient(0, 0, 0, H);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, W, H);
}
function disc(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function cloud(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [dx, dy, s] of [[-1.6, 0.25, 0.7], [-0.7, -0.15, 1], [0.35, -0.4, 1.2], [1.4, 0.1, 0.85]]) {
    ctx.moveTo(x + dx * r + s * r, y + dy * r);
    ctx.arc(x + dx * r, y + dy * r, s * r, 0, Math.PI * 2);
  }
  ctx.fill();
}
function sea(ctx, W, H, top, time) {
  const fill = ctx.createLinearGradient(0, top, 0, H);
  fill.addColorStop(0, '#2b6fb8');
  fill.addColorStop(1, '#07204a');
  ctx.fillStyle = fill;
  ctx.fillRect(0, top, W, H - top);
  ctx.fillStyle = '#ffc27a';
  for (let i = 1; i < 14; i++) {
    const y = top + ((H - top) * i) / 14;
    const w = W * (0.03 + i * 0.008) * (1 + 0.3 * Math.sin(time * 2 + i));
    ctx.fillRect(W * 0.5 - w / 2 + Math.sin(time + i * 2) * W * 0.012, y, w, H * 0.006);
  }
}
function gull(ctx, x, y, s, time) {
  const flap = Math.sin(time * 5) * s * 0.35;
  ctx.fillStyle = '#f4f7ff';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.5 - flap, x - s * 1.4, y - flap);
  ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.15, x, y + s * 0.2);
  ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.15, x + s * 1.4, y - flap);
  ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.5 - flap, x, y);
  ctx.fill();
}

export function scenery(ctx, index, time) {
  const { width: W, height: H } = ctx.canvas;
  const u = Math.min(W, H), kind = index % 4, drift = (time * W * 0.01) % (W * 0.2);
  if (kind === 0) {
    sky(ctx, W, H, ['#2b4fa8', '#a86cb8', '#ff9a62', '#ffd27a']);
    disc(ctx, W * 0.5, H * 0.6, u * 0.09, '#fff3b0');
    for (const [x, y, r] of [[0.12, 0.22, 0.07], [0.82, 0.3, 0.08]]) cloud(ctx, W * x + drift, H * y, u * r, '#ffb3a7aa');
    sea(ctx, W, H, H * 0.62, time);
    gull(ctx, W * 0.72 + drift, H * 0.24, u * 0.08, time);
  } else {
    sky(ctx, W, H, ['#1f5fc4', '#6fb4f0', '#d9efff']);
    for (const [x, y, r] of [[0.15, 0.55, 0.1], [0.78, 0.4, 0.12], [0.45, 0.75, 0.14]]) cloud(ctx, W * x + drift, H * y, u * r, '#ffffffd0');
    if (kind === 1) gull(ctx, W * 0.4 + drift, H * 0.42, u * 0.18, time);
    if (kind === 3) {
      sea(ctx, W, H, H * 0.72, time);
      ctx.fillStyle = '#2f6b4a';
      ctx.beginPath();
      ctx.ellipse(W * 0.82, H * 0.8, W * 0.24, H * 0.14, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(W * 0.8, H * 0.36, u * 0.07, H * 0.32);
      ctx.fillStyle = '#d8434b';
      ctx.fillRect(W * 0.8, H * 0.46, u * 0.07, H * 0.06);
      ctx.fillRect(W * 0.8 - u * 0.008, H * 0.3, u * 0.086, H * 0.06);
      disc(ctx, W * 0.8 + u * 0.035, H * 0.33, u * 0.018, '#fff3b0');
    }
  }
}

// Fills the frame with a picture and zooms in slowly.
export function picture(ctx, image, time) {
  const { width: W, height: H } = ctx.canvas;
  const zoom = 1 + Math.min(time, 20) * 0.008;
  const scale = Math.max(W / image.width, H / image.height) * zoom;
  const w = image.width * scale, h = image.height * scale;
  ctx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
}

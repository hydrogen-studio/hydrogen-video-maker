// Draws the app icon as build/icon.png before the installer is built.
const fs = require('node:fs');
const zlib = require('node:zlib');

const N = 512;
const pixels = Buffer.alloc(N * (N * 4 + 1));
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const corner = Math.hypot(Math.max(Math.abs(x - 256) - 136, 0), Math.max(Math.abs(y - 256) - 136, 0));
  const play = x > 200 && x < 370 && Math.abs(y - 256) < (370 - x) * 0.6;
  const ring = Math.abs(Math.hypot(x - 256, y - 256) - 170) < 9;
  const t = (x + y) / (2 * N);
  const color = play ? [255, 255, 255] : [122 - 101 * t, 104 + 46 * t, 255 - 74 * t].map((c) => (ring ? c + (255 - c) * 0.45 : c));
  pixels.set([...color, corner <= 110 ? 255 : 0], y * (N * 4 + 1) + 1 + x * 4);
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
}
const header = Buffer.alloc(13);
header.writeUInt32BE(N, 0);
header.writeUInt32BE(N, 4);
header.set([8, 6], 8);
fs.mkdirSync('build', { recursive: true });
fs.writeFileSync('build/icon.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]));

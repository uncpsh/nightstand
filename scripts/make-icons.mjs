// Generates the PWA / home-screen icons (black square, white map pin) without any image library.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const v = pixel(x, y);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = raw[o + 1] = raw[o + 2] = v;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// pin geometry in unit square
function inside(px, py, s) {
  const cx = 0.5, cy = 0.5 - 0.09 * s, r = 0.2 * s, tipY = cy + 0.36 * s;
  const dx = px - cx, dy = py - cy;
  const inCircle = dx * dx + dy * dy <= r * r;
  // tangent lines from tip to circle
  const d = tipY - cy;
  const ang = Math.asin(r / d);
  let inTri = false;
  if (py >= cy && py <= tipY) {
    const halfW = (tipY - py) * Math.tan(ang) / Math.cos(0);
    inTri = Math.abs(dx) <= halfW;
  }
  const hole = dx * dx + dy * dy <= (r * 0.42) * (r * 0.42);
  return (inCircle || inTri) && !hole;
}
function render(size, s) {
  const SS = 4;
  return png(size, (x, y) => {
    let hit = 0;
    for (let i = 0; i < SS; i++) for (let j = 0; j < SS; j++) if (inside((x + (i + 0.5) / SS) / size, (y + (j + 0.5) / SS) / size, s)) hit++;
    const a = hit / (SS * SS);
    return Math.round(0x11 + (0xff - 0x11) * a);
  });
}

writeFileSync(join(out, 'icon-180.png'), render(180, 1));
writeFileSync(join(out, 'icon-192.png'), render(192, 1));
writeFileSync(join(out, 'icon-512.png'), render(512, 1));
writeFileSync(join(out, 'icon-maskable-512.png'), render(512, 0.78));
console.log('icons written to', out);

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function drawIcon(size, rounded = true) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const bg = [0x2e, 0x7d, 0x32, 0xff];
  const bgDark = [0x1b, 0x5e, 0x20, 0xff];
  const white = [0xff, 0xff, 0xff, 0xff];
  const accent = [0xef, 0xf8, 0xef, 0xff];
  const radius = rounded ? size * 0.2 : 0;

  function insideRoundedRect(x, y) {
    if (!rounded) return true;
    const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
    const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
    return dx * dx + dy * dy <= radius * radius;
  }

  // Normalized coordinates (0..1) drawing a crisp storefront awning + "₱" badge
  function isWhite(nx, ny) {
    // Storefront awning roof bar
    if (ny >= 0.20 && ny <= 0.34 && nx >= 0.16 && nx <= 0.84) {
      // scalloped stripes along bottom edge of awning
      if (ny > 0.29) {
        const stripe = Math.floor((nx - 0.16) / 0.136);
        return stripe % 2 === 0;
      }
      return true;
    }
    // Storefront walls & base frame (outline)
    const inWalls = ny >= 0.36 && ny <= 0.79 && nx >= 0.21 && nx <= 0.79;
    if (inWalls) {
      const border = nx < 0.27 || nx > 0.73 || ny > 0.73;
      if (border) return true;
    }
    // Bold Peso symbol "₱" centered inside the store
    const px = (nx - 0.5) / 0.16; // roughly -1..1
    const py = (ny - 0.55) / 0.16; // roughly -1..1
    // Vertical stem of P
    if (px >= -0.45 && px <= -0.18 && py >= -0.78 && py <= 0.78) return true;
    // Top bowl of P
    const bx = px + 0.02;
    const by = py + 0.25;
    const dist = Math.hypot(bx * 0.85, by * 1.15);
    if (px >= -0.25 && dist >= 0.26 && dist <= 0.56) return true;
    // Top bar of P
    if (px >= -0.45 && px <= 0.05 && py >= -0.78 && py <= -0.52) return true;
    // Double horizontal peso bars
    if (px >= -0.75 && px <= 0.65 && ((py >= -0.36 && py <= -0.20) || (py >= -0.05 && py <= 0.11))) {
      return true;
    }
    return false;
  }

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const i = rowStart + 1 + x * 4;
      const nx = x / (size - 1);
      const ny = y / (size - 1);
      if (!insideRoundedRect(x, y)) {
        raw[i] = 0; raw[i + 1] = 0; raw[i + 2] = 0; raw[i + 3] = 0;
        continue;
      }
      // Subtle vertical gradient
      const t = ny;
      const base = [
        Math.round(bg[0] * (1 - t) + bgDark[0] * t),
        Math.round(bg[1] * (1 - t) + bgDark[1] * t),
        Math.round(bg[2] * (1 - t) + bgDark[2] * t),
        255,
      ];
      const c = isWhite(nx, ny) ? (ny < 0.35 ? white : accent) : base;
      raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]; raw[i + 3] = c[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'apple-touch-icon-180.png'), drawIcon(180, false));
fs.writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192, true));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512, true));
console.log('Generated icons in', outDir);

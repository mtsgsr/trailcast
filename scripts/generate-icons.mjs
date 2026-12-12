import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = path.resolve(process.cwd(), 'public', 'icon');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function roundedRectSdf(x, y, size, radius) {
  const cx = x - size / 2;
  const cy = y - size / 2;
  const half = size / 2 - radius;
  const qx = Math.abs(cx) - half;
  const qy = Math.abs(cy) - half;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function blend(dst, idx, r, g, b, alpha) {
  if (alpha <= 0) return;
  const a = Math.min(1, Math.max(0, alpha));
  const inv = 1 - a;
  dst[idx] = Math.round(dst[idx] * inv + r * a);
  dst[idx + 1] = Math.round(dst[idx + 1] * inv + g * a);
  dst[idx + 2] = Math.round(dst[idx + 2] * inv + b * a);
  dst[idx + 3] = Math.round(Math.min(255, dst[idx + 3] + (255 - dst[idx + 3]) * a));
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;
  const stroke = Math.max(1.3, size * 0.085);

  // Sleek L-to-R-to-UR gesture trail + arrowhead in normalized coords
  const p0 = [size * 0.24, size * 0.72];
  const p1 = [size * 0.24, size * 0.34];
  const p2 = [size * 0.72, size * 0.34];
  const arrowA = [size * 0.57, size * 0.20];
  const arrowB = [size * 0.57, size * 0.48];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;

      // Dark zinc rounded square background (#18181B) with subtle top-left highlight
      const bgDist = roundedRectSdf(px, py, size - 0.5, radius);
      const bgAlpha = Math.max(0, Math.min(1, 0.5 - bgDist));
      if (bgAlpha > 0) {
        const shade = Math.round(24 + (1 - py / size) * 14);
        rgba[idx] = shade;
        rgba[idx + 1] = shade;
        rgba[idx + 2] = shade + 4;
        rgba[idx + 3] = Math.round(bgAlpha * 255);

        // Subtle inner border
        if (bgDist > -1.4 && bgDist < 0.2) {
          blend(rgba, idx, 63, 63, 70, 0.45);
        }
      }

      // Crimson-coral gesture trail (#E11D48) + crisp white arrowhead highlight
      const d1 = distToSegment(px, py, p0[0], p0[1], p1[0], p1[1]);
      const d2 = distToSegment(px, py, p1[0], p1[1], p2[0], p2[1]);
      const trailDist = Math.min(d1, d2) - stroke;
      const trailAlpha = Math.max(0, Math.min(1, 0.5 - trailDist));
      if (trailAlpha > 0 && bgAlpha > 0) {
        blend(rgba, idx, 225, 29, 72, trailAlpha * bgAlpha);
      }

      const da = distToSegment(px, py, p2[0], p2[1], arrowA[0], arrowA[1]);
      const db = distToSegment(px, py, p2[0], p2[1], arrowB[0], arrowB[1]);
      const arrowDist = Math.min(da, db) - stroke * 0.85;
      const arrowAlpha = Math.max(0, Math.min(1, 0.5 - arrowDist));
      if (arrowAlpha > 0 && bgAlpha > 0) {
        blend(rgba, idx, 250, 250, 250, arrowAlpha * bgAlpha);
      }
    }
  }

  return encodePng(size, size, rgba);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const filePath = path.join(OUT_DIR, `${size}.png`);
  fs.writeFileSync(filePath, renderIcon(size));
  console.log(`Generated ${filePath}`);
}

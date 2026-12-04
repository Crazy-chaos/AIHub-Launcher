/**
 * Generates 100% original AIHub Launcher icons:
 * - build/icon.png (256x256 RGBA PNG)
 * - build/icon.ico (multi-resolution Windows ICO: 16, 24, 32, 48, 64, 128 DIB + 256 PNG)
 *
 * Pure Node.js built-ins only (no external image libraries required).
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUILD_DIR = path.resolve(__dirname, '..', 'build');

// ---------- CRC32 & PNG Encoder ----------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // non-interlaced

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0 (None)
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Vector SDF Emblem Renderer ----------
function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay;
  const h = denom > 0 ? clamp((pax * bax + pay * bay) / denom, 0, 1) : 0;
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

// 4-point AI spark / star SDF
function sdSpark(px, py, cx, cy, radius) {
  const dx = Math.abs(px - cx) / radius;
  const dy = Math.abs(py - cy) / radius;
  const val = Math.pow(dx, 0.58) + Math.pow(dy, 0.58);
  return (val - 1.0) * radius * 0.45;
}

function blendOver(dst, sr, sg, sb, sa) {
  const a = clamp(sa);
  if (a <= 0) return dst;
  const inv = 1 - a;
  const outA = a + dst[3] * inv;
  if (outA <= 0) return [0, 0, 0, 0];
  return [
    (sr * a + dst[0] * dst[3] * inv) / outA,
    (sg * a + dst[1] * dst[3] * inv) / outA,
    (sb * a + dst[2] * dst[3] * inv) / outA,
    outA,
  ];
}

/**
 * Sample our PCL2-inspired sleek blue geometric launcher emblem at normalized coords [-1, 1].
 */
function sampleIcon(nx, ny) {
  // Base squircle tile (slight margin for clean shadow & edges)
  const tileD = sdRoundedBox(nx, ny, 0.86, 0.86, 0.25);
  const edgeAA = 0.012;
  const tileAlpha = 1 - smoothstep(-edgeAA, edgeAA, tileD);

  let col = [0, 0, 0, 0];

  // Soft outer drop shadow underneath squircle
  const shadowD = sdRoundedBox(nx, ny - 0.045, 0.85, 0.85, 0.26);
  const shadowA = (1 - smoothstep(-0.04, 0.12, shadowD)) * 0.28;
  if (shadowA > 0) {
    col = blendOver(col, 10, 32, 84, shadowA);
  }

  if (tileAlpha <= 0) {
    return col;
  }

  // Vibrant PCL2 sky-to-royal blue diagonal gradient
  const gradT = clamp((nx * 0.42 + ny * 0.68 + 0.95) / 1.9, 0, 1);
  let r = mix(56, 26, gradT);
  let g = mix(189, 98, gradT);
  let b = mix(252, 232, gradT);

  // Secondary indigo depth glow in bottom-right corner
  const brGlow = Math.exp(-((nx - 0.55) ** 2 + (ny - 0.58) ** 2) / 0.52);
  r = mix(r, 79, brGlow * 0.48);
  g = mix(g, 70, brGlow * 0.48);
  b = mix(b, 229, brGlow * 0.48);

  // Subtle top-left sky luminosity bloom
  const tlGlow = Math.exp(-((nx + 0.45) ** 2 + (ny + 0.55) ** 2) / 0.55);
  r = mix(r, 148, tlGlow * 0.42);
  g = mix(g, 226, tlGlow * 0.42);
  b = mix(b, 255, tlGlow * 0.42);

  col = blendOver(col, r, g, b, tileAlpha);

  // Subtle top glass sheen clipped inside squircle
  const sheenBand = smoothstep(0.18, -0.72, ny + nx * 0.14);
  const sheenA = sheenBand * 0.16 * tileAlpha;
  col = blendOver(col, 255, 255, 255, sheenA);

  // Crisp inner glass border rim
  const rimD = Math.abs(tileD + 0.032) - 0.014;
  const rimA = (1 - smoothstep(-0.01, 0.012, rimD)) * 0.28 * tileAlpha;
  col = blendOver(col, 235, 248, 255, rimA);

  // Geometric Hexagon / Hub Frame (subtle translucent architectural ring)
  const hexR = 0.56;
  const ringD = Math.abs(sdCircle(nx, ny + 0.02, 0, 0, hexR)) - 0.024;
  const ringA = (1 - smoothstep(-0.01, 0.01, ringD)) * 0.22 * tileAlpha;
  col = blendOver(col, 255, 255, 255, ringA);

  // Core Emblem: Bold geometric "A" Launch Chevron + Center Hub Dot + AI Spark
  const stroke = 0.095;
  const leftLeg = sdSegment(nx, ny, 0.0, -0.44, -0.40, 0.42) - stroke;
  const rightLeg = sdSegment(nx, ny, 0.0, -0.44, 0.40, 0.42) - stroke;
  const crossBar = sdSegment(nx, ny, -0.22, 0.14, 0.22, 0.14) - 0.068;
  const launchA = Math.min(leftLeg, rightLeg, crossBar);

  // Drop shadow for crisp white "A" chevron
  const shLeft = sdSegment(nx, ny - 0.05, 0.0, -0.44, -0.40, 0.42) - stroke;
  const shRight = sdSegment(nx, ny - 0.05, 0.0, -0.44, 0.40, 0.42) - stroke;
  const shCross = sdSegment(nx, ny - 0.05, -0.22, 0.14, 0.22, 0.14) - 0.068;
  const shA = (1 - smoothstep(-0.02, 0.055, Math.min(shLeft, shRight, shCross))) * 0.25 * tileAlpha;
  col = blendOver(col, 14, 42, 118, shA);

  // White-to-ice gradient fill for the "A" launch emblem
  const logoAlpha = (1 - smoothstep(-0.012, 0.012, launchA)) * tileAlpha;
  if (logoAlpha > 0) {
    const lt = clamp((ny + 0.45) / 0.9, 0, 1);
    col = blendOver(col, mix(255, 224, lt), mix(255, 244, lt), 255, logoAlpha);
  }

  // Glowing cyan/gold AI Spark badge at top-right of the emblem
  const sparkCx = 0.45;
  const sparkCy = -0.41;
  const sparkGlow = Math.exp(-((nx - sparkCx) ** 2 + (ny - sparkCy) ** 2) / 0.038);
  col = blendOver(col, 253, 224, 71, sparkGlow * 0.42 * tileAlpha);

  const sparkD = sdSpark(nx, ny, sparkCx, sparkCy, 0.185);
  const sparkAlpha = (1 - smoothstep(-0.014, 0.014, sparkD)) * tileAlpha;
  if (sparkAlpha > 0) {
    col = blendOver(col, 255, 248, 196, sparkAlpha);
  }

  // Three subtle launcher status nodes along bottom arc
  const nodePositions = [
    [-0.22, 0.59, 110, 231, 183], // emerald
    [0.0, 0.62, 125, 211, 252], // sky
    [0.22, 0.59, 253, 186, 116], // amber/claude coral
  ];
  for (const [cx, cy, nr, ng, nb] of nodePositions) {
    const nd = sdCircle(nx, ny, cx, cy, 0.052);
    const na = (1 - smoothstep(-0.01, 0.01, nd)) * tileAlpha;
    if (na > 0) {
      col = blendOver(col, nr, ng, nb, na * 0.95);
    }
  }

  return col;
}

function renderRgba(size, supersample = 2) {
  const buf = Buffer.alloc(size * size * 4);
  const ss = supersample;
  const invCount = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = (x + (sx + 0.5) / ss) / size;
          const py = (y + (sy + 0.5) / ss) / size;
          const nx = px * 2 - 1;
          const ny = py * 2 - 1;
          const [sr, sg, sb, sa] = sampleIcon(nx, ny);
          // Premultiply for proper alpha supersampling
          r += sr * sa;
          g += sg * sa;
          b += sb * sa;
          a += sa;
        }
      }

      a *= invCount;
      const idx = (y * size + x) * 4;
      if (a > 1e-6) {
        buf[idx] = Math.round(clamp(r * invCount / a, 0, 255));
        buf[idx + 1] = Math.round(clamp(g * invCount / a, 0, 255));
        buf[idx + 2] = Math.round(clamp(b * invCount / a, 0, 255));
        buf[idx + 3] = Math.round(clamp(a * 255, 0, 255));
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }

  return buf;
}

/**
 * Encode 32-bit BGRA DIB (BITMAPINFOHEADER + bottom-up pixels + AND mask)
 * for maximum compatibility with Windows Explorer, taskbar, and rcedit.
 */
function encodeIcoBmp(size, rgba) {
  const headerSize = 40;
  const xorSize = size * size * 4;
  const andRowBytes = Math.ceil(size / 32) * 4;
  const andSize = andRowBytes * size;
  const buf = Buffer.alloc(headerSize + xorSize + andSize);

  buf.writeUInt32LE(headerSize, 0);
  buf.writeInt32LE(size, 4);
  buf.writeInt32LE(size * 2, 8); // height * 2 (XOR + AND)
  buf.writeUInt16LE(1, 12); // planes
  buf.writeUInt16LE(32, 14); // bit count
  buf.writeUInt32LE(0, 16); // BI_RGB
  buf.writeUInt32LE(xorSize + andSize, 20);

  let offset = headerSize;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      buf[offset++] = rgba[src + 2]; // B
      buf[offset++] = rgba[src + 1]; // G
      buf[offset++] = rgba[src]; // R
      buf[offset++] = rgba[src + 3]; // A
    }
  }

  // AND mask (1 bit per pixel, 1 = transparent, 0 = opaque)
  const andBase = headerSize + xorSize;
  for (let y = size - 1; y >= 0; y--) {
    const dstRow = andBase + (size - 1 - y) * andRowBytes;
    for (let x = 0; x < size; x++) {
      const alpha = rgba[(y * size + x) * 4 + 3];
      if (alpha < 16) {
        buf[dstRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  return buf;
}

function encodeIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  let imageOffset = header.length;
  for (let i = 0; i < count; i++) {
    const { size, data } = entries[i];
    const base = 6 + i * 16;
    header[base] = size >= 256 ? 0 : size;
    header[base + 1] = size >= 256 ? 0 : size;
    header[base + 2] = 0; // palette
    header[base + 3] = 0; // reserved
    header.writeUInt16LE(1, base + 4); // planes
    header.writeUInt16LE(32, base + 6); // bpp
    header.writeUInt32LE(data.length, base + 8);
    header.writeUInt32LE(imageOffset, base + 12);
    imageOffset += data.length;
  }

  return Buffer.concat([header, ...entries.map((e) => e.data)]);
}

function main() {
  fs.mkdirSync(BUILD_DIR, { recursive: true });

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const icoEntries = [];
  let png256 = null;

  for (const size of sizes) {
    const ss = size <= 64 ? 4 : 2;
    const rgba = renderRgba(size, ss);
    if (size === 256) {
      png256 = encodePng(256, 256, rgba);
      icoEntries.push({ size: 256, data: png256 });
    } else {
      icoEntries.push({ size, data: encodeIcoBmp(size, rgba) });
    }
  }

  const pngPath = path.join(BUILD_DIR, 'icon.png');
  const icoPath = path.join(BUILD_DIR, 'icon.ico');
  fs.writeFileSync(pngPath, png256);
  fs.writeFileSync(icoPath, encodeIco(icoEntries));

  console.log(`[generate-icon] Wrote ${pngPath} (${png256.length} bytes)`);
  console.log(`[generate-icon] Wrote ${icoPath} (${fs.statSync(icoPath).size} bytes, ${sizes.length} sizes)`);
}

main();

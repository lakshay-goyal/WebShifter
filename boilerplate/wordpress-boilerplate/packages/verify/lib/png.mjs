// Dependency-free PNG decode/encode plus perceptual hashes (node:zlib only).
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Decode an 8-bit non-interlaced PNG into { width, height, rgba }. */
export function decodePng(data) {
  if (!data.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let pos = 8; let header; let palette; const idat = [];
  while (pos < data.length) {
    const length = data.readUInt32BE(pos); const type = data.toString('latin1', pos + 4, pos + 8);
    const body = data.subarray(pos + 8, pos + 8 + length);
    if (crc32(data.subarray(pos + 4, pos + 8 + length)) !== data.readUInt32BE(pos + 8 + length)) throw new Error('PNG CRC mismatch');
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], ctype: body[9], interlace: body[12] };
    else if (type === 'PLTE') palette = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + length;
  }
  const { width, height, depth, ctype, interlace } = header;
  if (depth !== 8 || interlace !== 0) throw new Error('only 8-bit non-interlaced PNGs are supported');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  const raw = inflateSync(Buffer.concat(idat)); const stride = width * channels;
  const rgba = new Uint8Array(width * height * 4); let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)]; const line = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= channels ? line[i - channels] : 0; const b = prev[i]; const c = i >= channels ? prev[i - channels] : 0;
      let pred = 0;
      if (f === 1) pred = a; else if (f === 2) pred = b; else if (f === 3) pred = (a + b) >> 1;
      else if (f === 4) { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = (line[i] + pred) & 255;
    }
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4; const s = x * channels;
      if (ctype === 3) { const p = line[s] * 3; rgba.set([palette[p], palette[p + 1], palette[p + 2], 255], o); }
      else if (channels <= 2) { const g = line[s]; rgba.set([g, g, g, channels === 2 ? line[s + 1] : 255], o); }
      else rgba.set([line[s], line[s + 1], line[s + 2], channels === 4 ? line[s + 3] : 255], o);
    }
    prev = line;
  }
  return { width, height, rgba };
}

/** Encode RGBA pixels as a PNG (filter 0). */
export function encodePng({ width, height, rgba }) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  const chunk = (type, body) => { const head = Buffer.alloc(8); head.writeUInt32BE(body.length); head.write(type, 4, 'latin1'); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body]))); return Buffer.concat([head, body, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

export function crop(image, top, height) {
  const h = Math.max(1, Math.min(height, image.height - top));
  return { width: image.width, height: h, rgba: image.rgba.slice(top * image.width * 4, (top + h) * image.width * 4) };
}

/** Box-average grayscale downscale of the region [0, regionHeight). */
function gray(image, cols, rows, regionHeight = image.height) {
  const out = new Float64Array(cols * rows); const h = Math.min(regionHeight, image.height);
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const y0 = Math.floor((r * h) / rows); const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * h) / rows));
    const x0 = Math.floor((c * image.width) / cols); const x1 = Math.max(x0 + 1, Math.floor(((c + 1) * image.width) / cols));
    let sum = 0; let n = 0;
    for (let y = y0; y < y1; y += Math.max(1, Math.floor((y1 - y0) / 8))) for (let x = x0; x < x1; x += Math.max(1, Math.floor((x1 - x0) / 8))) {
      const o = (y * image.width + x) * 4; sum += 0.299 * image.rgba[o] + 0.587 * image.rgba[o + 1] + 0.114 * image.rgba[o + 2]; n += 1;
    }
    out[r * cols + c] = sum / n;
  }
  return out;
}
const bitsToHex = (bits) => { let hex = ''; for (let i = 0; i < bits.length; i += 4) hex += ((bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3]).toString(16); return hex; };

/** 256-bit average hash and difference hash of the first `regionHeight` pixels (above the fold). */
export function perceptualHashes(image, regionHeight) {
  const a = gray(image, 16, 16, regionHeight); const mean = a.reduce((s, v) => s + v, 0) / a.length;
  const d = gray(image, 17, 16, regionHeight); const dbits = [];
  for (let r = 0; r < 16; r += 1) for (let c = 0; c < 16; c += 1) dbits.push(d[r * 17 + c] < d[r * 17 + c + 1] ? 1 : 0);
  return { ahash: bitsToHex(Array.from(a, (v) => (v >= mean ? 1 : 0))), dhash: bitsToHex(dbits) };
}
export function hashSimilarity(x, y) {
  let same = 0; let total = 0;
  for (let i = 0; i < x.length; i += 1) { const v = parseInt(x[i], 16) ^ parseInt(y[i], 16); for (let b = 0; b < 4; b += 1) { total += 1; if (!((v >> b) & 1)) same += 1; } }
  return same / total;
}
/** Sørensen–Dice ratio over the longest common subsequence of two section signatures. */
export function sequenceSimilarity(a, b) {
  if (!a.length && !b.length) return 1;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return (2 * dp[a.length][b.length]) / (a.length + b.length);
}

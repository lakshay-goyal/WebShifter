// Image header reading: format and pixel dimensions from the first bytes of a file. No decoding, no dependencies.
// Used by the snapshot (logo candidates) and by the token rules (logo must be raster with real dimensions).
import fs from 'node:fs';

export const RASTER_FORMATS = ['png', 'jpeg', 'gif'];

/**
 * @param {Buffer} buf
 * @returns {{format:'png'|'jpeg'|'gif'|'webp'|'svg'|'ico'|null, width:number|null, height:number|null}}
 */
export function imageInfo(buf) {
  const none = { format: null, width: null, height: null };
  if (!buf || buf.length < 12) return none;
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') {
    return buf.length >= 24 ? { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) } : { ...none, format: 'png' };
  }
  if (buf.toString('latin1', 0, 3) === 'GIF') return { format: 'gif', width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xff) { i++; continue; }
      // SOF0–SOF15 carry the frame size, except DHT (C4), JPG (C8) and DAC (CC).
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { format: 'jpeg', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return { ...none, format: 'jpeg' };
  }
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const kind = buf.toString('latin1', 12, 16);
    if (kind === 'VP8X' && buf.length >= 30) return { format: 'webp', width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8 ' && buf.length >= 30) return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L' && buf.length >= 25) {
      const b = buf.readUInt32LE(21);
      return { format: 'webp', width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    return { ...none, format: 'webp' };
  }
  if (buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0) return { format: 'ico', width: buf[6] || 256, height: buf[7] || 256 };
  const head = buf.toString('utf8', 0, Math.min(buf.length, 4096));
  if (/<svg[\s>]/i.test(head)) {
    const tag = /<svg\b[^>]*>/i.exec(head)?.[0] ?? '';
    const num = (name) => { const m = new RegExp(`\\b${name}\\s*=\\s*["']\\s*([0-9.]+)(px)?\\s*["']`, 'i').exec(tag); return m ? Number(m[1]) : null; };
    let width = num('width'), height = num('height');
    const vb = /\bviewBox\s*=\s*["']\s*[-0-9.]+[\s,]+[-0-9.]+[\s,]+([0-9.]+)[\s,]+([0-9.]+)\s*["']/i.exec(tag);
    if (vb) {
      const [vw, vh] = [Number(vb[1]), Number(vb[2])];
      if (width === null && height === null) { width = vw; height = vh; } else if (width === null) width = (height * vw) / vh; else if (height === null) height = (width * vh) / vw;
    }
    return { format: 'svg', width, height };
  }
  return none;
}

/** Read the header of a file on disk. Returns nulls when the file is missing or unrecognised. */
export function imageFileInfo(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(65536);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    return imageInfo(buf.subarray(0, n));
  } catch { return { format: null, width: null, height: null }; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

export const extensionFor = (format) => ({ png: 'png', jpeg: 'jpg', gif: 'gif', webp: 'webp', svg: 'svg', ico: 'ico' }[format] ?? 'bin');

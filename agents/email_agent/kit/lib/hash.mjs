// Hashing: SHA-256 over RFC 8785 canonical JSON for JSON content, raw bytes otherwise (PRD §17.4).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import canonicalize from 'canonicalize';
import { walk } from './paths.mjs';

export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
export const canonicalJson = (value) => canonicalize(value === undefined ? null : value);
export const hashJson = (value) => sha256(canonicalJson(value));

/** RFC 6901 JSON Pointer lookup. Returns undefined when the path does not exist. */
export function pointerGet(doc, pointer) {
  if (!pointer || pointer === '/') return doc;
  let cur = doc;
  for (const raw of pointer.split('/').slice(1)) {
    const key = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur === null || typeof cur !== 'object' || !(key in cur)) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** Copy of a JSON document without the given top-level pointers. */
export function withoutPointers(doc, pointers = []) {
  if (!pointers.length || doc === null || typeof doc !== 'object') return doc;
  const copy = structuredClone(doc);
  for (const p of pointers) {
    const parts = p.split('/').slice(1);
    let cur = copy;
    for (let i = 0; i < parts.length - 1 && cur; i++) cur = cur[parts[i]];
    if (cur && typeof cur === 'object') delete cur[parts[parts.length - 1]];
  }
  return copy;
}

/** Hash a file: canonical JSON for *.json (formatting-insensitive), raw bytes for everything else. */
export function hashFile(file, { exclude = [] } = {}) {
  const buf = fs.readFileSync(file);
  if (file.endsWith('.json')) {
    try { return hashJson(withoutPointers(JSON.parse(buf.toString('utf8')), exclude)); } catch { /* fall through to raw bytes */ }
  }
  return sha256(buf);
}

/** Hash a directory tree: sorted relative paths with the raw-byte hash of each file. */
export function hashDir(dir) {
  return hashJson(walk(dir).map((rel) => [rel, sha256(fs.readFileSync(path.join(dir, rel)))]));
}

/** Hash a file or directory; null when it does not exist. */
export function hashPath(abs, opts) {
  if (!fs.existsSync(abs)) return null;
  return fs.statSync(abs).isDirectory() ? hashDir(abs) : hashFile(abs, opts);
}

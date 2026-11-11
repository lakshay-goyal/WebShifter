// Path resolution. The toolkit writes only under <outputs>/<store_id>/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KIT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WORKSPACE_DIR = path.resolve(KIT_DIR, '..');
export const SKILLS_DIR = path.join(WORKSPACE_DIR, 'skills');

export const STORE_ID_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

/** Outputs root. EMAILKIT_OUTPUTS_DIR overrides it (used by tests and by the examples/ package). */
export function outputsDir() {
  return process.env.EMAILKIT_OUTPUTS_DIR
    ? path.resolve(process.env.EMAILKIT_OUTPUTS_DIR)
    : path.join(WORKSPACE_DIR, 'outputs');
}

export function storeDir(storeId) {
  if (!STORE_ID_RE.test(storeId || '')) {
    const e = new Error(`Invalid store id "${storeId}": use lowercase letters, digits and hyphens.`);
    e.code = 3; throw e;
  }
  return path.join(outputsDir(), storeId);
}

/** Resolve a store-relative path and refuse anything that escapes the store directory. */
export function inStore(storeId, rel) {
  const root = storeDir(storeId);
  const abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error(`Path escapes the store directory: ${rel}`);
  return abs;
}

export function toPosix(p) { return p.split(path.sep).join('/'); }

/** Recursively list files under dir, as sorted POSIX paths relative to dir. */
export function walk(dir, base = dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (ent.name === '.DS_Store') continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(abs, base, acc);
    else acc.push(toPosix(path.relative(base, abs)));
  }
  return acc;
}

/** Minimal glob over store-relative POSIX paths: `*` matches within one segment. Returns sorted matches. */
export function globStore(root, pattern) {
  if (!pattern.includes('*')) return fs.existsSync(path.join(root, pattern)) ? [pattern] : [];
  const segs = pattern.split('/');
  let found = [''];
  for (const seg of segs) {
    const next = [];
    const re = new RegExp('^' + seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
    for (const prefix of found) {
      const dir = path.join(root, prefix);
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
      for (const name of fs.readdirSync(dir).sort()) if (re.test(name)) next.push(prefix ? `${prefix}/${name}` : name);
    }
    found = next;
  }
  return found.sort();
}

export function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

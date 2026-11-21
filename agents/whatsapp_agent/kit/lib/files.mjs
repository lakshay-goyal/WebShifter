import { readFileSync, writeFileSync, mkdirSync, lstatSync, realpathSync, readdirSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
export const read = file => JSON.parse(readFileSync(file, 'utf8'));
export function write(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}
export const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function safePath(root, path) {
  const base = realpathSync(root), target = resolve(base, path), rel = relative(base, target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Path must be inside the workspace');
  let cursor = base;
  for (const component of rel.split('/')) {
    cursor = resolve(cursor, component);
    try { if (lstatSync(cursor).isSymbolicLink()) throw new Error('Symlink paths are refused'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return target;
}
export function snapshotTree(root) {
  const result = {};
  function walk(dir, prefix = '') {
    for (const item of readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
      if (item.name === 'manifest.json' || item.name === 'handoff' || item.name === 'reports') continue;
      const key = `${prefix}${item.name}`;
      if (item.isSymbolicLink()) throw new Error('Symlink artifacts are refused');
      if (item.isDirectory()) walk(resolve(dir, item.name), `${key}/`);
      else result[key] = createHash('sha256').update(readFileSync(resolve(dir, item.name))).digest('hex');
    }
  }
  walk(root); return result;
}

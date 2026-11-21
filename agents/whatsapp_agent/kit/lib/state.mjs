import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, hash, snapshotTree, safePath } from './files.mjs';
export const workspace = fileURLToPath(new URL('../../', import.meta.url));
export const pipeline = read(resolve(workspace, 'kit/pipeline.json')).stages;
export function harnessHash() {
  const files = {};
  function walk(path) {
    for (const e of readdirSync(resolve(workspace, path), { withFileTypes: true })) {
      const rel = `${path}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.mjs') || e.name.endsWith('.json') || e.name === 'SKILL.md') files[rel] = readFileSync(resolve(workspace, rel), 'utf8');
    }
  }
  walk('kit/lib'); walk('kit/schemas'); walk('skills');
  files.cli = readFileSync(resolve(workspace, 'kit/cli.mjs'), 'utf8');
  files.pipeline = pipeline;
  return hash(files);
}
export function signature(root, index) {
  const values = {};
  // Raw client inputs are upstream of every authored stage.
  values.source_inputs = Object.fromEntries(Object.entries(snapshotTree(root))
    .filter(([file]) => file === 'brief.md' || file.startsWith('sources/')));
  for (const stage of pipeline.slice(0, index + 1)) for (const file of stage.files) {
    const path = safePath(root, file);
    if (!existsSync(path)) return null;
    values[file] = readFileSync(path, 'utf8');
  }
  return hash({ harness: harnessHash(), files: values });
}
export function planState(root) {
  const manifest = read(resolve(root, 'manifest.json'));
  return pipeline.map((stage, index) => {
    const sig = signature(root, index), record = manifest.stages[stage.id];
    return { id: stage.id, skill: stage.skill, files: stage.files,
      state: !sig ? 'missing' : !record ? 'unrecorded' : sig !== record.signature ? 'stale' : 'current', signature: sig };
  });
}

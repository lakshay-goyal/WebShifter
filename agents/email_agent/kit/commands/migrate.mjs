// migrate --store <id> — apply pending schema migrations (PRD §18.3).
// Migrations live at kit/migrations/<schema-name>/<from>__<to>.mjs and export `migrate(doc) → doc` (deterministic, idempotent).
import fs from 'node:fs';
import path from 'node:path';
import { EXIT, need } from '../lib/cli.mjs';
import { KIT_DIR, storeDir, globStore, readJson, writeJson } from '../lib/paths.mjs';
import { declaredSchema } from '../lib/schema.mjs';
import { loadPipeline, loadManifest, saveManifest, TOOLKIT_VERSION } from '../lib/manifest.mjs';

export const meta = { summary: 'Report and apply pending schema migrations', usage: 'migrate --store <id> [--check]' };

export async function run({ args }) {
  const store = need(args, 'store');
  const root = storeDir(store);
  const manifest = loadManifest(store);
  const applied = [];
  const pending = [];
  for (const specs of Object.values(loadPipeline().families)) {
    for (const spec of specs) for (const rel of globStore(root, spec.glob)) {
      let doc = readJson(path.join(root, rel));
      for (let guard = 0; guard < 20; guard++) {
        const { name, version } = declaredSchema(doc);
        const dir = path.join(KIT_DIR, 'migrations', name ?? '');
        const step = name && fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.startsWith(`${version}__`) && f.endsWith('.mjs')) : null;
        if (!step) break;
        pending.push({ file: rel, migration: `${name}/${step}` });
        if (args.flags.check) break;
        doc = (await import(path.join(dir, step))).migrate(doc);
        writeJson(path.join(root, rel), doc);
        applied.push({ file: rel, migration: `${name}/${step}` });
      }
    }
  }
  if (applied.length) { manifest.toolkit_version = TOOLKIT_VERSION; saveManifest(store, manifest); }
  const summary = pending.length
    ? [`${args.flags.check ? 'Pending' : 'Applied'} ${pending.length} migration step(s):`, ...pending.map((p) => `  ${p.file} ← ${p.migration}`), ...(args.flags.check ? [] : ['Re-run the affected stages\' validation and record them.'])]
    : ['No pending migrations.'];
  return { code: EXIT.OK, summary, data: { store, pending, applied } };
}

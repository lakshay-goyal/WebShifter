// validate schema <file…>            — JSON Schema validation against the declared version.
// validate <family> --store <id>     — schema plus the semantic rules in kit/lib/rules/<family>.mjs.
// A rules module exports: async function check({ store, root, files, load, pipeline }) → finding[]
import fs from 'node:fs';
import path from 'node:path';
import { UsageError, need } from '../lib/cli.mjs';
import { KIT_DIR, storeDir, globStore, readJson } from '../lib/paths.mjs';
import { validateFile } from '../lib/schema.mjs';
import { finding, findingsResult } from '../lib/findings.mjs';
import { loadPipeline } from '../lib/manifest.mjs';

export const meta = {
  summary: 'Validate canonical files: schema, and semantic rules per artifact family',
  usage: ['validate schema <file…>', 'validate <site|profile|tokens|plan|workflows|content|report|workbook|handoff|manifest|runtime> --store <id>'],
};

const OWNER = {
  site: 'website-analyzer', profile: 'business-discovery', tokens: 'design-system-extractor', plan: 'email-strategy-planner',
  workflows: 'email-workflow-generator', content: 'email-copywriter', report: 'email-quality-auditor', workbook: 'excel-report-builder',
  handoff: 'integration-handoff', manifest: 'ecommerce-email-automation', runtime: 'email-workflow-generator',
};
const AREA = { site: 'site', profile: 'profile', tokens: 'tokens', plan: 'plan', workflows: 'workflow', content: 'content', report: 'package', workbook: 'workbook', handoff: 'handoff', manifest: 'package', runtime: 'integration' };

function schemaFindings(absFile, artifact, schemaName, family) {
  const res = validateFile(absFile, schemaName);
  return res.errors.map((e) => finding({
    check: 'SCHEMA', severity: 'critical', area: AREA[family] ?? 'package', artifact, location: e.pointer,
    message: e.message, recommended_fix: `Make the file valid against urn:emailkit:${schemaName ?? res.name ?? '?'} (kit/schemas/).`,
    owner_skill: OWNER[family] ?? 'ecommerce-email-automation',
  }));
}

/** Schema-validate every file of a family. Exported so the audit can reuse it. */
export function validateFamilySchemas(store, family) {
  const root = storeDir(store);
  const specs = loadPipeline().families[family];
  if (!specs) throw new UsageError(`Unknown family "${family}". Families: ${Object.keys(loadPipeline().families).join(', ')}`);
  const files = [];
  const findings = [];
  for (const spec of specs) {
    for (const rel of globStore(root, spec.glob)) {
      files.push(rel);
      findings.push(...schemaFindings(path.join(root, rel), rel, spec.schema, family));
    }
  }
  return { files, findings };
}

/** Schema plus semantic rules for a family. */
export async function validateFamily(store, family) {
  const root = storeDir(store);
  const { files, findings } = validateFamilySchemas(store, family);
  const rulesFile = path.join(KIT_DIR, 'lib', 'rules', `${family}.mjs`);
  let rules = false;
  if (fs.existsSync(rulesFile)) {
    rules = true;
    const mod = await import(rulesFile);
    const invalid = new Set(findings.map((f) => f.artifact));
    const load = (rel) => { try { return readJson(path.join(root, rel)); } catch { return null; } };
    findings.push(...(await mod.check({ store, root, files, load, pipeline: loadPipeline(), schemaInvalid: invalid })));
  }
  return { files, findings, rules };
}

export async function run({ args }) {
  const sub = args._[0];
  if (!sub) throw new UsageError('Say what to validate.');
  if (sub === 'schema') {
    const targets = args._.slice(1);
    if (!targets.length) throw new UsageError('Give at least one file.');
    const findings = [];
    for (const f of targets) {
      const abs = path.resolve(f);
      if (!fs.existsSync(abs)) throw new UsageError(`File not found: ${f}`);
      findings.push(...schemaFindings(abs, f.split(path.sep).join('/'), undefined, 'manifest'));
    }
    return findingsResult(findings, { label: `validate schema (${targets.length} file${targets.length === 1 ? '' : 's'})`, data: { files: targets } });
  }
  const store = need(args, 'store');
  const { files, findings, rules } = await validateFamily(store, sub);
  return findingsResult(findings, { label: `validate ${sub} (${files.length} file${files.length === 1 ? '' : 's'}${rules ? ', schema + rules' : ', schema'})`, data: { store, family: sub, files } });
}

// workflow summarize --store <id> [--only <workflow_ids>] [--check]
// Derives `sequence_summary` from `steps` in each workflow file (PRD §18.7). The summary lists each send step with its
// position in path order; branch alternatives share a position; durations are left out on purpose, so that copy does
// not depend on timing. Nothing else in the file changes, and a file whose summary is already right is not rewritten.
import fs from 'node:fs';
import path from 'node:path';
import { UsageError, need, listFlag } from '../lib/cli.mjs';
import { storeDir, globStore } from '../lib/paths.mjs';
import { finding, findingsResult } from '../lib/findings.mjs';
import { deriveSequenceSummary } from '../lib/workflow-graph.mjs';

export const meta = {
  summary: 'Derive sequence_summary in workflow files from their steps',
  usage: ['workflow summarize --store <id> [--only <workflow_ids>] [--check]'],
};

/** Return the document with sequence_summary set, keeping key order (a new key goes right after `steps`). */
function withSummary(wf, summary) {
  if (Object.hasOwn(wf, 'sequence_summary')) return { ...wf, sequence_summary: summary };
  const out = {};
  for (const [k, v] of Object.entries(wf)) {
    out[k] = v;
    if (k === 'steps') out.sequence_summary = summary;
  }
  if (!Object.hasOwn(out, 'sequence_summary')) out.sequence_summary = summary;
  return out;
}

function summarize({ args }) {
  const store = need(args, 'store');
  const only = listFlag(args, 'only');
  const checkOnly = args.flags.check === true;
  const root = storeDir(store);
  if (!fs.existsSync(root)) throw new UsageError(`Store "${store}" does not exist. Run: node kit/cli.mjs init ${store} --url <url>`);
  let files = globStore(root, 'workflows/*.workflow.json');
  if (only) {
    const wanted = new Set(only.map((id) => `workflows/${id}.workflow.json`));
    const missing = [...wanted].filter((f) => !files.includes(f));
    if (missing.length) throw new UsageError(`No workflow file for: ${missing.map((f) => f.slice(10, -14)).join(', ')}`);
    files = files.filter((f) => wanted.has(f));
  }
  const updated = [];
  const unchanged = [];
  const findings = [];
  const problem = (artifact, check, message, recommended_fix) => findings.push(finding({ check, severity: 'critical', area: 'workflow', artifact, location: '/steps', message, recommended_fix, owner_skill: 'email-workflow-generator' }));
  for (const rel of files) {
    const abs = path.join(root, rel);
    let wf;
    try { wf = JSON.parse(fs.readFileSync(abs, 'utf8')); } catch (err) {
      problem(rel, 'SCHEMA', `Not valid JSON: ${err.message}`, 'Fix the JSON syntax.');
      continue;
    }
    const derived = deriveSequenceSummary(wf);
    if (!derived.ok) {
      problem(rel, 'WF-02', `Cannot derive sequence_summary: ${derived.reason}.`, 'Fix the step graph (run validate workflows for details), then run workflow summarize again.');
      continue;
    }
    if (JSON.stringify(wf.sequence_summary ?? null) === JSON.stringify(derived.summary)) { unchanged.push(rel); continue; }
    updated.push(rel);
    if (checkOnly) problem(rel, 'WFX-09', 'sequence_summary does not match the steps.', `Run: node kit/cli.mjs workflow summarize --store ${store}`);
    else fs.writeFileSync(abs, `${JSON.stringify(withSummary(wf, derived.summary), null, 2)}\n`);
  }
  const res = findingsResult(findings, {
    label: `workflow summarize${checkOnly ? ' --check' : ''} (${files.length} file${files.length === 1 ? '' : 's'}: ${updated.length} ${checkOnly ? 'out of date' : 'updated'}, ${unchanged.length} unchanged)`,
    data: { store, files, updated: checkOnly ? [] : updated, out_of_date: checkOnly ? updated : [], unchanged },
  });
  if (!checkOnly) for (const rel of updated) res.summary.push(`  updated ${rel}`);
  return res;
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'summarize') return summarize({ args });
  throw new UsageError(sub ? `Unknown subcommand "workflow ${sub}".` : 'Say what to do: workflow summarize.');
}

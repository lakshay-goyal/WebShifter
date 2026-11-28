// Deterministic part of evals/cases.json. Each check copies the fictional example, applies file
// edits ({file, op:'set'|'delete', path:[key|index|{id}], value}) and asserts validator, simulator
// or CLI behaviour. Prose `expect` items remain for agent-level (LLM) review.
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { read, write } from './files.mjs';
import { applyVectorPatch } from './vectors.mjs';
import { validatePackage } from './validate.mjs';
import { simulate } from './simulate.mjs';

function editPackage(root, edits = []) {
  const byFile = new Map();
  for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
  for (const [file, list] of byFile) write(resolve(root, file), applyVectorPatch(read(resolve(root, file)), list));
}
export function runEvalCheck(check, { example, cli }) {
  const root = mkdtempSync(resolve(tmpdir(), 'zapo-eval-'));
  try {
    cpSync(example, root, { recursive: true });
    if (check.check === 'export_draft_only' || check.check === 'review_stale_after_edit')
      return cli(check, root, () => editPackage(root, check.edits));
    editPackage(root, check.edits);
    if (check.check === 'validator_finding') {
      const codes = validatePackage(root).findings.map(f => f.code);
      return codes.includes(check.code) ? null : `expected finding ${check.code}, got ${codes.join(', ') || 'none'}`;
    }
    if (check.check === 'validator_clean') {
      const findings = validatePackage(root).findings;
      return findings.length ? `expected a clean package, got ${findings.map(f => `${f.code}:${f.message}`).join('; ')}` : null;
    }
    if (check.check === 'simulation') {
      const checked = validatePackage(root);
      if (!checked.ok) return `package invalid: ${checked.findings.map(f => f.code).join(', ')}`;
      for (const locale of checked.data.profile.languages) {
        const run = simulate(checked.data, check.scenario, locale);
        if (!run.ok) return `${locale}: ${run.failures.join('; ')}`;
        if (check.no_bot_after_event !== undefined) {
          const events = run.transcript.map((t, i) => [t, i]).filter(([t]) => t.actor !== 'bot');
          const from = events[check.no_bot_after_event]?.[1] ?? -1;
          if (run.transcript.slice(from + 1).some(t => t.actor === 'bot')) return `${locale}: bot sent after event ${check.no_bot_after_event}`;
        }
      }
      return null;
    }
    return `unknown check ${check.check}`;
  } finally { rmSync(root, { recursive: true, force: true }); }
}
export function runEvals(cases, context) {
  const results = cases.flatMap(c => (c.deterministic ?? []).map(check => {
    const problem = runEvalCheck(check, context);
    return { case: c.id, check: check.id, ok: !problem, ...(problem ? { problem } : {}) };
  }));
  return { ok: results.every(r => r.ok), passed: results.filter(r => r.ok).length, total: results.length,
    manual: cases.flatMap(c => c.expect.map(e => `${c.id}: ${e}`)).length, results };
}

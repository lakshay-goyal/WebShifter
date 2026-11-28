// export-plugin --store <id> [--out <file>] [--tenant <t>] [--generated-at <ISO>] [--only-passing] [--no-meta] [--require-approvals]
// Emit agency-email-bundle/v1 for the agency plugin runtimes (Shopify app, WordPress module). A workflow is written with
// status "validated" only when the kit validation (workflows + content) and the runtime-profile check (RT-*) pass for it
// and for every email it sends. Without --only-passing, any failing workflow refuses the whole export.
import fs from 'node:fs';
import path from 'node:path';
import { EXIT, need, UsageError } from '../lib/cli.mjs';
import { storeDir } from '../lib/paths.mjs';
import { sortFindings, countBySeverity } from '../lib/findings.mjs';
import { loadStorePackage, assembleBundle, checkBundleEnvelope } from '../lib/plugin-bundle.mjs';
import { checkRuntimeCompatibility, loadRuntimeProfile } from '../lib/runtime-profile.mjs';
import { loadManifest, approvalStates } from '../lib/manifest.mjs';
import { validateFamily } from './validate.mjs';

export const meta = {
  summary: 'Export agency-email-bundle/v1 for the plugin runtimes (status validated only after all checks pass)',
  usage: ['export-plugin --store <id> [--out <file>] [--tenant <t>] [--generated-at <ISO>] [--only-passing] [--no-meta] [--require-approvals]'],
  booleans: ['only-passing', 'no-meta', 'require-approvals'],
};

export const DEFAULT_OUT = 'export/agency-email-bundle.json';

/** Which workflows a finding blocks. */
function blockedWorkflows(f, workflows) {
  const all = workflows.map((w) => w.wf.workflow_id);
  if (f.artifact === 'workflows' || f.artifact === 'plan/email-plan.json' || f.artifact === 'business-profile.json') return all;
  const wf = workflows.find((w) => w.rel === f.artifact);
  if (wf) return [wf.wf.workflow_id];
  const em = /(em_[a-z0-9_]+)/.exec(f.artifact)?.[1];
  if (em) return workflows.filter((w) => (w.wf.steps ?? []).some((s) => s.email_id === em)).map((w) => w.wf.workflow_id);
  return all;
}

export async function exportPluginBundle({ store, out, tenant, generatedAt, onlyPassing = false, withMeta = true, requireApprovals = false }) {
  const root = storeDir(store);
  if (!fs.existsSync(root)) throw new UsageError(`Store "${store}" does not exist under the outputs directory.`);
  const profile = loadRuntimeProfile();
  const pkg = loadStorePackage(root);
  if (!pkg.workflows.length) return { code: EXIT.FINDINGS, summary: ['Refused: the store has no workflows to export.'], data: { store, written: null }, findings: [] };

  const approvals = approvalStates(store, loadManifest(store));
  const unapproved = Object.entries(approvals).filter(([, s]) => s !== 'approved').map(([g, s]) => `${g} (${s})`);
  if (requireApprovals && unapproved.length) return { code: EXIT.FINDINGS, summary: [`Refused: gate approvals are not current: ${unapproved.join(', ')}.`], data: { store, approvals, written: null }, findings: [] };

  const kit = [...(await validateFamily(store, 'workflows')).findings, ...(await validateFamily(store, 'content')).findings];
  const runtime = checkRuntimeCompatibility(pkg);
  for (const rel of pkg.missing) runtime.push({ check: 'RT-15', severity: 'critical', area: 'template', artifact: rel, location: '', message: `${rel} is missing.`, recommended_fix: 'Build it first.', owner_skill: 'email-template-builder', blocks_deployment: true });
  const findings = sortFindings([...kit, ...runtime]);
  const failed = new Map();
  for (const f of findings.filter((x) => x.severity === 'critical')) for (const id of blockedWorkflows(f, pkg.workflows)) failed.set(id, [...(failed.get(id) ?? []), f]);
  const passing = pkg.workflows.filter((w) => !failed.has(w.wf.workflow_id));
  const results = pkg.workflows.map((w) => ({ workflow_id: w.wf.workflow_id, trigger: w.wf.trigger?.event, source_status: w.wf.status, exported: !failed.has(w.wf.workflow_id) && (onlyPassing || !failed.size), critical: (failed.get(w.wf.workflow_id) ?? []).map((f) => `${f.check} ${f.message}`) }));
  const head = (label) => [label, ...results.map((r) => `  ${r.exported ? 'exported' : r.critical.length ? 'fails' : 'passes, not exported'} ${r.workflow_id} (${r.trigger})${r.critical.length ? ` — ${r.critical.length} critical: ${r.critical.slice(0, 3).join(' | ')}` : ''}`)];

  if ((failed.size && !onlyPassing) || !passing.length) {
    return { code: EXIT.FINDINGS, summary: head(`Refused: ${failed.size} of ${pkg.workflows.length} workflow(s) fail the kit or runtime-profile checks${onlyPassing ? '; none pass' : ' (use --only-passing to export the rest)'}. Nothing written.`), findings, data: { store, written: null, results, approvals, counts: countBySeverity(findings) } };
  }
  // Top-level nulls (priority: null, send_window: null) mean "absent"; drop them so every importer reads them the same way.
  const workflows = passing.map(({ wf }) => ({ ...Object.fromEntries(Object.entries(wf).filter(([, v]) => v !== null)), status: profile.bundle.required_workflow_status }));
  const bundle = assembleBundle({ workflows, emails: pkg.emails, tenant: tenant ?? store, generatedAt: generatedAt ?? new Date().toISOString(), runtimeProfile: profile.profile, meta: withMeta });
  const bytes = Buffer.byteLength(JSON.stringify(bundle));
  const late = [...checkRuntimeCompatibility({ workflows: workflows.map((wf, i) => ({ rel: passing[i].rel, wf })), emails: pkg.emails, bundleBytes: bytes })].filter((f) => f.severity === 'critical');
  const envelope = checkBundleEnvelope(bundle, profile);
  if (late.length || envelope.length) {
    return { code: EXIT.FINDINGS, summary: [`Refused: the assembled bundle fails: ${[...late.map((f) => f.message), ...envelope].slice(0, 5).join('; ')}`], findings: sortFindings([...findings, ...late]), data: { store, written: null, results, envelope } };
  }
  const outFile = out ? path.resolve(out) : path.join(root, DEFAULT_OUT);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(bundle, null, 2) + '\n', { mode: 0o600 });
  const written = out ? outFile : DEFAULT_OUT;
  const summary = head(`Wrote ${written}: ${workflows.length} workflow(s) with status validated, ${Object.keys(bundle.emails).length} email(s), ${bytes} bytes. Imports land as drafts; the client publishes.`);
  if (unapproved.length) summary.push(`  note: gate approvals not current: ${unapproved.join(', ')} — the bundle is runtime-valid but not release-approved.`);
  return { code: EXIT.OK, summary, findings, data: { store, written: outFile, results, approvals, bytes, counts: countBySeverity(findings) } };
}

export async function run({ args }) {
  const store = need(args, 'store');
  return exportPluginBundle({
    store,
    out: typeof args.flags.out === 'string' ? args.flags.out : undefined,
    tenant: typeof args.flags.tenant === 'string' ? args.flags.tenant : undefined,
    generatedAt: typeof args.flags['generated-at'] === 'string' ? args.flags['generated-at'] : undefined,
    onlyPassing: !!args.flags['only-passing'],
    withMeta: !args.flags['no-meta'],
    requireApprovals: !!args.flags['require-approvals'],
  });
}

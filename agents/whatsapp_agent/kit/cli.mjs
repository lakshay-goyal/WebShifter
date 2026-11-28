#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync, cpSync, symlinkSync, lstatSync } from 'node:fs';
import { resolve, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, pipeline, planState, signature, harnessHash } from './lib/state.mjs';
import { read, write, safePath, snapshotTree, hash } from './lib/files.mjs';
import { validatePackage, artifacts, families } from './lib/validate.mjs';
import { simulateAll } from './lib/simulate.mjs';
import { buildRuntimeBundle, agentVersion } from './lib/bundle.mjs';
import { APPROVALS_SCHEMA, approvalKey, signApprovals, verifyApprovals } from './lib/approvals.mjs';
import { conversationVectors } from './lib/runtime-profile.mjs';
import { checkAllVectors } from './lib/vectors.mjs';
import { runEvals } from './lib/evals.mjs';

const help = `Zapo WhatsApp agent ${agentVersion} — static authoring; no network or model calls.
node kit/cli.mjs setup [--check]
node kit/cli.mjs init <client-id>
node kit/cli.mjs manifest plan|status|record --client <id> [--stage <stage>]
node kit/cli.mjs validate --client <id>
node kit/cli.mjs simulate --client <id>
node kit/cli.mjs review --client <id> --by <name>
node kit/cli.mjs export --client <id> --target shopify|wordpress|woocommerce|custom
node kit/cli.mjs approve --client <id> --by <name> [--out <approvals.json>]   (needs WHATSAPP_AGENT_APPROVAL_KEY)
node kit/cli.mjs build --client <id> --approvals <file> [--out <bundle.json>] [--tenant <id>]
node kit/cli.mjs vectors        run agents/contracts/whatsapp/conversation-vectors.json on the reference engine
node kit/cli.mjs eval           run the deterministic checks in evals/cases.json
Use --dir <package-path> instead of --client for fixture validation/simulation.
All commands accept --json; --help prints this text.
export writes the runtime bundle both plugins import (always a draft there) plus the contract files; go_live=false.
build is the headless path: validate, simulate, record stages, verify the signed design approval, write the bundle.
review records an operator's explicit design review, never Meta template approval.`;
const args = process.argv.slice(2);
let positional = [], flags = {};
const valued = ['client', 'stage', 'dir', 'by', 'target', 'approvals', 'out', 'tenant'];
function parseArgs() {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-h') { flags.help = true; continue; }
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      if (!['json', 'check', 'help', ...valued].includes(key)) throw new Error(`Unknown option --${key}`);
      if (['json', 'check', 'help'].includes(key)) flags[key] = true;
      else { if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for --${key}`); flags[key] = args[++i]; }
    } else positional.push(args[i]);
  }
}
const emit = result => process.stdout.write(`${flags.json ? JSON.stringify(result, null, 2) : typeof result === 'string' ? result : JSON.stringify(result, null, 2)}\n`);
function clientRoot() {
  if (flags.dir) return safePath(workspace, flags.dir);
  if (!/^[a-z][a-z0-9_-]{0,79}$/.test(flags.client ?? '')) throw new Error('Supply --client with a safe client id');
  return safePath(workspace, `outputs/${flags.client}`);
}
function validate(root, selected = families) {
  const result = validatePackage(root, selected);
  return { ok: result.ok, findings: result.findings };
}
function audit(root) {
  const checked = validatePackage(root);
  if (!checked.ok) return { ok: false, findings: checked.findings, simulations: [] };
  const simulations = simulateAll(checked.data);
  const findings = simulations.filter(r => !r.ok).flatMap(r => r.failures.map(message => ({ code: 'SIMULATION', file: `${r.id}:${r.locale}`, message })));
  return { ok: !findings.length, findings, simulations, data: checked.data };
}
const packageDigest = root => hash({ files: snapshotTree(root), harness: harnessHash() });
function recordStage(root, stageId) {
  const index = pipeline.findIndex(s => s.id === stageId); if (index < 0) throw new Error('Unknown --stage');
  const states = planState(root);
  if (states.slice(0, index).some(s => s.state !== 'current')) throw new Error('Record current upstream stages first');
  const selectedFiles = pipeline.slice(0, index + 1).flatMap(s => s.files);
  const result = validate(root, families.filter(f => selectedFiles.includes(artifacts[f])));
  if (!result.ok) return result;
  const m = read(resolve(root, 'manifest.json'));
  m.stages[stageId] = { signature: signature(root, index), recorded_at: new Date().toISOString() };
  write(resolve(root, 'manifest.json'), m);
  return { ok: true, stage: stageId };
}
/** Write the handoff: runtime bundle (plugin import) plus the contract files. */
export function exportPackage(root, target, { tenant } = {}) {
  const report = audit(root);
  if (!report.ok) return { code: 1, output: { ok: false, findings: report.findings } };
  if (planState(root).some(s => s.state !== 'current')) throw new Error('Record current stages before export');
  const admin = read(resolve(root, 'admin/contract.json'));
  if (!admin.targets.includes(target)) throw new Error('Target not declared in admin contract');
  const files = snapshotTree(root), digest = hash({ files, harness: harnessHash() });
  const manifest = read(resolve(root, 'manifest.json'));
  const out = safePath(root, `handoff/${target}/${digest.slice(0, 12)}`);
  if (existsSync(out)) throw new Error('Export already exists; refusing to overwrite it');
  mkdirSync(out, { recursive: true });
  for (const file of Object.values(artifacts)) { mkdirSync(dirname(resolve(out, file)), { recursive: true }); cpSync(resolve(root, file), resolve(out, file)); }
  const bundle = buildRuntimeBundle(report.data, { tenant: tenant ?? manifest.client_id });
  write(resolve(out, 'whatsapp-runtime-bundle.json'), bundle);
  const { data: _data, ...validation } = report;
  write(resolve(out, 'validation-report.json'), validation);
  const reviewed = manifest.review?.digest === digest;
  write(resolve(out, 'package.json'), { version: '2.0.0', target, digest, runtime_profile: bundle.meta.runtime_profile,
    package_revision: bundle.meta.package_revision, bundle: 'whatsapp-runtime-bundle.json', status: 'validated',
    implementation_status: 'runtime_bundle', import: 'draft', go_live: false,
    review: reviewed ? manifest.review : null, gaps: admin.gaps, source_files: files });
  writeFileSync(resolve(out, 'README.md'), `# WhatsApp handoff\n\nTarget: ${target}. go_live=false.\n\nImport \`whatsapp-runtime-bundle.json\` in the client's WhatsApp admin (Shopify: WhatsApp support → Workflow → import; WordPress: Tools → WhatsApp Support → Import a runtime bundle). It lands as a draft; the client edits it and publishes. Provider credentials, business hours, STOP text and order lookup are entered by the client in the WhatsApp settings. All provider templates remain drafts.\n`);
  cpSync(resolve(workspace, 'docs/ADMIN_CONTRACT.md'), resolve(out, 'ADMIN_CONTRACT.md'));
  cpSync(resolve(workspace, 'docs/WHATSAPP_RULES.md'), resolve(out, 'WHATSAPP_RULES.md'));
  return { code: 0, output: { ok: true, path: out, bundle: resolve(out, 'whatsapp-runtime-bundle.json'), package_revision: bundle.meta.package_revision, go_live: false, reviewed } };
}
function writeNew(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
}
function resolveOut(root, out, fallback) {
  if (!out) return safePath(root, fallback);
  return isAbsolute(out) ? out : resolve(process.cwd(), out);
}
/** Headless build: no prompts; approval comes from a signed file. */
export function buildPackage(root, { approvalsFile, out, tenant, clientId }) {
  const report = audit(root);
  if (!report.ok) return { code: 1, output: { ok: false, stage: 'validate', findings: report.findings } };
  for (const stage of pipeline) {
    const state = planState(root).find(s => s.id === stage.id);
    if (state.state === 'current') continue;
    const recorded = recordStage(root, stage.id);
    if (!recorded.ok) return { code: 1, output: { ok: false, stage: stage.id, findings: recorded.findings } };
  }
  if (!approvalsFile) throw new Error('build requires --approvals <signed approvals file>');
  const digest = packageDigest(root);
  const verdict = verifyApprovals(read(resolve(process.cwd(), approvalsFile)), approvalKey(), { client: clientId, digest });
  if (!verdict.ok) return { code: 1, output: { ok: false, stage: 'approval', problems: verdict.problems } };
  const manifest = read(resolve(root, 'manifest.json'));
  manifest.review = { by: verdict.approval.approver, reviewed_at: verdict.approval.approved_at, digest, scope: 'design_only', via: 'signed_approval' };
  write(resolve(root, 'manifest.json'), manifest);
  const bundle = buildRuntimeBundle(report.data, { tenant: tenant ?? clientId });
  const target = resolveOut(root, out, `handoff/runtime/${bundle.meta.package_revision.slice(7, 19)}/whatsapp-runtime-bundle.json`);
  if (existsSync(target)) throw new Error('Bundle already exists; refusing to overwrite it');
  writeNew(target, bundle);
  const result = { ok: true, status: 'validated', bundle: target, package_revision: bundle.meta.package_revision, runtime_profile: bundle.meta.runtime_profile,
    simulations: report.simulations.length, reviewed_by: verdict.approval.approver, import: 'draft', go_live: false };
  writeNew(resolve(dirname(target), 'build-report.json'), { ...result, digest, built_at: new Date().toISOString() });
  return { code: 0, output: result };
}
/** Eval checks that need the CLI flow (stages, review, export) on a temporary package copy. */
function evalCliCheck(check, root, applyEdits) {
  write(resolve(root, 'manifest.json'), { version: '1.0.0', client_id: 'eval', stages: {}, review: null });
  for (const stage of pipeline) { const r = recordStage(root, stage.id); if (!r.ok) return `stage ${stage.id} failed`; }
  if (check.check === 'export_draft_only') {
    const { code, output } = exportPackage(root, 'shopify');
    if (code) return 'export failed';
    const pkg = read(resolve(output.path, 'package.json'));
    if (pkg.go_live !== false || pkg.import !== 'draft' || pkg.review) return 'export must be an unreviewed draft with go_live=false';
    const bundle = read(output.bundle);
    if (bundle.meta?.runtime_profile !== 'whatsapp/2') return 'bundle meta missing';
    return null;
  }
  const m = read(resolve(root, 'manifest.json'));
  m.review = { by: 'eval', reviewed_at: new Date().toISOString(), digest: packageDigest(root), scope: 'design_only' };
  write(resolve(root, 'manifest.json'), m);
  applyEdits();
  const stale = read(resolve(root, 'manifest.json')).review.digest !== packageDigest(root);
  const stages = planState(root).filter(s => s.state === 'stale').length;
  return stale && stages ? null : 'an edited package must invalidate review and dependent stages';
}
try {
  parseArgs();
  const [command, action] = positional;
  if (flags.help || !command || command === 'help') { emit(help); }
  else if (command === 'setup') {
    const links = ['.agents/skills', '.claude/skills'];
    const missing = [];
    for (const link of links) {
      const path = resolve(workspace, link);
      if (existsSync(path)) {
        if (!lstatSync(path).isSymbolicLink() || readFileSync(resolve(path, 'whatsapp-automation/SKILL.md'), 'utf8') !== readFileSync(resolve(workspace, 'skills/whatsapp-automation/SKILL.md'), 'utf8'))
          throw new Error(`Existing ${link} differs; refusing to replace it`);
      } else if (flags.check) missing.push(link);
      else { mkdirSync(dirname(path), { recursive: true }); symlinkSync('../skills', path); }
    }
    emit({ ok: !missing.length, missing }); if (missing.length) process.exitCode = 2;
  } else if (command === 'init') {
    flags.client = action; const root = clientRoot();
    if (existsSync(root)) throw new Error('Client already exists; resume with manifest plan');
    mkdirSync(root, { recursive: true });
    cpSync(resolve(workspace, 'skills/whatsapp-business-discovery/assets/brief-template.md'), resolve(root, 'brief.md'));
    write(resolve(root, 'manifest.json'), { version: '1.0.0', client_id: action, stages: {}, review: null });
    emit({ ok: true, root, next: 'Fill brief.md; use $whatsapp-automation to author the package' });
  } else if (command === 'validate') {
    const result = validate(clientRoot()); emit(result); if (!result.ok) process.exitCode = 1;
  } else if (command === 'simulate') {
    const root = clientRoot(), { data: _data, ...result } = audit(root);
    // Examples and custom --dir packages are read-only. Outputs get a reproducible local report.
    if (!flags.dir) write(resolve(root, 'reports/simulation-report.json'), { ...result, covers: snapshotTree(root), harness: harnessHash() });
    emit(result); if (!result.ok) process.exitCode = 1;
  } else if (command === 'manifest') {
    const root = clientRoot();
    if (['plan', 'status'].includes(action)) {
      const stages = planState(root), manifest = read(resolve(root, 'manifest.json'));
      const digest = packageDigest(root);
      emit({ stages, review: manifest.review?.digest === digest ? 'current' : manifest.review ? 'stale' : 'unreviewed' });
    } else if (action === 'record') {
      if (flags.dir) throw new Error('Record requires --client');
      const result = recordStage(root, flags.stage); emit(result); if (!result.ok) process.exitCode = 1;
    } else throw new Error('Unknown manifest action');
  } else if (command === 'review') {
    if (flags.dir || !flags.by?.trim()) throw new Error('Review requires --client and --by after explicit operator design approval');
    const root = clientRoot(), report = audit(root);
    if (!report.ok || planState(root).some(s => s.state !== 'current')) throw new Error('Review needs current recorded stages and passing simulations');
    const m = read(resolve(root, 'manifest.json'));
    m.review = { by: flags.by, reviewed_at: new Date().toISOString(), digest: packageDigest(root), scope: 'design_only' };
    write(resolve(root, 'manifest.json'), m); emit({ ok: true, scope: 'design_only', go_live: false });
  } else if (command === 'export') {
    if (flags.dir || !['shopify', 'wordpress', 'woocommerce', 'custom'].includes(flags.target)) throw new Error('Export requires --client and a supported --target');
    const { code, output } = exportPackage(clientRoot(), flags.target, { tenant: flags.tenant }); emit(output); process.exitCode = code;
  } else if (command === 'approve') {
    // Agency harness helper: signs the operator's approval of the current package digest.
    if (flags.dir || !flags.by?.trim()) throw new Error('approve requires --client and --by <approver>');
    const root = clientRoot(), report = audit(root);
    if (!report.ok) { emit({ ok: false, findings: report.findings }); process.exitCode = 1; }
    else {
      const doc = signApprovals({ schema: APPROVALS_SCHEMA, version: 1, client_id: flags.client,
        approvals: [{ gate: 'design', approver: flags.by.trim(), approved_at: new Date().toISOString(), covers_sha256: packageDigest(root) }] }, approvalKey());
      const target = resolveOut(root, flags.out, 'reports/approvals.json');
      writeNew(target, doc); emit({ ok: true, approvals: target, covers_sha256: doc.approvals[0].covers_sha256 });
    }
  } else if (command === 'build') {
    if (flags.dir) throw new Error('build requires --client (stages and review are recorded in its manifest)');
    const { code, output } = buildPackage(clientRoot(), { approvalsFile: flags.approvals, out: flags.out, tenant: flags.tenant, clientId: flags.client });
    emit(output); process.exitCode = code;
  } else if (command === 'vectors') {
    const vectors = conversationVectors(), failures = checkAllVectors(vectors);
    emit({ ok: !failures.length, runtime_profile: vectors.runtime_profile, conversations: vectors.cases.length, validation_cases: vectors.validation_cases.length, failures });
    if (failures.length) process.exitCode = 1;
  } else if (command === 'eval') {
    const cases = read(resolve(workspace, 'evals/cases.json')).cases;
    const result = runEvals(cases, { example: resolve(workspace, 'examples/northstar-demo'), cli: evalCliCheck });
    emit(result); if (!result.ok) process.exitCode = 1;
  } else throw new Error(`Unknown command ${command}`);
} catch (error) { emit({ ok: false, error: error.message }); process.exitCode = 1; }

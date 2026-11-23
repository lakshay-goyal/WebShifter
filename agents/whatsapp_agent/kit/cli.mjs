#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync, cpSync, symlinkSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { workspace, pipeline, planState, signature, harnessHash } from './lib/state.mjs';
import { read, write, safePath, snapshotTree, hash } from './lib/files.mjs';
import { validatePackage, artifacts, families } from './lib/validate.mjs';
import { simulateAll } from './lib/simulate.mjs';

const help = `Zapo WhatsApp agent — static authoring only; no network or model calls.
node kit/cli.mjs setup [--check]
node kit/cli.mjs init <client-id>
node kit/cli.mjs manifest plan|status|record --client <id> [--stage <stage>]
node kit/cli.mjs validate --client <id>
node kit/cli.mjs simulate --client <id>
node kit/cli.mjs review --client <id> --by <name>
node kit/cli.mjs export --client <id> --target shopify|wordpress|woocommerce|custom
Use --dir <package-path> instead of --client for fixture validation/simulation.
All commands accept --json. Export always labels artifacts contract_only and go_live=false.
review records an operator's explicit design review, never Meta template approval.`;
const args = process.argv.slice(2);
let positional = [], flags = {};
function parseArgs() {
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    const key = args[i].slice(2);
    if (!['json','check','client','stage','dir','by','target'].includes(key)) throw new Error(`Unknown option --${key}`);
    if (['json','check'].includes(key)) flags[key] = true;
    else { if (!args[i+1] || args[i+1].startsWith('--')) throw new Error(`Missing value for --${key}`); flags[key] = args[++i]; }
  } else positional.push(args[i]);
}
}
const emit = result => process.stdout.write(`${flags.json ? JSON.stringify(result, null, 2) : typeof result === 'string' ? result : JSON.stringify(result, null, 2)}\n`);
function clientRoot() {
  if (flags.dir) return safePath(workspace, flags.dir);
  if (!/^[a-z][a-z0-9_-]{0,99}$/.test(flags.client ?? '')) throw new Error('Supply --client with a safe client id');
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
  return { ok: !findings.length, findings, simulations };
}
try {
  parseArgs();
  const [command, action] = positional;
  if (!command || command === 'help') { emit(help); }
  else if (command === 'setup') {
    const links = ['.agents/skills','.claude/skills'];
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
    const root = clientRoot(), result = audit(root);
    // Examples and custom --dir packages are read-only. Outputs get a reproducible local report.
    if (!flags.dir) write(resolve(root, 'reports/simulation-report.json'), { ...result, covers: snapshotTree(root), harness: harnessHash() });
    emit(result); if (!result.ok) process.exitCode = 1;
  } else if (command === 'manifest') {
    const root = clientRoot();
    if (['plan','status'].includes(action)) {
      const stages = planState(root), manifest = read(resolve(root,'manifest.json'));
      const digest = hash({ files: snapshotTree(root), harness: harnessHash() });
      emit({ stages, review: manifest.review?.digest === digest ? 'current' : manifest.review ? 'stale' : 'unreviewed' });
    } else if (action === 'record') {
      if (flags.dir) throw new Error('Record requires --client');
      const index = pipeline.findIndex(s => s.id === flags.stage); if (index < 0) throw new Error('Unknown --stage');
      const states = planState(root);
      if (states.slice(0,index).some(s => s.state !== 'current')) throw new Error('Record current upstream stages first');
      const selectedFiles = pipeline.slice(0,index+1).flatMap(s => s.files);
      const selected = families.filter(f => selectedFiles.includes(artifacts[f]));
      const result = validate(root, selected);
      if (!result.ok) { emit(result); process.exitCode = 1; }
      else {
        const m = read(resolve(root,'manifest.json')); m.stages[flags.stage] = { signature: signature(root,index), recorded_at: new Date().toISOString() };
        write(resolve(root,'manifest.json'),m); emit({ ok:true, stage:flags.stage });
      }
    } else throw new Error('Unknown manifest action');
  } else if (command === 'review') {
    if (flags.dir || !flags.by?.trim()) throw new Error('Review requires --client and --by after explicit operator design approval');
    const root = clientRoot(), report = audit(root);
    if (!report.ok || planState(root).some(s => s.state !== 'current')) throw new Error('Review needs current recorded stages and passing simulations');
    const m = read(resolve(root, 'manifest.json'));
    m.review = { by: flags.by, reviewed_at: new Date().toISOString(), digest: hash({ files: snapshotTree(root), harness: harnessHash() }), scope: 'design_only' };
    write(resolve(root,'manifest.json'),m); emit({ ok:true, scope:'design_only', go_live:false });
  } else if (command === 'export') {
    if (flags.dir || !['shopify','wordpress','woocommerce','custom'].includes(flags.target)) throw new Error('Export requires --client and a supported --target');
    const root = clientRoot(), report = audit(root);
    if (!report.ok) { emit(report); process.exitCode = 1; }
    else {
      if (planState(root).some(s => s.state !== 'current')) throw new Error('Record current stages before export');
      const admin = read(resolve(root,'admin/contract.json'));
      if (!admin.targets.includes(flags.target)) throw new Error('Target not declared in admin contract');
      const files = snapshotTree(root), digest = hash({ files, harness: harnessHash() });
      const manifest = read(resolve(root,'manifest.json'));
      const target = safePath(root, `handoff/${flags.target}/${digest.slice(0,12)}`);
      if (existsSync(target)) throw new Error('Export already exists; refusing to overwrite it');
      mkdirSync(target, { recursive: true });
      for (const file of Object.values(artifacts)) { mkdirSync(dirname(resolve(target,file)), { recursive: true }); cpSync(resolve(root,file),resolve(target,file)); }
      write(resolve(target,'validation-report.json'), report);
      write(resolve(target,'package.json'), { version:'1.0.0', target:flags.target, digest,
        implementation_status:'contract_only', go_live:false,
        review:manifest.review?.digest === digest ? manifest.review : null,
        gaps:admin.gaps, source_files:files });
      writeFileSync(resolve(target,'README.md'), `# WhatsApp authoring handoff\n\nTarget: ${flags.target}. Contract only; go_live=false.\n\nNo plugin, provider credentials, webhook endpoint, database, admin interface or template approval is supplied. Implement docs/ADMIN_CONTRACT.md from the authoring workspace before deployment. All provider templates remain drafts.\n`);
      cpSync(resolve(workspace,'docs/ADMIN_CONTRACT.md'),resolve(target,'ADMIN_CONTRACT.md'));
      cpSync(resolve(workspace,'docs/WHATSAPP_RULES.md'),resolve(target,'WHATSAPP_RULES.md'));
      emit({ ok:true, path:target, go_live:false, reviewed:!!(manifest.review?.digest === digest) });
    }
  } else throw new Error(`Unknown command ${command}`);
} catch (error) { emit({ ok:false, error:error.message }); process.exitCode = 1; }

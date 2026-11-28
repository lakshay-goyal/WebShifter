// manifest plan | status | record | approve — the contract every stage and the orchestrator rely on.
import fs from 'node:fs';
import path from 'node:path';
import { EXIT, UsageError, EnvError, need, listFlag, runCommand } from '../lib/cli.mjs';
import { storeDir, readJson } from '../lib/paths.mjs';
import {
  loadManifest, saveManifest, loadPipeline, stageDef, computeStates, stageStatus, matchesOnly, approvalStates,
  approvalCoversHash, snapshotArtifact, skillVersion, resolveTargets, TOOLKIT_VERSION, CANONICAL_STAGES,
} from '../lib/manifest.mjs';

export const meta = {
  summary: 'Plan, inspect, record and approve pipeline state',
  usage: [
    'manifest plan --store <id> --mode <mode> [--only <ids>] [--target <t>]',
    'manifest status --store <id> [--stage <stage>]',
    'manifest record --store <id> --stage <stage> [--only <ids>] [--target <t>] [--failed --reason "<text>"]',
    'manifest approve --store <id> --gate <profile|plan|release> --by <name>',
  ],
};

const ctx = (args) => {
  const store = need(args, 'store');
  const manifest = loadManifest(store);
  const targets = listFlag(args, 'target');
  return { store, manifest, targets, only: listFlag(args, 'only') };
};

function plan(args) {
  const { store, manifest, targets, only } = ctx(args);
  const pipeline = loadPipeline();
  const mode = args.flags.mode === undefined ? 'incremental' : String(args.flags.mode);
  if (!pipeline.modes[mode]) throw new UsageError(`Unknown mode "${mode}". Modes: ${Object.keys(pipeline.modes).join(', ')}`);
  const { artifacts, approvals } = computeStates(store, manifest, { targets });
  const stages = [];
  for (const id of pipeline.modes[mode]) {
    const def = stageDef(id);
    const mine = artifacts.filter((a) => a.stage === id && matchesOnly(a, only));
    const status = stageStatus(id, mine, manifest);
    const todo = mine.filter((a) => !['current', 'skipped'].includes(a.state));
    if (mode === 'incremental' && status === 'complete') continue;
    stages.push({ id, skill: def.skill, status, gate: def.gate ?? null, artifacts: todo.map(({ path: p, state, reasons }) => ({ path: p, state, reasons })), current: mine.length - todo.length });
  }
  const upToDate = stages.every((s) => s.status === 'complete');
  const summary = [`Store ${store} · mode ${mode} · package revision ${manifest.package_revision}`,
    `Gates: ${Object.entries(approvals).map(([g, s]) => `${g} ${s}`).join(' · ')}`];
  if (upToDate) summary.push('Up to date: nothing is missing or stale for this mode.');
  stages.forEach((s, i) => {
    const counts = {};
    for (const a of s.artifacts) counts[a.state] = (counts[a.state] || 0) + 1;
    const tally = Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ');
    summary.push(`${i + 1}. ${s.id.padEnd(10)} ${s.status.padEnd(20)} skill: ${s.skill}${tally ? ` — ${tally}` : ''}`);
    for (const a of s.artifacts.slice(0, 12)) summary.push(`     ${a.state.padEnd(20)} ${a.path}${a.reasons[0] ? `  (${a.reasons[0]})` : ''}`);
    if (s.artifacts.length > 12) summary.push(`     … ${s.artifacts.length - 12} more (use --json)`);
    if (s.gate && s.status === 'complete' && approvals[s.gate] !== 'approved') summary.push(`     gate ${s.gate}: ${approvals[s.gate]} — present it to the operator, then run manifest approve`);
  });
  return { code: EXIT.OK, summary, data: { store, mode, package_revision: manifest.package_revision, up_to_date: upToDate, gates: approvals, stages } };
}

function status(args) {
  const { store, manifest, targets } = ctx(args);
  const { artifacts, approvals } = computeStates(store, manifest, { targets });
  const pipeline = loadPipeline();
  if (!args.flags.stage) {
    const stages = pipeline.stages.map((s) => ({ id: s.id, skill: s.skill, status: stageStatus(s.id, artifacts, manifest) }));
    return { code: EXIT.OK, data: { store, gates: approvals, stages },
      summary: [`Store ${store} · package revision ${manifest.package_revision}`, `Gates: ${Object.entries(approvals).map(([g, s]) => `${g} ${s}`).join(' · ')}`,
        ...stages.map((s) => `  ${s.id.padEnd(10)} ${s.status}`)] };
  }
  const def = stageDef(String(args.flags.stage));
  const mine = artifacts.filter((a) => a.stage === def.id);
  const stStatus = stageStatus(def.id, mine, manifest);
  const required = (def.requires_approval ?? []).map((g) => ({ gate: g, state: approvals[g] }));
  // External inputs: declared inputs produced by other stages.
  const root = storeDir(store);
  const inputs = new Map();
  for (const adef of pipeline.artifacts.filter((a) => a.stage === def.id)) {
    for (const input of adef.inputs) {
      const pattern = input.path.replace(/\{[a-z_]+\}/g, '*');
      const producers = artifacts.filter((a) => a.stage !== def.id && new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$').test(a.path));
      if (!producers.length) continue;
      const cur = inputs.get(pattern) ?? { path: pattern, optional: true, present: 0, total: 0, states: {} };
      cur.optional = cur.optional && !!input.optional;
      cur.total = producers.length;
      cur.present = producers.filter((p) => fs.existsSync(path.join(root, p.path))).length;
      cur.states = {};
      for (const p of producers) cur.states[p.state] = (cur.states[p.state] || 0) + 1;
      inputs.set(pattern, cur);
    }
  }
  const inputList = [...inputs.values()];
  const missingInputs = inputList.filter((i) => !i.optional && (i.present < i.total || (i.states.missing ?? 0) > 0));
  const ready = required.every((r) => r.state === 'approved') && missingInputs.length === 0;
  const failed = manifest.stages?.[def.id]?.status === 'failed' ? manifest.stages[def.id] : null;
  const summary = [`Stage ${def.id} (${def.skill}): ${stStatus}`, `Ready to run: ${ready ? 'yes' : 'no'}`];
  if (required.length) summary.push(`Approvals required: ${required.map((r) => `${r.gate} — ${r.state}`).join('; ')}`);
  summary.push('Inputs:');
  if (!inputList.length) summary.push('  (none from other stages)');
  for (const i of inputList) summary.push(`  ${i.path} — ${i.present}/${i.total} present${i.optional ? ' (optional)' : ''}; ${Object.entries(i.states).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  summary.push('Outputs:');
  for (const a of mine.slice(0, 30)) summary.push(`  ${a.state.padEnd(20)} ${a.path}${a.reasons[0] ? `  (${a.reasons[0]})` : ''}`);
  if (mine.length > 30) summary.push(`  … ${mine.length - 30} more (use --json)`);
  if (failed && stStatus === 'failed') summary.push(`Last failure: ${failed.reason ?? 'validation findings'}`, ...(failed.findings ?? []).slice(0, 10).map((f) => `  [${f.severity}] ${f.check} ${f.artifact} — ${f.message}`));
  if (!ready) summary.push(missingInputs.length ? `Blocked: missing input ${missingInputs.map((i) => i.path).join(', ')} — run the upstream stage first.` : 'Blocked: approval pending — present the gate to the operator.');
  return { code: EXIT.OK, summary, data: { store, stage: def.id, skill: def.skill, status: stStatus, ready, approvals: required, inputs: inputList, outputs: mine.map(({ path: p, state, reasons }) => ({ path: p, state, reasons })), failure: stStatus === 'failed' ? failed : null } };
}

async function record(args) {
  const { store, manifest, targets, only } = ctx(args);
  const def = stageDef(need(args, 'stage'));
  const now = new Date().toISOString();
  manifest.stages ??= {};
  if (args.flags.failed) {
    manifest.stages[def.id] = { status: 'failed', recorded_at: now, reason: typeof args.flags.reason === 'string' ? args.flags.reason : 'recorded as failed by the stage skill', findings: [] };
    saveManifest(store, manifest);
    return { code: EXIT.OK, summary: [`Stage ${def.id} recorded as failed.`], data: { stage: def.id, status: 'failed' } };
  }
  const approvals = approvalStates(store, manifest);
  const blockedBy = (def.requires_approval ?? []).filter((g) => approvals[g] !== 'approved');
  if (blockedBy.length) {
    return { code: EXIT.FINDINGS, summary: [`Refused: stage ${def.id} needs approval of gate ${blockedBy.map((g) => `${g} (${approvals[g]})`).join(', ')} before it can be recorded.`], data: { stage: def.id, refused: 'approval', gates: blockedBy } };
  }
  if (def.id === 'handoff' && targets?.length) manifest.handoff_targets = [...new Set([...(manifest.handoff_targets ?? []), ...targets])];

  // Validation must pass on the current files: run the stage validators now.
  const findings = [];
  const validators = [];
  for (const cmd of def.validators ?? []) {
    let res;
    try { res = await runCommand([...cmd, '--store', store]); } catch (err) {
      if (err instanceof UsageError) throw new EnvError(`Validator "${cmd.join(' ')}" for stage ${def.id} is not installed in this toolkit.`);
      throw err;
    }
    validators.push({ command: cmd.join(' '), code: res.code });
    if (res.code >= EXIT.ENV) return { code: res.code, summary: [`Validator "${cmd.join(' ')}" could not run; nothing recorded.`, ...res.summary], data: { stage: def.id, validators } };
    findings.push(...res.findings);
  }
  const critical = findings.filter((f) => f.severity === 'critical');
  const { artifacts } = computeStates(store, manifest, { targets });
  const root = storeDir(store);
  const mine = artifacts.filter((a) => a.stage === def.id && matchesOnly(a, only) && !a.awaitingPlan);
  const recorded = [];
  const refused = [];
  let changed = false;
  manifest.artifacts ??= {};
  for (const a of mine) {
    const abs = path.join(root, a.path);
    if (!fs.existsSync(abs) || (a.path.endsWith('/') && fs.readdirSync(abs).length === 0)) continue;
    const blocking = critical.filter((f) => !f.artifact || f.artifact === a.path || (a.path.endsWith('/') && f.artifact.startsWith(a.path)));
    if (blocking.length) { refused.push({ path: a.path, critical: blocking.length }); continue; }
    const snap = snapshotArtifact(store, manifest, a.path, { targets });
    if (manifest.artifacts[a.path]?.sha256 !== snap.sha256) changed = true;
    manifest.artifacts[a.path] = { ...snap, recorded_at: manifest.artifacts[a.path]?.sha256 === snap.sha256 ? (manifest.artifacts[a.path].recorded_at ?? now) : now, toolkit_version: TOOLKIT_VERSION, skill_version: skillVersion(def.skill) };
    recorded.push(a.path);
  }
  if (changed && CANONICAL_STAGES.includes(def.id)) manifest.package_revision = (manifest.package_revision ?? 0) + 1;
  const after = computeStates(store, manifest, { targets });
  const stageArtifacts = after.artifacts.filter((a) => a.stage === def.id);
  let st = stageStatus(def.id, stageArtifacts, { stages: {} });
  if (critical.length) st = 'failed';
  manifest.stages[def.id] = {
    status: st, recorded_at: now, validators,
    ...(critical.length ? { reason: `${critical.length} critical finding(s)`, findings: critical.slice(0, 50).map(({ check, severity, artifact, location, message }) => ({ check, severity, artifact, location, message })) } : {}),
  };
  saveManifest(store, manifest);
  const missing = stageArtifacts.filter((a) => a.state === 'missing' || a.state === 'blocked_on_approval').map((a) => a.path);
  const summary = [`Stage ${def.id}: ${st} — recorded ${recorded.length} artifact(s)${refused.length ? `, refused ${refused.length}` : ''}${missing.length ? `, ${missing.length} still missing` : ''}. Package revision ${manifest.package_revision}.`];
  for (const r of refused.slice(0, 15)) summary.push(`  refused ${r.path} — ${r.critical} critical finding(s)`);
  for (const f of critical.slice(0, 15)) summary.push(`  [critical] ${f.check} ${f.artifact}${f.location ? ` (${f.location})` : ''} — ${f.message}`);
  for (const m of missing.slice(0, 10)) summary.push(`  missing ${m}`);
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  if (warnings) summary.push(`  ${warnings} warning(s) do not block recording; they appear in the audit.`);
  return { code: critical.length ? EXIT.FINDINGS : EXIT.OK, summary, findings, data: { stage: def.id, status: st, recorded, refused, missing, validators, package_revision: manifest.package_revision } };
}

function approve(args) {
  const { store, manifest } = ctx(args);
  const gate = need(args, 'gate');
  const by = need(args, 'by');
  const refusal = gateRefusal(store, manifest, gate);
  if (refusal) return refusal;
  const gdef = loadPipeline().approvals[gate];
  manifest.approvals ??= {};
  manifest.approvals[gate] = { status: 'approved', by, at: new Date().toISOString(), covers_sha256: approvalCoversHash(store, gate), covers: gdef.covers };
  saveManifest(store, manifest);
  return { code: EXIT.OK, summary: [`Gate ${gate} approved by ${by}. Covers: ${gdef.covers.join(', ')}.`], data: { gate, approval: manifest.approvals[gate] } };
}

/** Why a gate cannot be approved now (a command result), or null. Shared by `manifest approve` and `build sign`. */
export function gateRefusal(store, manifest, gate) {
  const gdef = loadPipeline().approvals[gate];
  if (!gdef) throw new UsageError(`Unknown gate "${gate}". Gates: ${Object.keys(loadPipeline().approvals).join(', ')}`);
  const { artifacts } = computeStates(store, manifest);
  const st = stageStatus(gdef.after_stage, artifacts, manifest);
  if (st !== 'complete') return { code: EXIT.FINDINGS, summary: [`Refused: gate ${gate} can be approved only after stage ${gdef.after_stage} is complete (currently ${st}).`], data: { gate, refused: 'stage_incomplete', stage_status: st } };
  if (gdef.requires_no_critical) {
    const report = readJson(path.join(storeDir(store), 'reports/validation-report.json'));
    if ((report.summary?.critical ?? 1) > 0) return { code: EXIT.FINDINGS, summary: [`Refused: the validation report has ${report.summary?.critical} open critical finding(s). Fix them through the owning skill and re-run the audit.`], data: { gate, refused: 'critical_findings' } };
    const logFile = path.join(storeDir(store), 'reports/review-log.json');
    if (fs.existsSync(logFile)) {
      const open = (readJson(logFile).items ?? []).filter((i) => ['Changes requested', 'Rejected'].includes(i.review_status));
      if (open.length) return { code: EXIT.FINDINGS, summary: [`Refused: the review log has ${open.length} item(s) marked "Changes requested" or "Rejected": ${open.slice(0, 8).map((i) => i.id).join(', ')}`], data: { gate, refused: 'review_open', items: open.map((i) => i.id) } };
    }
  }
  return null;
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'plan') return plan(args);
  if (sub === 'status') return status(args);
  if (sub === 'record') return record(args);
  if (sub === 'approve') return approve(args);
  throw new UsageError(`Unknown manifest subcommand "${sub ?? ''}".`);
}
export { resolveTargets };

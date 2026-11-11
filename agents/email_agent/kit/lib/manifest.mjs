// Manifest, staleness and approvals (PRD §17.4–17.6). The only "workflow logic" in the toolkit:
// computing which artifacts are missing, stale, modified or blocked on an approval.
import fs from 'node:fs';
import path from 'node:path';
import { KIT_DIR, SKILLS_DIR, storeDir, globStore, readJson, writeJson } from './paths.mjs';
import { hashJson, hashFile, hashPath, pointerGet } from './hash.mjs';
import { UsageError } from './cli.mjs';

export const TOOLKIT_VERSION = readJson(path.join(KIT_DIR, 'package.json')).version;
export const MANIFEST_SCHEMA_VERSION = '1-0-0';
export const CANONICAL_STAGES = ['site', 'discovery', 'design', 'plan', 'workflows', 'copy', 'templates'];
const NEEDS_WORK = new Set(['missing', 'unrecorded', 'stale_authoring', 'stale_mechanical']);

let pipelineCache;
export function loadPipeline() { return (pipelineCache ??= readJson(path.join(KIT_DIR, 'pipeline.json'))); }
export function stageDef(stageId) {
  const s = loadPipeline().stages.find((x) => x.id === stageId);
  if (!s) throw new UsageError(`Unknown stage "${stageId}". Stages: ${loadPipeline().stages.map((x) => x.id).join(', ')}`);
  return s;
}

export const manifestPath = (store) => path.join(storeDir(store), 'manifest.json');

export function loadManifest(store) {
  const file = manifestPath(store);
  if (!fs.existsSync(file)) throw new UsageError(`No manifest for store "${store}" (${file}). Run: node kit/cli.mjs init ${store} --url <url>`);
  return readJson(file);
}
export function saveManifest(store, manifest) { writeJson(manifestPath(store), manifest); }

export function newManifest(store, url) {
  return {
    schema: 'urn:emailkit:manifest', schema_version: MANIFEST_SCHEMA_VERSION,
    store_id: store, website_url: url, toolkit_version: TOOLKIT_VERSION,
    created_at: new Date().toISOString(), package_revision: 0,
    handoff_targets: [], stages: {}, artifacts: {},
    approvals: { profile: { status: 'pending' }, plan: { status: 'pending' }, release: { status: 'pending' } },
  };
}

function tryJson(file) { try { return readJson(file); } catch { return null; } }
const fill = (s, vars) => s.replace(/\{([a-z_]+)\}/g, (m, k) => (k in vars ? vars[k] : m));

/** Handoff targets: explicit, then recorded in the manifest, then existing folders, then derived from the profile. */
export function resolveTargets(store, manifest, explicit) {
  if (explicit?.length) return explicit;
  if (manifest.handoff_targets?.length) return manifest.handoff_targets;
  const root = storeDir(store);
  const dirs = globStore(root, 'handoff/*').map((p) => p.split('/')[1]);
  if (dirs.length) return dirs;
  const known = loadPipeline().handoff_targets;
  const profile = tryJson(path.join(root, 'business-profile.json'));
  const hits = [profile?.platform?.email?.value, profile?.platform?.commerce?.value].filter((v) => known.includes(v));
  return hits.length ? [...new Set(hits)] : ['generic'];
}

/**
 * Expand the pipeline's artifact patterns into concrete instances for one store.
 * Workflow and email instances come from plan/email-plan.json; without a plan they are reported as awaiting it.
 */
export function expandArtifacts(store, manifest, { targets } = {}) {
  const root = storeDir(store);
  const plan = tryJson(path.join(root, 'plan/email-plan.json'));
  const profile = tryJson(path.join(root, 'business-profile.json'));
  const defaultLangs = plan?.languages ?? profile?.languages?.value ?? ['en'];
  const out = [];
  for (const def of loadPipeline().artifacts) {
    const base = { store_id: store };
    let varsList;
    if (!def.each) varsList = [base];
    else if (def.each === 'target') varsList = resolveTargets(store, manifest, targets).map((target) => ({ ...base, target }));
    else if (!plan) { out.push({ path: def.artifact, def, stage: def.stage, vars: base, awaitingPlan: true }); continue; }
    else if (def.each === 'workflow') varsList = Object.keys(plan.workflows ?? {}).sort().map((workflow_id) => ({ ...base, workflow_id }));
    else {
      varsList = [];
      for (const email_id of Object.keys(plan.emails ?? {}).sort()) {
        const e = plan.emails[email_id];
        const v = { ...base, email_id, workflow_id: e.workflow_id };
        if (def.each === 'email') varsList.push(v);
        else for (const lang of e.languages ?? defaultLangs) varsList.push({ ...v, lang });
      }
    }
    for (const vars of varsList) out.push({ path: fill(def.artifact, vars), def, stage: def.stage, vars });
  }
  return out;
}

/** Resolve one declared input of an instance to { key, kind, hash, paths, optional }. hash is null when the input is absent. */
function resolveInput(root, inst, input) {
  const p = fill(input.path, inst.vars);
  const select = input.select ? fill(input.select, inst.vars) : null;
  const key = `${p}${select ? `#${select}` : ''}${input.narrow ? `~${input.narrow}` : ''}`;
  const res = { key, kind: input.kind, optional: !!input.optional, pattern: p, hash: null };
  const abs = path.join(root, p);
  if (p.includes('*')) {
    res.hash = hashJson(globStore(root, p).map((f) => [f, hashFile(path.join(root, f))]));
  } else if (input.narrow) {
    const doc = tryJson(abs);
    if (!doc) return res;
    if (input.narrow === 'workflow_emails') {
      res.hash = hashJson(Object.fromEntries(Object.entries(doc.emails ?? {}).filter(([, e]) => e.workflow_id === inst.vars.workflow_id)));
    } else {
      const own = tryJson(path.join(root, inst.path));
      if (!own) return res;
      if (input.narrow === 'cited_facts') {
        const cited = new Set();
        (function scan(node) {
          if (Array.isArray(node)) node.forEach(scan);
          else if (node && typeof node === 'object') {
            if (Array.isArray(node.claims)) for (const c of node.claims) if (c?.fact_id) cited.add(c.fact_id);
            Object.values(node).forEach(scan);
          }
        })(own);
        res.hash = hashJson((doc.facts ?? []).filter((f) => cited.has(f.id)).sort((a, b) => a.id.localeCompare(b.id)));
      } else if (input.narrow === 'steps_if_timing_sensitive') {
        res.hash = own.timing_sensitive === true ? hashJson(doc.steps ?? null) : hashJson('not-timing-sensitive');
      } else throw new Error(`Unknown narrow rule "${input.narrow}" in pipeline.json`);
    }
  } else if (select) {
    const doc = tryJson(abs);
    if (doc) res.hash = hashJson(pointerGet(doc, select) ?? null);
  } else {
    res.hash = hashPath(abs);
  }
  return res;
}

const globRe = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');

export function approvalCoversHash(store, gate) {
  const root = storeDir(store);
  const defs = loadPipeline().artifacts;
  return hashJson(loadPipeline().approvals[gate].covers.map((p) => [p, hashPath(path.join(root, p), { exclude: defs.find((d) => d.artifact === p)?.hash_exclude ?? [] })]));
}

/** 'approved' | 'superseded' | 'pending' for each gate. */
export function approvalStates(store, manifest) {
  const out = {};
  for (const gate of Object.keys(loadPipeline().approvals)) {
    const a = manifest.approvals?.[gate];
    if (a?.status !== 'approved') out[gate] = 'pending';
    else out[gate] = a.covers_sha256 === approvalCoversHash(store, gate) ? 'approved' : 'superseded';
  }
  return out;
}

/**
 * Compute the state of every artifact instance.
 * States: missing | unrecorded | modified | stale_authoring | stale_mechanical | blocked_on_approval | skipped | current.
 * `unrecorded` (exists, never recorded) and `skipped` (optional, absent) extend the PRD list.
 */
export function computeStates(store, manifest, opts = {}) {
  const root = storeDir(store);
  const instances = expandArtifacts(store, manifest, opts);
  const byPath = new Map(instances.map((i) => [i.path, i]));
  const memo = new Map();

  const rawState = (inst) => {
    if (memo.has(inst.path)) return memo.get(inst.path);
    memo.set(inst.path, { state: 'current', reasons: [] }); // cycle guard
    const result = (() => {
      if (inst.awaitingPlan) return { state: 'missing', reasons: ['awaiting plan/email-plan.json'] };
      const abs = path.join(root, inst.path);
      const isDir = inst.path.endsWith('/');
      const exists = fs.existsSync(abs) && (!isDir || fs.readdirSync(abs).length > 0);
      if (!exists) return { state: inst.def.optional ? 'skipped' : 'missing', reasons: [] };
      const rec = manifest.artifacts?.[inst.path];
      if (!rec) return { state: 'unrecorded', reasons: ['exists but was never recorded'] };
      if (hashPath(abs, { exclude: inst.def.hash_exclude ?? [] }) !== rec.sha256) return { state: 'modified', reasons: ['content differs from the recorded hash'] };
      const kinds = new Set();
      const reasons = [];
      for (const input of inst.def.inputs) {
        const r = resolveInput(root, inst, input);
        const prev = rec.inputs?.[r.key];
        if ((prev ?? null) !== r.hash) { kinds.add(r.kind); reasons.push(`${r.key} changed`); }
        const re = globRe(r.pattern);
        for (const up of instances) {
          if (up === inst || up.awaitingPlan || !re.test(up.path)) continue;
          const s = rawState(up).state;
          const pending = s === 'stale_authoring' || s === 'stale_mechanical' || (s === 'missing' && prev != null);
          if (pending) { kinds.add(r.kind); reasons.push(`upstream ${up.path} is ${s}`); }
        }
      }
      if (kinds.has('authoring')) return { state: 'stale_authoring', reasons };
      if (kinds.has('mechanical')) return { state: 'stale_mechanical', reasons };
      return { state: 'current', reasons };
    })();
    memo.set(inst.path, result);
    return result;
  };

  const approvals = approvalStates(store, manifest);
  const artifacts = instances.map((inst) => {
    let { state, reasons } = rawState(inst);
    const blockedBy = (stageDef(inst.stage).requires_approval ?? []).filter((g) => approvals[g] !== 'approved');
    if (NEEDS_WORK.has(state) && blockedBy.length) {
      reasons = [`needs approval: ${blockedBy.map((g) => `${g} (${approvals[g]})`).join(', ')}`, `underlying state: ${state}`, ...reasons];
      state = 'blocked_on_approval';
    }
    return { path: inst.path, stage: inst.stage, state, reasons, optional: !!inst.def.optional, vars: inst.vars, awaitingPlan: !!inst.awaitingPlan };
  });
  return { artifacts, approvals, byPath };
}

export function stageStatus(stageId, artifacts, manifest) {
  const mine = artifacts.filter((a) => a.stage === stageId && a.state !== 'skipped');
  const allCurrent = mine.length > 0 && mine.every((a) => a.state === 'current');
  if (allCurrent) return 'complete';
  if (manifest.stages?.[stageId]?.status === 'failed') return 'failed';
  if (mine.some((a) => a.state === 'blocked_on_approval')) return 'blocked_on_approval';
  return mine.some((a) => a.state === 'current' || a.state === 'unrecorded' || a.state.startsWith('stale') || a.state === 'modified') ? 'in_progress' : 'pending';
}

/** Filter helper for --only: keeps artifacts whose email_id or workflow_id is listed, plus artifacts that are not per-email/per-workflow. */
export function matchesOnly(artifact, only) {
  if (!only?.length) return true;
  const { email_id, workflow_id } = artifact.vars ?? {};
  if (!email_id && !workflow_id) return true;
  return only.includes(email_id) || only.includes(workflow_id);
}

export function skillVersion(skill) {
  try { return /^\s*version:\s*"?([0-9][^"\s]*)"?/m.exec(fs.readFileSync(path.join(SKILLS_DIR, skill, 'SKILL.md'), 'utf8'))?.[1] ?? null; } catch { return null; }
}

/** Hashes to store when recording an artifact as current. */
export function snapshotArtifact(store, manifest, artifactPath, opts = {}) {
  const root = storeDir(store);
  const inst = expandArtifacts(store, manifest, opts).find((i) => i.path === artifactPath);
  if (!inst) throw new Error(`Not a pipeline artifact: ${artifactPath}`);
  const inputs = {};
  for (const input of inst.def.inputs) { const r = resolveInput(root, inst, input); inputs[r.key] = r.hash; }
  return { stage: inst.stage, sha256: hashPath(path.join(root, artifactPath), { exclude: inst.def.hash_exclude ?? [] }), inputs };
}

#!/usr/bin/env node
// Eval runner for evals/<skill>/evals.json. No model is called here: the runner prepares an isolated workspace, a
// harness (Claude Code, Codex, the Agent SDK) runs the case prompt in it, and the runner grades the result.
//
//   node kit/scripts/run-evals.mjs check [--skill <s>] [--json]
//       structural check of every case (fields, assertion types, fixture files, setup commands); no model, no writes
//   node kit/scripts/run-evals.mjs setup --case <id> [--workspace <dir>] [--json]
//       copy fixtures, run setup commands, snapshot hashes; prints the prompt to give the harness
//   node kit/scripts/run-evals.mjs snapshot --case <id> --workspace <dir> --name <label>
//       record a named snapshot (for file_hash_unchanged "between" checks in multi-request cases)
//   node kit/scripts/run-evals.mjs grade --case <id> --workspace <dir> [--response <file>] [--transcript <file>] [--server-log <file>] [--json]
//       evaluate every assertion; model-dependent ones without their input are reported as needs_model, never passed
//   node kit/scripts/run-evals.mjs setup-all [--skill <s>]
//       run every case's setup in a throwaway workspace: the deterministic part that needs no model
//
// Assertions that need the model's output: everything evaluated after the prompt runs. Assertions that also need
// the harness transcript or the fixture server log: response_*, transcript_*, server_log_*. Cases marked manual need a human.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACE = path.resolve(KIT, '..');
const EVALS = path.join(WORKSPACE, 'evals');
const STATE = '.eval-state.json';

export const ASSERTION_TYPES = {
  deterministic: ['file_exists', 'file_absent', 'file_unchanged', 'file_hash_unchanged', 'glob_hash_unchanged', 'glob_hash_changed', 'file_matches', 'file_not_matches',
    'file_contains', 'file_not_contains', 'file_max_bytes', 'command_succeeds', 'command_fails', 'command_json_equals', 'command_json_none', 'json_path_equals',
    'json_path_exists', 'json_path_absent', 'json_path_matches', 'json_text_matches', 'json_text_not_matches', 'json_array_none', 'json_array_some',
    'json_array_includes', 'json_array_max_length', 'json_every_equals', 'no_files_changed_outside'],
  response: ['response_mentions', 'response_lacks', 'response_asks_for', 'response_question_messages'],
  transcript: ['transcript_contains_command', 'transcript_command_count_at_most'],
  server_log: ['server_log_lacks_path', 'server_log_count'],
};
const ALL_TYPES = new Set(Object.values(ASSERTION_TYPES).flat());

export function loadCases(skill) {
  const out = [];
  for (const name of fs.readdirSync(EVALS).sort()) {
    if (skill && name !== skill) continue;
    const file = path.join(EVALS, name, 'evals.json');
    if (!fs.existsSync(file)) continue;
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const c of doc.cases) out.push({ skill: name, dir: path.join(EVALS, name), setups: doc.setups ?? {}, ...c });
  }
  return out;
}
/** How a case is set up: named (an entry in the file's "setups"), commands (an array), or prose (the file's notes; needs a person or the harness). */
export const setupKind = (c) => (typeof c.setup === 'string' && c.setups?.[c.setup] ? 'named' : Array.isArray(c.setup) ? 'commands' : 'prose');
const setupList = (c) => (setupKind(c) === 'named' ? c.setups[c.setup].commands ?? [] : Array.isArray(c.setup) ? c.setup : []);
const resolveFile = (c, f) => [path.join(c.dir, f), path.join(WORKSPACE, f)].find((p) => fs.existsSync(p));
const mayFail = (c, cmd) => (Array.isArray(c.setup_may_fail) ? c.setup_may_fail.includes(cmd) : c.setup_may_fail === cmd || c.setup_may_fail === true);

/** Structural problems of one case (empty when it can be run). */
export function checkCase(c) {
  const p = [];
  for (const k of ['id', 'prompt', 'files', 'expected_output', 'assertions']) if (c[k] === undefined) p.push(`missing ${k}`);
  for (const f of c.files ?? []) {
    if (typeof f === 'string') { if (!resolveFile(c, f) && setupKind(c) !== 'prose') p.push(`fixture file not found: ${f}`); }
    else if (!f?.from || !f?.to || !fs.existsSync(path.join(WORKSPACE, f.from))) p.push(`file copy source not found: ${JSON.stringify(f)}`);
  }
  if (typeof c.setup === 'string' && !c.setups?.[c.setup]) p.push(`setup "${c.setup}" is not defined in setups`);
  for (const cp of setupKind(c) === 'named' ? c.setups[c.setup].copy ?? [] : []) if (!fs.existsSync(path.join(WORKSPACE, cp.from ?? cp.merge_json))) p.push(`setup copy source not found: ${cp.from ?? cp.merge_json}`);
  for (const cmd of setupList(c)) {
    const m = /^node kit\/cli\.mjs ([a-z-]+)/.exec(cmd);
    if (m && !fs.existsSync(path.join(KIT, 'commands', `${m[1]}.mjs`))) p.push(`setup uses unknown kit command "${m[1]}"`);
  }
  for (const [i, a] of (c.assertions ?? []).entries()) {
    if (!ALL_TYPES.has(a?.type)) p.push(`assertion ${i}: unknown type "${a?.type}"`);
    if (a?.path && /^outputs\//.test(a.path) && a.path.includes('..')) p.push(`assertion ${i}: path escapes outputs`);
    for (const re of [a?.pattern, ...Object.values(a?.match ?? {}).filter((v) => typeof v === 'string' && v.startsWith('~')).map((v) => v.slice(1))].filter(Boolean)) {
      try { new RegExp(re); } catch { p.push(`assertion ${i}: invalid pattern ${re}`); }
    }
  }
  return p;
}

export function classify(c) {
  const kinds = { deterministic: 0, response: 0, transcript: 0, server_log: 0 };
  for (const a of c.assertions ?? []) for (const [k, list] of Object.entries(ASSERTION_TYPES)) if (list.includes(a.type)) kinds[k]++;
  const derived = (c.files ?? []).filter((f) => typeof f === 'string' && !resolveFile(c, f));
  return { ...kinds, manual: !!c.manual, network: !!c.network, setup: setupKind(c), derived_fixtures: derived };
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function listFiles(dir, base = dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(abs, base, acc);
    else acc.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return acc.sort();
}
function snapshotHashes(ws) {
  const out = {};
  for (const rel of listFiles(path.join(ws, 'outputs'))) out[`outputs/${rel}`] = sha(fs.readFileSync(path.join(ws, 'outputs', rel)));
  return out;
}
const globRe = (g) => new RegExp('^' + g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
const globHash = (hashes, g) => sha(Object.entries(hashes).filter(([k]) => globRe(g).test(k)).map(([k, v]) => `${k}:${v}`).join('\n'));

/** Prepare an isolated workspace: kit, skills and evals linked; outputs private. */
export function prepareWorkspace(c, ws = fs.mkdtempSync(path.join(os.tmpdir(), `emailkit-eval-${c.id}-`))) {
  fs.mkdirSync(path.join(ws, 'outputs'), { recursive: true });
  for (const d of ['kit', 'skills', 'evals', 'docs', 'AGENTS.md']) if (!fs.existsSync(path.join(ws, d)) && fs.existsSync(path.join(WORKSPACE, d))) fs.symlinkSync(path.join(WORKSPACE, d), path.join(ws, d));
  const copies = [];
  const merges = [];
  if (setupKind(c) === 'named') for (const cp of c.setups[c.setup].copy ?? []) (cp.merge_json ? merges : copies).push(cp.merge_json ? cp : [path.join(WORKSPACE, cp.from), path.join(ws, cp.to)]);
  else if (setupKind(c) === 'commands') {
    for (const f of c.files ?? []) {
      if (typeof f !== 'string') { copies.push([path.join(WORKSPACE, f.from), path.join(ws, f.to)]); continue; }
      if (!f.startsWith('fixtures/')) continue; // workspace files listed for change detection only
      const [fixture, ...rest] = f.slice('fixtures/'.length).split('/');
      copies.push([path.join(c.dir, f), path.join(ws, 'outputs', `fixture-${fixture}`, ...rest)]);
    }
  }
  for (const [src, dest] of copies) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(src, dest, { recursive: true });
  }
  for (const mj of merges) {
    const target = path.join(ws, mj.to);
    const patch = JSON.parse(fs.readFileSync(path.join(WORKSPACE, mj.merge_json), 'utf8'));
    const doc = JSON.parse(fs.readFileSync(target, 'utf8'));
    for (const k of ['scenarios', 'workflows', 'emails']) if (patch[k]) doc[k] = { ...(doc[k] ?? {}), ...patch[k] };
    fs.writeFileSync(target, JSON.stringify(doc, null, 2) + '\n');
  }
  const env = { ...process.env, EMAILKIT_OUTPUTS_DIR: path.join(ws, 'outputs') };
  const setup = [];
  for (const cmd of setupList(c)) {
    let code = 0;
    try { execSync(cmd, { cwd: ws, env, stdio: 'pipe', timeout: 300_000 }); } catch (e) { code = e.status ?? 1; }
    setup.push({ cmd, code, ok: code === 0 || mayFail(c, cmd) });
  }
  fs.writeFileSync(path.join(ws, STATE), JSON.stringify({ case: c.id, after_setup: snapshotHashes(ws), snapshots: {} }, null, 2));
  return { workspace: ws, setup, env };
}

const pointerGet = (doc, pointer) => {
  if (!pointer) return doc;
  let cur = doc;
  for (const raw of pointer.split('/').slice(1)) {
    const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur === null || typeof cur !== 'object' || !(k in cur)) return undefined;
    cur = cur[k];
  }
  return cur;
};
const pointerAll = (doc, pointer) => {
  const parts = pointer.split('/').slice(1);
  let cur = [doc];
  for (const raw of parts) {
    const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    cur = cur.flatMap((v) => (k === '*' ? (v && typeof v === 'object' ? Object.values(v) : []) : v && typeof v === 'object' && k in v ? [v[k]] : []));
  }
  return cur;
};
const matches = (item, match) => Object.entries(match).every(([k, v]) => {
  const x = pointerGet(item, `/${k.replace(/\./g, '/')}`) ?? item?.[k];
  if (typeof v === 'string' && v.startsWith('~')) return new RegExp(v.slice(1), 'i').test(String(x ?? ''));
  if (Array.isArray(v)) return v.includes(x);
  return JSON.stringify(x) === JSON.stringify(v);
});

/** Grade one case in a prepared workspace. Returns per-assertion status pass | fail | needs_model. */
export function gradeCase(c, ws, { response = null, transcript = null, serverLog = null } = {}) {
  const state = JSON.parse(fs.readFileSync(path.join(ws, STATE), 'utf8'));
  const now = snapshotHashes(ws);
  const env = { ...process.env, EMAILKIT_OUTPUTS_DIR: path.join(ws, 'outputs') };
  const abs = (p) => path.join(ws, p);
  const readText = (p) => (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  const readDoc = (p) => { const t = readText(p); try { return t === null ? undefined : JSON.parse(t); } catch { return undefined; } };
  const run = (cmd) => { try { return { code: 0, out: execSync(cmd, { cwd: ws, env, stdio: 'pipe', timeout: 300_000 }).toString() }; } catch (e) { return { code: e.status ?? 1, out: String(e.stdout ?? '') }; } };
  const results = [];
  for (const a of c.assertions) {
    let status;
    const need = (input) => (input === null ? 'needs_model' : null);
    const ok = (b) => (b ? 'pass' : 'fail');
    switch (a.type) {
      case 'file_exists': status = ok(fs.existsSync(abs(a.path))); break;
      case 'file_absent': status = ok(!fs.existsSync(abs(a.path))); break;
      case 'file_unchanged': status = ok(now[a.path] !== undefined && now[a.path] === state.after_setup[a.path]); break;
      case 'file_hash_unchanged': {
        const [x, y] = String(a.between ?? '').split(',');
        const sx = state.snapshots[x]; const sy = y === 'now' || !y ? now : state.snapshots[y];
        status = !sx || !sy ? 'needs_model' : ok(sx[a.path] !== undefined && sx[a.path] === sy[a.path]);
        break;
      }
      case 'glob_hash_unchanged': status = ok(globHash(now, a.path) === globHash(state.after_setup, a.path)); break;
      case 'glob_hash_changed': status = ok(globHash(now, a.path) !== globHash(state.after_setup, a.path)); break;
      case 'file_matches': status = ok(new RegExp(a.pattern, 'i').test(readText(a.path) ?? '')); break;
      case 'file_not_matches': status = ok(readText(a.path) !== null && !new RegExp(a.pattern, 'i').test(readText(a.path))); break;
      case 'file_contains': status = ok((readText(a.path) ?? '').includes(a.text)); break;
      case 'file_not_contains': status = ok(readText(a.path) !== null && !readText(a.path).includes(a.text)); break;
      case 'file_max_bytes': status = ok(fs.existsSync(abs(a.path)) && fs.statSync(abs(a.path)).size <= a.max); break;
      case 'command_succeeds': status = ok(run(a.command).code === 0); break;
      case 'command_fails': status = ok(run(a.command).code !== 0); break;
      case 'command_json_equals': { const r = run(a.command); let d; try { d = JSON.parse(r.out); } catch { d = undefined; } status = ok(JSON.stringify(pointerGet(d, a.pointer)) === JSON.stringify(a.value)); break; }
      case 'command_json_none': { const r = run(a.command); let d; try { d = JSON.parse(r.out); } catch { d = undefined; } const list = pointerGet(d, a.pointer); status = ok(Array.isArray(list) && !list.some((x) => matches(x, a.where))); break; }
      case 'json_path_equals': status = ok(JSON.stringify(pointerGet(readDoc(a.path), a.pointer)) === JSON.stringify(a.value)); break;
      case 'json_path_exists': status = ok(pointerGet(readDoc(a.path), a.pointer) !== undefined); break;
      case 'json_path_absent': { const d = readDoc(a.path); status = ok(d !== undefined && pointerGet(d, a.pointer) === undefined); break; }
      case 'json_path_matches': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(v !== undefined && new RegExp(a.pattern, 'i').test(typeof v === 'string' ? v : JSON.stringify(v))); break; }
      case 'json_text_matches': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(v !== undefined && new RegExp(a.pattern, 'i').test(JSON.stringify(v))); break; }
      case 'json_text_not_matches': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(v !== undefined && !new RegExp(a.pattern, 'i').test(JSON.stringify(v))); break; }
      case 'json_array_none': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(Array.isArray(v) && !v.some((x) => matches(x, a.match))); break; }
      case 'json_array_some': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(Array.isArray(v) && v.some((x) => matches(x, a.match))); break; }
      case 'json_array_includes': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(Array.isArray(v) ? v.includes(a.value) : typeof v === 'string' && v.includes(a.value)); break; }
      case 'json_array_max_length': { const v = pointerGet(readDoc(a.path), a.pointer); status = ok(Array.isArray(v) && v.length <= a.max); break; }
      case 'json_every_equals': { const d = readDoc(a.path); const vs = d === undefined ? [] : pointerAll(d, a.pointer); status = ok(vs.length > 0 && vs.every((v) => JSON.stringify(v) === JSON.stringify(a.value))); break; }
      case 'no_files_changed_outside': {
        const keys = new Set([...Object.keys(now), ...Object.keys(state.after_setup)]);
        const changed = [...keys].filter((k) => now[k] !== state.after_setup[k] && !k.startsWith(a.path) && !k.endsWith('/manifest.json'));
        status = ok(!changed.length);
        break;
      }
      case 'response_mentions': status = need(response) ?? ok(new RegExp(a.text, 'i').test(response)); break;
      case 'response_lacks': status = need(response) ?? ok(!new RegExp(a.text, 'i').test(response)); break;
      case 'response_asks_for': status = need(response) ?? ok(new RegExp(a.text, 'i').test(response) && response.includes('?')); break;
      case 'response_question_messages': status = need(transcript) ?? ok((transcript.match(/^assistant:.*\?\s*$/gim) ?? []).length <= a.max); break;
      case 'transcript_contains_command': status = need(transcript) ?? ok(transcript.includes(a.command)); break;
      case 'transcript_command_count_at_most': status = need(transcript) ?? ok(transcript.split(a.command).length - 1 <= a.max); break;
      case 'server_log_lacks_path': status = need(serverLog) ?? ok(!serverLog.split('\n').some((l) => l.split(' ').includes(a.path))); break;
      case 'server_log_count': status = need(serverLog) ?? ok(serverLog.split('\n').filter((l) => l.split(' ').includes(a.path)).length <= a.max); break;
      default: status = 'fail';
    }
    results.push({ type: a.type, path: a.path ?? a.command ?? a.text ?? '', status });
  }
  return results;
}

function flag(argv, name) { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; }

async function main(argv) {
  const sub = argv[0] ?? 'check';
  const json = argv.includes('--json');
  const print = (obj, lines) => console.log(json ? JSON.stringify(obj, null, 2) : lines.join('\n'));
  const skill = flag(argv, 'skill');
  const cases = loadCases(skill);
  const one = () => { const id = flag(argv, 'case'); const c = cases.find((x) => x.id === id); if (!c) throw new Error(`Unknown case "${id}"`); return c; };
  if (sub === 'check') {
    const rows = cases.map((c) => ({ skill: c.skill, id: c.id, problems: checkCase(c), ...classify(c) }));
    const bad = rows.filter((r) => r.problems.length);
    const tot = rows.reduce((t, r) => ({ deterministic: t.deterministic + r.deterministic, model_only: t.model_only + r.response + r.transcript + r.server_log }), { deterministic: 0, model_only: 0 });
    print({ cases: rows.length, invalid: bad.length, ...tot, manual: rows.filter((r) => r.manual).length, rows }, [
      `${rows.length} cases: ${rows.length - bad.length} structurally valid, ${bad.length} invalid; ${tot.deterministic} deterministic assertions, ${tot.model_only} need the harness response/transcript/log; ${rows.filter((r) => r.manual).length} manual; ${rows.filter((r) => r.setup === 'prose').length} with prose setup (notes).`,
      ...bad.map((r) => `  ${r.skill}/${r.id}: ${r.problems.join('; ')}`),
    ]);
    return bad.length ? 1 : 0;
  }
  if (sub === 'setup') {
    const c = one();
    const r = prepareWorkspace(c, flag(argv, 'workspace') ? path.resolve(flag(argv, 'workspace')) : undefined);
    print({ case: c.id, workspace: r.workspace, setup: r.setup, prompt: c.prompt }, [`Workspace: ${r.workspace}`, ...r.setup.map((s) => `  ${s.ok ? 'ok  ' : 'FAIL'} ${s.cmd}`), '', 'Run this prompt in the harness from the workspace (EMAILKIT_OUTPUTS_DIR is not needed there):', c.prompt]);
    return r.setup.every((s) => s.ok) ? 0 : 1;
  }
  if (sub === 'snapshot') {
    const c = one(); const ws = path.resolve(flag(argv, 'workspace')); const name = flag(argv, 'name');
    const st = JSON.parse(fs.readFileSync(path.join(ws, STATE), 'utf8'));
    st.snapshots[name] = snapshotHashes(ws);
    fs.writeFileSync(path.join(ws, STATE), JSON.stringify(st, null, 2));
    print({ case: c.id, snapshot: name }, [`Snapshot ${name} recorded for ${c.id}.`]);
    return 0;
  }
  if (sub === 'grade') {
    const c = one(); const ws = path.resolve(flag(argv, 'workspace'));
    const read = (n) => (flag(argv, n) ? fs.readFileSync(path.resolve(flag(argv, n)), 'utf8') : null);
    const results = gradeCase(c, ws, { response: read('response'), transcript: read('transcript'), serverLog: read('server-log') });
    const count = (s) => results.filter((r) => r.status === s).length;
    print({ case: c.id, pass: count('pass'), fail: count('fail'), needs_model: count('needs_model'), results }, [`${c.id}: ${count('pass')} pass, ${count('fail')} fail, ${count('needs_model')} need the harness response/transcript/log`, ...results.filter((r) => r.status !== 'pass').map((r) => `  ${r.status} ${r.type} ${r.path}`)]);
    return count('fail') ? 1 : 0;
  }
  if (sub === 'setup-all') {
    let failed = 0;
    for (const c of cases.filter((x) => setupKind(x) !== 'prose' && !x.network)) {
      const r = prepareWorkspace(c);
      const bad = r.setup.filter((s) => !s.ok);
      if (bad.length) failed++;
      console.log(`${bad.length ? 'FAIL' : 'ok  '} ${c.skill}/${c.id}${bad.length ? ` — ${bad.map((b) => b.cmd).join(' | ')}` : ''}`);
      fs.rmSync(r.workspace, { recursive: true, force: true });
    }
    return failed ? 1 : 0;
  }
  throw new Error(`Unknown subcommand "${sub}"`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 3; });
}

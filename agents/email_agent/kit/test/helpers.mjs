// Test helpers shared by every track. Each call to makeStore() gives an isolated outputs directory, so tests never
// touch the workspace's outputs/ and can run concurrently.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hashFile, hashJson, hashPath } from '../lib/hash.mjs';
import { globStore } from '../lib/paths.mjs';

export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURES = path.join(KIT, 'test', 'fixtures');
export const FIXTURE_STORE = 'northwind-coffee';

/**
 * Copy a fixture package into a fresh temporary outputs directory.
 * @param {{fixture?:string|null, store?:string, init?:boolean}} [opts] fixture: folder under kit/test/fixtures (null = empty store);
 *   init: create a manifest with `init` (default true).
 * @returns {{store:string, outputs:string, root:string, env:object, cli:Function, read:Function, write:Function, readJson:Function, writeJson:Function, cleanup:Function}}
 */
export function makeStore({ fixture = 'package', store = FIXTURE_STORE, init = true } = {}) {
  const outputs = fs.mkdtempSync(path.join(os.tmpdir(), 'emailkit-'));
  const root = path.join(outputs, store);
  fs.mkdirSync(root, { recursive: true });
  if (fixture) fs.cpSync(path.join(FIXTURES, fixture), root, { recursive: true });
  const env = { ...process.env, EMAILKIT_OUTPUTS_DIR: outputs };
  /** Run the CLI. Returns { code, stdout, stderr, json } — json is parsed when --json was passed. */
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [path.join(KIT, 'cli.mjs'), ...args], { env, encoding: 'utf8', cwd: path.dirname(KIT) });
    let json = null;
    if (args.includes('--json')) { try { json = JSON.parse(r.stdout); } catch { /* leave null */ } }
    return { code: r.status, stdout: r.stdout, stderr: r.stderr, json };
  };
  if (init) cli('init', store, '--url', 'https://example-store.test/');
  const abs = (rel) => path.join(root, rel);
  return {
    store, outputs, root, env, cli,
    read: (rel) => fs.readFileSync(abs(rel), 'utf8'),
    write: (rel, text) => { fs.mkdirSync(path.dirname(abs(rel)), { recursive: true }); fs.writeFileSync(abs(rel), text); },
    readJson: (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8')),
    writeJson: (rel, value) => { fs.mkdirSync(path.dirname(abs(rel)), { recursive: true }); fs.writeFileSync(abs(rel), JSON.stringify(value, null, 2) + '\n'); },
    exists: (rel) => fs.existsSync(abs(rel)),
    cleanup: () => fs.rmSync(outputs, { recursive: true, force: true }),
  };
}

/** Record the upstream stages of the fixture and approve the profile and plan gates, so later stages can be exercised. */
export function approveFixture(s, stages = ['site', 'discovery', 'plan', 'workflows']) {
  for (const stage of stages) {
    const r = s.cli('manifest', 'record', '--store', s.store, '--stage', stage);
    if (r.code !== 0) throw new Error(`record ${stage} failed:\n${r.stdout}${r.stderr}`);
    if (stage === 'discovery') s.cli('manifest', 'approve', '--store', s.store, '--gate', 'profile', '--by', 'test');
    if (stage === 'plan') s.cli('manifest', 'approve', '--store', s.store, '--gate', 'plan', '--by', 'test');
  }
}

/**
 * The fixture package taken through every Wave 1 stage with the real commands: shared fixture templates added, theme and
 * token preview generated, templates built, stages site → templates recorded, profile and plan gates approved.
 * @param {{report?:boolean, release?:boolean}} [opts]
 *   report: also write a clean, schema-valid validation report (everything ready, no findings) without running the audit;
 *   release: also mark the release gate approved for that report (test shortcut — the real gate needs the workbook stage).
 */
export function makeFullStore({ report = false, release = false } = {}) {
  const s = makeStore();
  const must = (...args) => { const r = s.cli(...args); if (r.code !== 0) throw new Error(`${args.join(' ')} failed (${r.code}):\n${r.stdout}${r.stderr}`); return r; };
  fs.cpSync(path.join(FIXTURES, 'track-c', 'templates'), path.join(s.root, 'templates'), { recursive: true });
  approveFixture(s, ['site', 'discovery']);
  must('tokens', 'theme', '--store', s.store);
  must('manifest', 'record', '--store', s.store, '--stage', 'design');
  approveFixture(s, ['plan', 'workflows']);
  must('manifest', 'record', '--store', s.store, '--stage', 'copy');
  must('template', 'build', '--store', s.store, '--all');
  must('manifest', 'record', '--store', s.store, '--stage', 'templates');
  if (report || release) {
    s.writeJson('reports/validation-report.json', cleanReport(s));
    if (release) {
      const m = s.readJson('manifest.json');
      const covers = ['reports/validation-report.json'];
      m.approvals.release = { status: 'approved', by: 'test', at: '2026-11-11T12:00:00.000Z', covers, covers_sha256: hashJson(covers.map((p) => [p, hashPath(path.join(s.root, p))])) };
      s.writeJson('manifest.json', m);
    }
  }
  return s;
}

/** Store-relative path → hash of every file the validation report must cover: the declared inputs of the report in pipeline.json. */
export function reportCovers(root) {
  const pipeline = JSON.parse(fs.readFileSync(path.join(KIT, 'pipeline.json'), 'utf8'));
  const inputs = pipeline.artifacts.find((a) => a.artifact === 'reports/validation-report.json').inputs;
  const covers = {};
  for (const input of inputs) for (const rel of globStore(root, input.path)) covers[rel] = hashFile(path.join(root, rel));
  return Object.fromEntries(Object.entries(covers).sort(([a], [b]) => a.localeCompare(b)));
}

/** A schema-valid report that says everything is ready. For tests of stages downstream of the audit. */
export function cleanReport(s) {
  const plan = s.readJson('plan/email-plan.json');
  const ready = (ids) => Object.fromEntries(ids.sort().map((id) => [id, 'ready']));
  const workflows = Object.keys(plan.workflows), emails = Object.keys(plan.emails);
  return {
    schema: 'urn:emailkit:validation-report', schema_version: '1-0-0', store_id: s.store,
    package_revision: s.readJson('manifest.json').package_revision, check_catalogue_version: '1.0.0', toolkit_version: '1.0.0',
    summary: { critical: 0, warning: 0, info: 0, deployment_ready: true, ready_artifacts: workflows.length + emails.length, blocked_artifacts: 0 },
    findings: [], checks: [{ check: 'fixture', status: 'run' }], review: { status: 'not_run' },
    readiness: { workflows: ready(workflows), emails: ready(emails) }, covers: reportCovers(s.root),
  };
}

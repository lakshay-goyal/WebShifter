// Test helpers shared by every track. Each call to makeStore() gives an isolated outputs directory, so tests never
// touch the workspace's outputs/ and can run concurrently.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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

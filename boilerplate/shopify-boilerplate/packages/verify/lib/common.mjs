// Shared helpers for the browser-based verification runners.
// SYNC: packages/verify is identical in shopify-boilerplate and wordpress-boilerplate. Change both.
import { createHash, createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PLAN = 'context/design/quality-plan.json';
export const OBSERVATIONS = 'context/evidence/quality/observations.json';
export const KEY_STATES = 'context/evidence/quality/key-states.json';
export const CONTACT_SHEETS = 'context/evidence/quality/contact-sheets.json';
export const JUDGE = 'context/evidence/quality/judge.json';
export const SIMILARITY = 'context/evidence/quality/starter-similarity.json';
export const DEFAULT_VIEWPORTS = [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }];

export function repoRoot() {
  return path.resolve(process.env.AGENCY_REPO_ROOT || path.resolve(packageDir, '..', '..'));
}

export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) { args._.push(token); continue; }
    const [key, inline] = token.slice(2).split('=', 2);
    const next = argv[i + 1];
    const value = inline !== undefined ? inline : next !== undefined && !next.startsWith('--') ? (i += 1, next) : true;
    args[key] = args[key] === undefined ? value : [].concat(args[key], value);
  }
  return args;
}

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const now = () => new Date().toISOString();
export const runId = () => now().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8);
export const slug = (value) => String(value).replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
export const round3 = (value) => Math.round(value * 1000) / 1000;

export function readJson(file) { return JSON.parse(readFileSync(file, 'utf8')); }
export function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n');
  renameSync(temp, file);
}
export function ref(root, rel) { return { path: rel, sha256: sha256(readFileSync(path.join(root, rel))) }; }
export function rel(root, file) { return path.relative(root, file).split(path.sep).join('/'); }

/** Python-compatible canonical JSON: sorted keys, compact separators, UTF-8 (quality.canonical). */
export function canonical(value) {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('non-finite number in signed record');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).filter((k) => value[k] !== undefined).sort()
    .map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

function insideRepo(root, file) {
  const resolved = existsSync(file) ? realpathSync(file) : path.resolve(file);
  const base = realpathSync(root);
  return resolved === base || resolved.startsWith(base + path.sep);
}
const configDir = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'agency');

/** Runner HMAC key: AGENCY_RUNNER_KEY (CI secret) or a key file outside the repository. */
export function runnerKey(root) {
  const raw = (process.env.AGENCY_RUNNER_KEY || '').trim();
  if (raw) {
    if (raw.length < 32) throw new Error('AGENCY_RUNNER_KEY must be at least 32 characters');
    return Buffer.from(raw, 'utf8');
  }
  const file = process.env.AGENCY_RUNNER_KEY_FILE || path.join(configDir(), 'runner.key');
  if (!existsSync(file)) throw new Error('runner signing key unavailable; set AGENCY_RUNNER_KEY or run `python3 .agents/harness/cli.py runner-key --init`');
  if (insideRepo(root, file)) throw new Error('runner key file must live outside the client repository');
  const key = Buffer.from(readFileSync(file, 'utf8').trim(), 'utf8');
  if (key.length < 32) throw new Error('runner key file must hold at least 32 bytes');
  return key;
}
export const keyId = (key) => sha256(Buffer.concat([Buffer.from('agency-runner-key:'), key])).slice(0, 16);
function mac(key, signer, record) {
  const payload = { ...record }; delete payload.signature;
  return createHmac('sha256', key).update(canonical({ signer, record: payload }), 'utf8').digest('hex');
}
export function sign(record, key, signer) {
  const payload = { ...record }; delete payload.signature;
  return { ...payload, signature: { alg: 'hmac-sha256', signer, key_id: keyId(key), mac: mac(key, signer, payload) } };
}
export function verify(record, key, signers) {
  const sig = record.signature || {};
  if (sig.alg !== 'hmac-sha256' || !signers.includes(sig.signer) || sig.key_id !== keyId(key)) return false;
  const expected = Buffer.from(mac(key, sig.signer, record)); const got = Buffer.from(String(sig.mac || ''));
  return expected.length === got.length && timingSafeEqual(expected, got);
}

export function harnessFingerprints(root) {
  const out = execFileSync(process.env.PYTHON || 'python3', [path.join(root, '.agents/harness/cli.py'), '--root', root, 'fingerprint'], { encoding: 'utf8' });
  return JSON.parse(out);
}
export function projectInfo(root) {
  const file = path.join(root, 'context/project.json');
  const project = existsSync(file) ? readJson(file) : {};
  const platform = project.platform || (existsSync(path.join(root, 'compose.yaml')) ? 'wordpress' : 'shopify');
  return { clientId: project.client_id, platform };
}
export function defaultBaseUrl(platform) {
  if (process.env.AGENCY_BASE_URL) return process.env.AGENCY_BASE_URL;
  return platform === 'wordpress' ? `http://127.0.0.1:${process.env.AGENCY_HTTP_PORT || 8080}` : 'http://localhost:4173';
}

/** Tools are not workspace dependencies (keeps bun.lock untouched): resolve from the workspace or AGENCY_VERIFY_TOOLS. */
export const toolsDir = () => process.env.AGENCY_VERIFY_TOOLS || path.join(os.homedir(), '.cache', 'agency-verify');
export async function loadTool(name, { optional = false } = {}) {
  for (const base of [path.join(repoRoot(), 'package.json'), path.join(toolsDir(), 'package.json')]) {
    try {
      const resolved = createRequire(base).resolve(name);
      return await import(pathToFileURL(resolved).href);
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND' && error.code !== 'ERR_MODULE_NOT_FOUND' && error.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') throw error;
    }
  }
  if (optional) return null;
  throw new Error(`${name} is not installed; run \`node packages/verify/install-tools.mjs\` (installs into ${toolsDir()})`);
}
const pick = (mod, key) => mod?.[key] ?? mod?.default?.[key] ?? mod?.default;

export async function launchBrowser() {
  const playwright = await loadTool('playwright');
  const chromium = pick(playwright, 'chromium');
  const executablePath = process.env.AGENCY_CHROMIUM_PATH || undefined;
  return chromium.launch({ headless: true, executablePath });
}
export async function axeBuilder() {
  const mod = await loadTool('@axe-core/playwright', { optional: true });
  return mod ? pick(mod, 'AxeBuilder') : null;
}
export async function anthropicClient() {
  const mod = await loadTool('@anthropic-ai/sdk');
  const Anthropic = mod.Anthropic ?? mod.default?.Anthropic ?? mod.default;
  return { Anthropic, client: new Anthropic() };
}

export function fail(message) { console.error(JSON.stringify({ outcome: 'failed', error: message })); process.exit(1); }
export function main(fn) { fn().catch((error) => fail(error?.stack || String(error))); }

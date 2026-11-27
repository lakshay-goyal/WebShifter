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
// The quality plan is the `quality_plan` section of the design record; quality-plan.json is the legacy fallback.
export const DESIGN_RECORD = 'context/design/design-record.json';
export const LEGACY_PLAN = 'context/design/quality-plan.json';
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

// Python sorts str keys by code point; Array.prototype.sort compares UTF-16 code units.
const codePointOrder = (a, b) => {
  const left = [...a]; const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i += 1) {
    const d = left[i].codePointAt(0) - right[i].codePointAt(0);
    if (d) return d;
  }
  return left.length - right.length;
};

/** A JSON number with its Python json.dumps spelling (see parsePythonJson). */
class PyNumber { constructor(text) { this.text = text; } }

/** Python repr() of a finite float: shortest round-trip digits, exponent form outside 1e-4 <= |x| < 1e16. */
export function pythonFloat(x) {
  if (!Number.isFinite(x)) throw new Error('non-finite number cannot be hashed (Python allow_nan=False)');
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const [mantissa, exponentText] = Math.abs(x).toExponential().split('e');
  const exponent = Number(exponentText); const digits = mantissa.replace('.', '');
  let out;
  if (exponent >= -4 && exponent < 16) {
    if (exponent >= 0) {
      const whole = digits.length > exponent + 1 ? digits.slice(0, exponent + 1) : digits + '0'.repeat(exponent + 1 - digits.length);
      out = whole + '.' + (digits.slice(exponent + 1) || '0');
    } else out = '0.' + '0'.repeat(-exponent - 1) + digits;
  } else {
    out = (digits.length > 1 ? digits[0] + '.' + digits.slice(1) : digits) + 'e' + (exponent < 0 ? '-' : '+') + String(Math.abs(exponent)).padStart(2, '0');
  }
  return (x < 0 ? '-' : '') + out;
}

/** JSON.parse that keeps how Python would re-serialize each number (int vs float), for cross-language hashes. */
export function parsePythonJson(text) {
  return JSON.parse(text, function reviver(key, value, context) {
    if (typeof value !== 'number') return value;
    const source = context?.source;
    if (source === undefined) throw new Error('Python-compatible hashing needs JSON.parse source text access (Node 21 or later)');
    return new PyNumber(/[.eE]/.test(source) ? pythonFloat(value) : BigInt(source).toString());
  });
}

/** Python-compatible canonical JSON: sorted keys, compact separators, UTF-8 (quality.canonical / value_hash). */
export function canonical(value) {
  if (value instanceof PyNumber) return value.text;
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('non-finite number in signed record');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).filter((k) => value[k] !== undefined).sort(codePointOrder)
    .map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}
export const valueHash = (value) => sha256(Buffer.from(canonical(value), 'utf8'));

/**
 * The quality plan and the subject hash quality.plan_hash() expects (design_record.section_hash):
 * the canonical hash of design-record.json `quality_plan`, or the legacy quality-plan.json file bytes.
 */
export function loadPlan(root) {
  const recordFile = path.join(root, DESIGN_RECORD);
  if (existsSync(recordFile)) {
    const text = readFileSync(recordFile, 'utf8'); const record = JSON.parse(text);
    const section = record?.quality_plan;
    if (!section || typeof section !== 'object' || Array.isArray(section)) throw new Error(`${DESIGN_RECORD} has no quality_plan section (see .agents/harness/QUALITY.md)`);
    return { plan: { schema_version: record.schema_version, client_id: record.client_id, ...section }, planSha: valueHash(parsePythonJson(text).quality_plan), source: DESIGN_RECORD };
  }
  const legacy = path.join(root, LEGACY_PLAN);
  if (!existsSync(legacy)) throw new Error(`${DESIGN_RECORD} (quality_plan section) is required; see .agents/harness/QUALITY.md`);
  return { plan: readJson(legacy), planSha: sha256(readFileSync(legacy)), source: LEGACY_PLAN };
}

// Agency quality-bar exemplars (owner's 12 annotated reference images; see .agents/harness/ART-DIRECTION.md).
// Same lookup as exemplars_dir() in the Python harness: .agents/harness/exemplars/ in a client repo,
// else the monorepo's boilerplate/ folder (one level above this boilerplate). Private study material:
// never copy these into a storefront public/ or theme assets/ folder.
export const EXEMPLARS_DIR = '.agents/harness/exemplars';
export const EXEMPLARS_MANIFEST = '.agents/harness/exemplars.json';
export const EXEMPLAR_FILES = [
  '175096ad5abae6faff09ad713beae894.jpg', '1a333639f3cf1025a5e6232813be748d.jpg', '31dd303f593b9ff31a42cf3ef983932e.jpg',
  '35da72ac807d04d47c2b35719823d1f1.jpg', '403debe2006672d6f71a4b275a9c394d.jpg', '6227e400953ae2a81c259163869547d0.jpg',
  '74489bb41d6a31e45a7afaa0398b3f06.jpg', '7ea431a6a1e927ffd84964d3830370fb.jpg', '801b436f6240869fb6c804178fb7bfb4.jpg',
  'a37f48869d72926aec60a4316bdd998d.jpg', 'daade9ae4d8d43900601969e49356704.jpg', 'videoframe_7767.png',
];
const imageType = (file) => { const ext = path.extname(file).toLowerCase(); return ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'; };

/** The exemplar list: .agents/harness/exemplars.json when present, else the built-in filenames. */
export function exemplarList(root = repoRoot()) {
  const manifest = path.join(root, EXEMPLARS_MANIFEST);
  if (existsSync(manifest)) {
    const entries = readJson(manifest).exemplars;
    if (!Array.isArray(entries)) throw new Error(`${EXEMPLARS_MANIFEST} needs an exemplars array`);
    return entries.map((e) => {
      const file = String(e.file || '');
      if (!file || file !== path.basename(file)) throw new Error(`${EXEMPLARS_MANIFEST}: invalid file name ${JSON.stringify(e.file)}`);
      return { id: String(e.id || path.parse(file).name), file, brand: e.brand ? String(e.brand) : null };
    });
  }
  return EXEMPLAR_FILES.map((file) => ({ id: path.parse(file).name, file, brand: null }));
}

/** Pixel size from a PNG IHDR or JPEG SOF header (no decode); null when unrecognised. */
export function imageSize(data) {
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    let pos = 2;
    while (pos + 9 < data.length) {
      if (data[pos] !== 0xff) { pos += 1; continue; }
      const marker = data[pos + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) { pos += marker === 0xff ? 1 : 2; continue; }
      const length = data.readUInt16BE(pos + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: data.readUInt16BE(pos + 7), height: data.readUInt16BE(pos + 5) };
      pos += 2 + length;
    }
  }
  return null;
}

/**
 * Locate the exemplar images. `dir` (e.g. --exemplars) overrides; otherwise .agents/harness/exemplars/
 * (client repo) wins over ../ of the boilerplate root (monorepo). A folder qualifies when it holds at
 * least one listed file. Returns { dir, source, files: [{ id, file, brand, path, sha256, bytes, media_type, width, height }] }.
 */
export function findExemplars({ root = repoRoot(), dir } = {}) {
  const list = exemplarList(root);
  const candidates = dir ? [['override', path.resolve(String(dir))]]
    : [['client', path.join(root, EXEMPLARS_DIR)], ['monorepo', path.resolve(root, '..')]];
  for (const [source, folder] of candidates) {
    const present = list.filter((e) => existsSync(path.join(folder, e.file)));
    if (!present.length) {
      if (source === 'override') throw new Error(`--exemplars ${folder} holds none of the ${list.length} exemplar files`);
      continue;
    }
    const files = present.map((e) => {
      const file = path.join(folder, e.file); const data = readFileSync(file);
      return { ...e, path: file, sha256: sha256(data), bytes: data.length, media_type: imageType(e.file), ...(imageSize(data) || {}) };
    });
    return { dir: folder, source, files };
  }
  return { dir: null, source: null, files: [] };
}

/** Fit an image inside maxSide x maxSide (API limit when a request carries >20 images) via Chromium. */
async function downscale(browser, item, maxSide) {
  const scale = maxSide / Math.max(item.width, item.height);
  const width = Math.max(1, Math.floor(item.width * scale)); const height = Math.max(1, Math.floor(item.height * scale));
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await page.setContent(`<html><body style="margin:0"><img id="x" style="display:block;width:${width}px;height:${height}px" src="data:${item.media_type};base64,${item.data.toString('base64')}"></body></html>`);
    await page.waitForFunction(() => { const img = document.getElementById('x'); return img.complete && img.naturalWidth > 0; });
    return { data: await page.screenshot({ type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width, height } }), media_type: 'image/jpeg', width, height };
  } finally { await page.close(); }
}

export const EXEMPLAR_LIMITS = { images: 12, bytes: 3 * 1024 * 1024, maxSide: 2000 };

/** Exemplars within EXEMPLAR_LIMITS, in manifest order; anything that does not fit is skipped and recorded. */
export async function selectExemplars(found, limits = EXEMPLAR_LIMITS, { browserFactory = launchBrowser } = {}) {
  const items = found.files.map((f) => ({ ...f, data: readFileSync(f.path) }));
  const big = items.filter((i) => !i.width || Math.max(i.width, i.height) > limits.maxSide);
  if (big.length) {
    let browser = null; let why = '';
    try { browser = await browserFactory(); } catch (error) { why = String(error?.message || error).split('\n')[0]; }
    try {
      for (const item of big) {
        if (!item.width) { item.skip = 'unreadable image size'; continue; }
        if (!browser) { item.skip = `larger than ${limits.maxSide}px and cannot be downscaled (${why})`; continue; }
        item.sent = await downscale(browser, item, limits.maxSide);
      }
    } finally { if (browser) await browser.close(); }
  }
  const chosen = []; const skipped = []; let bytes = 0;
  for (const item of items) {
    const sent = item.sent || { data: item.data, media_type: item.media_type, width: item.width, height: item.height };
    const reason = item.skip || (chosen.length >= limits.images ? 'exemplar image limit reached' : bytes + sent.data.length > limits.bytes ? 'exemplar byte budget reached' : null);
    if (reason) { skipped.push({ id: item.id, file: item.file, sha256: item.sha256, reason }); continue; }
    chosen.push({
      label: `EXEMPLAR | ${item.id}${item.brand ? ' | ' + item.brand : ''}`, data: sent.data, media_type: sent.media_type,
      record: { id: item.id, file: item.file, sha256: item.sha256, bytes: item.bytes, sent_sha256: sha256(sent.data), width: sent.width, height: sent.height, downscaled: Boolean(item.sent) },
    });
    bytes += sent.data.length;
  }
  return { chosen, skipped, bytes };
}

function insideRepo(root, file) {
  const resolved = existsSync(file) ? realpathSync(file) : path.resolve(file);
  const base = realpathSync(root);
  return resolved === base || resolved.startsWith(base + path.sep);
}
const configDir = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'agency');

const inCi = () => String(process.env.CI || '').trim().toLowerCase() === 'true';
/**
 * Runner HMAC key: AGENCY_RUNNER_KEY (a CI secret, honoured only when CI=true) or a key file outside
 * the repository. Tamper-evidence only: whoever can run these runners can sign their records.
 */
export function runnerKey(root) {
  const raw = inCi() ? (process.env.AGENCY_RUNNER_KEY || '').trim() : '';
  if (raw) {
    if (raw.length < 32) throw new Error('AGENCY_RUNNER_KEY must be at least 32 characters');
    return Buffer.from(raw, 'utf8');
  }
  const file = (inCi() && process.env.AGENCY_RUNNER_KEY_FILE) || path.join(configDir(), 'runner.key');
  if (!existsSync(file)) throw new Error('runner signing key unavailable; run `python3 .agents/harness/cli.py runner-key --init` (or set AGENCY_RUNNER_KEY as a CI secret with CI=true)');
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

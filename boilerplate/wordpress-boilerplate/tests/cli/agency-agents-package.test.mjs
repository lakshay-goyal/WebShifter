import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
// Scaffolded clients without the Agency Agents module have nothing to package.
const AGENTS_MANIFEST = join(ROOT, 'modules/agency-agents/module.json');
const hasAgents = existsSync(AGENTS_MANIFEST);
const VERSION = hasAgents ? JSON.parse(readFileSync(AGENTS_MANIFEST, 'utf8')).version : '';
const tierOf = (id) => (existsSync(join(ROOT, 'modules', id, 'module.json')) ? JSON.parse(readFileSync(join(ROOT, 'modules', id, 'module.json'), 'utf8')).tier : undefined);
const MODULE_IDS = hasAgents ? readdirSync(join(ROOT, 'modules')).filter((id) => tierOf(id)) : [];
// The template packs the one-time tier by default; a scaffolded client packs the tier it composes.
const PACKED_TIER = MODULE_IDS.some((id) => tierOf(id) === 'premium') && !MODULE_IDS.some((id) => tierOf(id) === 'one-time') ? 'premium' : 'one-time';
const PACKED = ['agency-agents', ...MODULE_IDS.filter((id) => tierOf(id) === 'engine' || tierOf(id) === PACKED_TIER)].sort();
let out;
let build;
let result;

function walk(dir) {
  const items = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    items.push(path);
    if (statSync(path).isDirectory()) items.push(...walk(path));
  }
  return items;
}

/** Entry names from the zip central directory (no unzip CLI needed). */
function zipEntries(file) {
  const buffer = readFileSync(file);
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(eocd).toBeGreaterThan(0);
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const names = [];
  for (let index = 0; index < count; index += 1) {
    expect(buffer.readUInt32LE(offset)).toBe(0x02014b50);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extra = buffer.readUInt16LE(offset + 30);
    const comment = buffer.readUInt16LE(offset + 32);
    names.push(buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8'));
    offset += 46 + nameLength + extra + comment;
  }
  return names;
}

const has = (command) => spawnSync('sh', ['-c', `command -v ${command}`]).status === 0;
const dockerReady = has('docker') && spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0;

beforeAll(() => {
  if (!hasAgents) return;
  out = mkdtempSync(join(tmpdir(), 'agency-agents-package-'));
  build = join(out, 'agency-agents');
  result = spawnSync('bun', ['bin/agency.mjs', 'package-agents', '--out', out, '--zip'], { cwd: ROOT, encoding: 'utf8' });
});

afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

describe.skipIf(!hasAgents)('package-agents', () => {
  test('builds the plugin folder and prints its paths', () => {
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(build);
    expect(result.stdout).toContain(join(out, `agency-agents-${VERSION}.zip`));
  });

  test('main file carries the WordPress plugin header', () => {
    const main = readFileSync(join(build, 'agency-agents.php'), 'utf8');
    for (const line of [
      'Plugin Name: Agency Agents',
      `Version: ${VERSION}`,
      'Requires at least: 6.5',
      'Requires PHP: 8.1',
      'Author: Agency',
      'License: GPL-2.0-or-later',
      'Text Domain: agency-agents',
      'Domain Path: /languages',
    ]) {
      expect(main).toContain(line);
    }
    expect(main).toContain("defined('ABSPATH')");
    expect(existsSync(join(build, 'uninstall.php'))).toBe(true);
    expect(readFileSync(join(build, 'uninstall.php'), 'utf8')).toContain('WP_UNINSTALL_PLUGIN');
  });

  test('ships generated includes, agency-agents, the engines and one agent tier', () => {
    for (const file of ['helpers.php', 'manifest.php', 'config.php']) expect(existsSync(join(build, 'includes', file))).toBe(true);
    expect(readFileSync(join(build, 'includes/helpers.php'), 'utf8')).toContain("function_exists('agency_setting')");
    const manifest = readFileSync(join(build, 'includes/manifest.php'), 'utf8');
    const config = readFileSync(join(build, 'includes/config.php'), 'utf8');
    for (const id of PACKED) {
      expect(existsSync(join(build, 'modules', id, `${id}.php`))).toBe(true);
      expect(manifest).toContain(`'${id}' => array(`);
    }
    expect(readdirSync(join(build, 'modules')).sort()).toEqual(PACKED);
    const otherTier = PACKED_TIER === 'premium' ? 'one-time' : 'premium';
    for (const id of MODULE_IDS.filter((id) => tierOf(id) === otherTier)) expect(existsSync(join(build, 'modules', id))).toBe(false);
    // Sensitive settings are described nowhere in the manifest and never carry a packaged value.
    expect(manifest).not.toContain('resend_api_key');
    expect(config).toMatch(/'resend_api_key' => ''/);
    expect(config).toMatch(/'operator_token' => ''/);
    expect(existsSync(join(build, 'languages'))).toBe(true);
    expect(existsSync(join(build, 'contracts/agency/telemetry/agent-event.schema.json'))).toBe(existsSync(join(ROOT, 'contracts/agency/telemetry/agent-event.schema.json')));
  });

  test('excludes tests, bin, docs, manifests and client data', () => {
    const files = walk(build).map((path) => relative(build, path));
    const names = files.map((path) => path.split('/'));
    expect(names.filter((parts) => parts.includes('tests') || parts.includes('bin') || parts.includes('node_modules'))).toEqual([]);
    expect(files.filter((path) => /(^|\/)(README\.md|module\.json)$/.test(path))).toEqual([]);
    expect(files.filter((path) => /heeman/i.test(path))).toEqual([]);
    for (const path of files) {
      if (statSync(join(build, path)).isFile()) expect(/heeman/i.test(readFileSync(join(build, path), 'utf8'))).toBe(false);
    }
    const fixtures = files.filter((path) => path.includes('/fixtures/') && path.endsWith('.json')).sort();
    // Demo bundles ship only with the one-time modules that import them.
    const samples = [
      'contracts/agency/email/fixtures/northwind-b1-runtime.bundle.json',
      'contracts/agency/whatsapp/fixtures/northstar-demo.bundle.json',
    ];
    expect(fixtures).toEqual(PACKED_TIER === 'one-time' ? samples.filter((path) => existsSync(join(ROOT, path))) : []);
  });

  test('zip has a top agency-agents/ folder', () => {
    const zip = join(out, `agency-agents-${VERSION}.zip`);
    expect(existsSync(zip)).toBe(true);
    const names = zipEntries(zip);
    expect(names).toContain('agency-agents/agency-agents.php');
    expect(names).toContain('agency-agents/uninstall.php');
    expect(names).toContain('agency-agents/includes/helpers.php');
    expect(names.every((name) => name.startsWith('agency-agents/'))).toBe(true);
    if (has('unzip')) {
      const listing = spawnSync('unzip', ['-l', zip], { encoding: 'utf8' });
      expect(listing.status).toBe(0);
      expect(listing.stdout).toContain('agency-agents/agency-agents.php');
      const check = spawnSync('unzip', ['-tq', zip], { encoding: 'utf8' });
      expect(check.status).toBe(0);
    }
  });

  (dockerReady ? test : test.skip)('every PHP file passes php -l (php 8.3)', () => {
    const lint = spawnSync('docker', ['run', '--rm', '-v', `${build}:/b`, 'php:8.3-cli', 'sh', '-c',
      'status=0; for f in $(find /b -name "*.php"); do php -l "$f" >/dev/null || status=1; done; exit $status'], { encoding: 'utf8' });
    expect(lint.stderr + lint.stdout).not.toContain('Parse error');
    expect(lint.status).toBe(0);
  }, 180000);
});

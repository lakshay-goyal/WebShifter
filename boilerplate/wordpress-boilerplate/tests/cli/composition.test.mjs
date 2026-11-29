import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = process.cwd();

function run(args) {
  return spawnSync('bun', ['bin/agency.mjs', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}

function hasConfig(name) {
  return existsSync(join(ROOT, 'config/clients', name));
}

function optional(condition, name, fn) {
  if (condition) test(name, fn);
  else test.skip(name, fn);
}

describe('block registry', () => {
  test('all blocks lint', () => {
    const result = run(['lint', '--all']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('core');
  });

  test('project composition validates', () => {
    const result = run(['validate']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('blocks are structurally valid');
  });

  optional(hasConfig('example-marketing.json'), 'marketing composition validates', () => {
    const result = run(['validate', '--config', 'config/clients/example-marketing.json']);
    expect(result.status).toBe(0);
  });

  optional(hasConfig('example-store.json'), 'store composition validates', () => {
    const result = run(['validate', '--config', 'config/clients/example-store.json']);
    expect(result.status).toBe(0);
  });

  optional(hasConfig('example-headless.json'), 'headless composition validates', () => {
    const result = run(['validate', '--config', 'config/clients/example-headless.json']);
    expect(result.status).toBe(0);
  });
});

describe('composition planning', () => {
  optional(hasConfig('example-store.json'), 'store includes WooCommerce and its dependency', () => {
    const result = run(['plan', '--config', 'config/clients/example-store.json']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('woocommerce');
    expect(result.stdout).toContain('WordPress plugins to install');
    expect(result.stdout).toContain('wpackagist-plugin/woocommerce');
  });

  optional(hasConfig('example-headless.json'), 'headless includes MCP but excludes comments', () => {
    const result = run(['plan', '--config', 'config/clients/example-headless.json']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('mcp');
    expect(result.stdout).not.toMatch(/✓ comments/);
  });

  const hasModules = (...ids) => ids.every((id) => existsSync(join(ROOT, 'modules', id, 'module.json')));
  const planWith = (config) => {
    const dir = mkdtempSync(join(tmpdir(), 'agency-tier-'));
    const file = join(dir, 'client.json');
    writeFileSync(file, JSON.stringify({ name: 'tier-check', extends: join(ROOT, 'agency.config.json'), ...config }));
    const result = run(['plan', '--config', file]);
    rmSync(dir, { recursive: true, force: true });
    return result;
  };
  const PREMIUM = ['email-agent-premium', 'whatsapp-agent-premium', 'pinterest-agent-premium'];
  const ONE_TIME = ['email-automation', 'whatsapp-automation', 'pinterest-agent'];

  optional(hasModules(...PREMIUM), 'premium agents resolve on engines without one-time modules', () => {
    const result = planWith({ tier: 'premium', include: PREMIUM });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Agent tier: premium');
    for (const id of ['marketing-data', 'whatsapp-engine', 'pinterest-engine']) expect(result.stdout).toContain(`✓ ${id} `);
    for (const id of ONE_TIME) expect(result.stdout).not.toContain(`✓ ${id} `);
  });

  optional(hasModules(...ONE_TIME), 'one-time agents resolve on the same engines', () => {
    const result = planWith({ include: ONE_TIME });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Agent tier: one-time');
    for (const id of ['marketing-data', 'whatsapp-engine', 'pinterest-engine']) expect(result.stdout).toContain(`✓ ${id} `);
  });

  optional(hasModules('whatsapp-automation', 'pinterest-agent-premium'), 'mixing one-time and premium agent tiers fails', () => {
    const result = planWith({ include: ['whatsapp-automation', 'pinterest-agent-premium'] });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('mixes agent tiers');
  });

  optional(hasModules('email-automation'), 'a declared tier rejects the other tier', () => {
    const result = planWith({ tier: 'premium', include: ['email-automation'] });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('declares tier "premium"');
  });

  test('unknown setting fails loudly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agency-config-'));
    const file = join(dir, 'bad.json');
    writeFileSync(
      file,
      JSON.stringify({
        name: 'bad',
        extends: join(ROOT, 'agency.config.json'),
        settings: { security: { not_a_setting: true } },
      }),
    );
    const result = run(['plan', '--config', file]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Unknown setting');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('scaffold', () => {
  optional(hasConfig('example-marketing.json'), 'excludes nested private files, dependency trees and symlinks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agency-scaffold-private-'));
    const fixtureName = `scaffold-filter-fixture-${process.pid}`;
    const fixture = join(ROOT, '.agents', fixtureName);
    const out = join(dir, 'client');
    mkdirSync(join(fixture, 'nested', 'node_modules'), { recursive: true });
    writeFileSync(join(fixture, 'nested', '.env'), 'NOT_A_REAL_SECRET=test-only');
    writeFileSync(join(fixture, 'nested', '.env.example'), 'EXAMPLE=');
    writeFileSync(join(fixture, 'nested', 'node_modules', 'private.txt'), 'test fixture');
    writeFileSync(join(dir, 'outside.txt'), 'test fixture');
    symlinkSync(join(dir, 'outside.txt'), join(fixture, 'outside-link'));
    try {
      const result = run(['scaffold', '--config', 'config/clients/example-marketing.json', '--out', out]);
      expect(result.status).toBe(0);
      const copied = join(out, '.agents', fixtureName);
      expect(existsSync(join(copied, 'nested', '.env'))).toBe(false);
      expect(existsSync(join(copied, 'nested', '.env.example'))).toBe(true);
      expect(existsSync(join(copied, 'nested', 'node_modules'))).toBe(false);
      expect(existsSync(join(copied, 'outside-link'))).toBe(false);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  });

  optional(hasConfig('example-marketing.json'), 'refuses an existing client without deleting its contents', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agency-scaffold-existing-'));
    const marker = join(dir, 'keep.txt');
    writeFileSync(marker, 'client content');
    try {
      const result = run(['scaffold', '--config', 'config/clients/example-marketing.json', '--out', dir]);
      expect(result.status).not.toBe(0);
      expect(readFileSync(marker, 'utf8')).toBe('client content');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  optional(hasConfig('example-marketing.json'), 'copies only selected blocks and writes a standalone config', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agency-scaffold-'));
    const out = join(dir, 'client');
    const result = run([
      'scaffold',
      '--config',
      'config/clients/example-marketing.json',
      '--out',
      out,
    ]);
    expect(result.status).toBe(0);

    const modules = readdirSync(join(out, 'modules')).sort();
    expect(modules).toContain('core');
    expect(modules).toContain('seo');
    expect(modules).toContain('forms');
    expect(modules).toContain('maintenance');
    expect(modules).not.toContain('woocommerce');
    expect(modules).not.toContain('cdn');

    const config = JSON.parse(readFileSync(join(out, 'agency.config.json'), 'utf8'));
    expect(config.name).toBe('example-marketing');
    expect(config.modules).not.toContain('comments');

    expect(existsSync(join(out, 'wordpress/site/web/app/mu-plugins/agency-loader.php'))).toBe(true);
    expect(existsSync(join(out, 'wordpress/themes/agency-block-theme/theme.json'))).toBe(true);
    expect(existsSync(join(out, 'CLIENT.md'))).toBe(true);
    expect(existsSync(join(out, 'compose.yaml'))).toBe(true);
    expect(existsSync(join(out, 'apps/wordpress/package.json'))).toBe(true);
    expect(existsSync(join(out, 'bin/dev.mjs'))).toBe(true);
    expect(existsSync(join(out, 'config/storefront-parity.json'))).toBe(true);
    expect(existsSync(join(out, 'wordpress/site/.env'))).toBe(false);
    // The destination gets fresh context rather than any template/client inputs.
    expect(existsSync(join(out, 'context/project.json'))).toBe(true);
    const project = JSON.parse(readFileSync(join(out, 'context/project.json'), 'utf8'));
    expect(project.client_id).toBe('example-marketing');
    expect(project.platform).toBe('wordpress');
    expect(existsSync(join(out, '.agents/skills/ecom-intake/SKILL.md'))).toBe(true);
    expect(existsSync(join(out, 'context/knowledge'))).toBe(true);
    expect(existsSync(join(out, 'wordpress-vault'))).toBe(false);

    rmSync(dir, { recursive: true, force: true });
  });
});

describe('design tokens', () => {
  const theme = JSON.parse(
    readFileSync(join(ROOT, 'wordpress/themes/agency-block-theme/theme.json'), 'utf8'),
  ).settings;
  const generated = JSON.parse(
    readFileSync(join(ROOT, existsSync(join(ROOT, 'config/design-source.json')) ? JSON.parse(readFileSync(join(ROOT, 'config/design-source.json'), 'utf8')).tokens_fragment : 'packages/design-tokens/generated/theme-json.tokens.json'), 'utf8'),
  ).settings;

  test('theme.json presets stay in lockstep with generated tokens', () => {
    expect(theme.color.palette).toEqual(generated.color.palette);
    expect(theme.typography.fontSizes).toEqual(generated.typography.fontSizes);
    expect(theme.typography.fontFamilies).toEqual(generated.typography.fontFamilies);
    expect(theme.spacing.spacingSizes).toEqual(generated.spacing.spacingSizes);
    expect(theme.shadow.presets).toEqual(generated.shadow.presets);
    expect(theme.custom.radius).toEqual(generated.custom.radius);
  });

  test('fluid typography stays off so the fixed type scale is preserved', () => {
    expect(theme.typography.fluid).toBe(false);
    expect(theme.typography.defaultFontSizes).toBe(false);
  });
});

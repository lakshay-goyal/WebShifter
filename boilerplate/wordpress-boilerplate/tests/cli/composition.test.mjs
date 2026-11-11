import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

    rmSync(dir, { recursive: true, force: true });
  });
});

describe('design tokens', () => {
  const theme = JSON.parse(
    readFileSync(join(ROOT, 'wordpress/themes/agency-block-theme/theme.json'), 'utf8'),
  ).settings;
  const generated = JSON.parse(
    readFileSync(join(ROOT, 'packages/design-tokens/generated/theme-json.tokens.json'), 'utf8'),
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

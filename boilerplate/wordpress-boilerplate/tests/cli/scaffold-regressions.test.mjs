import {test, expect} from 'bun:test';
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runtimeEnvironment} from '../../bin/runtime.mjs';

const root = process.cwd();
const run = (cwd, args) => spawnSync('bun', ['bin/agency.mjs', ...args], {cwd, encoding: 'utf8'});
const command = (cwd, args) => spawnSync('bun', args, {cwd, encoding: 'utf8'});

test('selected default client validates, syncs, and installs with a frozen lock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agency-export-default-'));
  try {
    const out = join(dir, 'client');
    expect(run(root, ['scaffold', '--config', 'agency.config.json', '--out', out]).status).toBe(0);
    const validation = run(out, ['validate']);
    expect(validation.stderr).toBe('');
    expect(validation.status).toBe(0);
    expect(run(out, ['sync']).status).toBe(0);
    expect(existsSync(join(out, 'wordpress/site/web/wp-config.php'))).toBe(true);
    expect(existsSync(join(out, 'wordpress/site/wp-cli.yml'))).toBe(true);
    expect(command(out, ['install', '--frozen-lockfile', '--ignore-scripts']).status).toBe(0);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('export excludes private data in source and generated copies, and rejects aliased ancestry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agency-export-private-'));
  try {
    const source = join(dir, 'source');
    const config = existsSync(join(root, 'config/clients/example-marketing.json')) ? 'config/clients/example-marketing.json' : 'agency.config.json';
    expect(run(root, ['scaffold', '--config', config, '--out', source]).status).toBe(0);
    const fixture = join(source, 'modules/core/review-fixture');
    mkdirSync(fixture, {recursive: true});
    writeFileSync(join(fixture, '.env'), 'SYNTHETIC=fixture-only');
    writeFileSync(join(fixture, 'private.pem'), 'SYNTHETIC KEY FIXTURE');
    writeFileSync(join(dir, 'outside.txt'), 'SYNTHETIC OUTSIDE FILE');
    symlinkSync(join(dir, 'outside.txt'), join(fixture, 'outside'));
    const backup = join(source, 'infrastructure/backup/artifacts');
    mkdirSync(backup, {recursive: true});
    writeFileSync(join(backup, 'db.sql.gz'), 'SYNTHETIC BACKUP');
    const out = join(dir, 'client');
    expect(run(source, ['scaffold', '--config', 'agency.config.json', '--out', out]).status).toBe(0);
    for (const base of ['modules/core/review-fixture', 'wordpress/site/web/app/mu-plugins/agency/modules/core/review-fixture']) {
      for (const name of ['.env', 'private.pem', 'outside']) expect(existsSync(join(out, base, name))).toBe(false);
    }
    expect(existsSync(join(out, 'infrastructure/backup/artifacts/db.sql.gz'))).toBe(false);
    expect(command(out, ['install', '--frozen-lockfile', '--ignore-scripts']).status).toBe(0);
    symlinkSync(source, join(dir, 'alias'), 'dir');
    expect(run(source, ['scaffold', '--config', 'agency.config.json', '--out', join(dir, 'alias/nested')]).status).not.toBe(0);
    expect(existsSync(join(source, 'nested'))).toBe(false);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('client runtime identities are distinct and initial ports request allocation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agency-export-runtime-'));
  try {
    for (const name of ['one', 'two']) expect(run(root, ['scaffold', '--config', 'agency.config.json', '--out', join(dir, name)]).status).toBe(0);
    const a = JSON.parse(readFileSync(join(dir, 'one/config/runtime.json')));
    const b = JSON.parse(readFileSync(join(dir, 'two/config/runtime.json')));
    expect(a.project).not.toBe(b.project);
    expect(a.httpPort).toBe(0);
    expect(a.mailPort).toBe(0);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('runtime allocation preserves unrelated environment contents across reruns', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agency-runtime-env-'));
  try {
    mkdirSync(join(dir, 'config'));
    writeFileSync(join(dir, 'config/runtime.json'), JSON.stringify({project: 'test-env-preservation', httpPort: 0, mailPort: 0, smtpPort: 0}));
    const original = '# User-owned configuration\nCUSTOM_VALUE=synthetic-only\n';
    writeFileSync(join(dir, '.env'), original);
    await runtimeEnvironment(dir, true);
    await runtimeEnvironment(dir, true);
    const env = readFileSync(join(dir, '.env'), 'utf8');
    expect(env.startsWith(original)).toBe(true);
    expect(env.match(/# BEGIN AGENCY LOCAL RUNTIME/g)?.length).toBe(1);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('client palette fragments pass semantic checks without matching template colors', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agency-client-design-'));
  try {
    const out = join(dir, 'client');
    expect(run(root, ['scaffold', '--config', 'agency.config.json', '--out', out]).status).toBe(0);
    const fragment = JSON.parse(readFileSync(join(out, 'packages/design-tokens/generated/theme-json.tokens.json'), 'utf8'));
    fragment.settings.color.palette.find(color => color.slug === 'primary').color = '#663399';
    mkdirSync(join(out, 'context/design'), {recursive: true});
    writeFileSync(join(out, 'context/design/client-tokens.json'), JSON.stringify(fragment));
    const apply = spawnSync('node', ['packages/design-tokens/bin/apply-theme.mjs', '--tokens', 'context/design/client-tokens.json'], {cwd: out, encoding: 'utf8'});
    expect(apply.status).toBe(0);
    expect(spawnSync('node', ['bin/storefront-parity.mjs'], {cwd: out}).status).toBe(0);
    fragment.settings.color.palette = fragment.settings.color.palette.filter(color => color.slug !== 'primary');
    writeFileSync(join(out, 'context/design/client-tokens.json'), JSON.stringify(fragment));
    expect(spawnSync('node', ['bin/storefront-parity.mjs'], {cwd: out}).status).not.toBe(0);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('scaffold refuses populated credential settings before publishing any client', () => {
  if (!existsSync(join(root, 'modules/email/module.json'))) return;
  const dir = mkdtempSync(join(tmpdir(), 'agency-export-credential-'));
  try {
    const config = join(dir, 'client.json');
    writeFileSync(config, JSON.stringify({name:'test-private-config', extends:join(root,'agency.config.json'), include:['email'], settings:{email:{password:'synthetic-private-value'}}}));
    const out = join(dir, 'client');
    const result = run(root, ['scaffold', '--config', config, '--out', out]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('sensitive setting email.password');
    expect(result.stderr).not.toContain('synthetic-private-value');
    expect(existsSync(out)).toBe(false);
  } finally { rmSync(dir, {recursive:true,force:true}); }
});

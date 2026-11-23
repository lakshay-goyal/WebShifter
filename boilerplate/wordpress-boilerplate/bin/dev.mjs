#!/usr/bin/env node
// WordPress, MariaDB, wp-admin, REST and Mailpit share one native runtime.
import { spawnSync } from 'node:child_process';
import { existsSync, watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runtimeEnvironment } from './runtime.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const docker = spawnSync('docker', ['info'], { stdio: 'ignore' });
if (docker.status !== 0) {
  console.error('Start Docker Desktop, then run bun run dev again.');
  process.exit(1);
}
Object.assign(process.env, await runtimeEnvironment(root, true));
const installed = existsSync(new URL('../wordpress/site/vendor/autoload.php', import.meta.url))
  && existsSync(new URL('../wordpress/site/.env', import.meta.url));
if (!installed || process.argv.includes('--setup')) {
  run('bun', ['bin/agency.mjs', 'setup']);
} else {
  run('bun', ['bin/agency.mjs', 'sync']);
  // Reuse the local image on ordinary starts; --setup/--build deliberately rebuild.
  run('docker', ['compose', 'up', '-d', ...(process.argv.includes('--build') ? ['--build'] : [])]);
  const ready = spawnSync('docker', ['compose', 'exec', '-T', 'wordpress', 'wp', 'core', 'is-installed', '--allow-root'], { cwd: root, stdio: 'ignore' });
  if (ready.status !== 0) run('bun', ['bin/agency.mjs', 'setup']);
  run('bash', ['infrastructure/scripts/install-plugins.sh']);
  const seeded = spawnSync('docker', ['compose', 'exec', '-T', 'wordpress', 'wp', 'option', 'get', 'agency_storefront_seed_version', '--allow-root'], { cwd: root, encoding: 'utf8' });
  if (seeded.stdout.trim() !== '2') run('bash', ['infrastructure/scripts/seed-content.sh']);
  run('docker', ['compose', 'up', '-d', '--wait']);
}
const siteUrl = process.env.WP_HOME || 'http://localhost:8080';
console.log(`\nStorefront: ${siteUrl}\nAdmin:      ${siteUrl}/wp/wp-admin/\nREST:       ${siteUrl}/wp-json/agency/v1/health\nMailpit:    http://127.0.0.1:${process.env.AGENCY_MAIL_PORT || 8025}\n\nSource files are mounted live. Stop with bun run dev:stop.\nUse bun run dev --setup to install newly selected plugins and seed pages.`);

let debounce;
const watchers = ['modules', 'agency.config.json'].map(path => watch(new URL('../' + path, import.meta.url), { recursive: path === 'modules' }, () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    const result = spawnSync('bun', ['bin/agency.mjs', 'sync'], { cwd: root, stdio: 'inherit' });
    if (result.status !== 0) console.error('Composition sync failed. Fix the reported error; watching continues.');
  }, 250);
}));
process.on('SIGINT', () => { watchers.forEach(w => w.close()); clearTimeout(debounce); process.exit(0); });

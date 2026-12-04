#!/usr/bin/env node
// Synthetic preview of every Agency Agents dashboard on the local Docker stack. No credentials, no provider calls.
//
//   bun run preview:dashboards            # seed synthetic data and print the admin URLs
//   bun run preview:dashboards -- --clean # remove exactly what the seed created
//
// The stack must already run (`bun run dev`). The seed runs inside the wordpress container through WP-CLI
// (bin/preview-dashboards-seed.php). See docs/plugin-dashboard.md.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node bin/preview-dashboards.mjs [--clean]\nSeeds (or removes) synthetic dashboard data on the running Docker stack and prints the admin URLs.');
  process.exit(0);
}
const mode = args.includes('--clean') ? 'clean' : 'seed';

const running = spawnSync('docker', ['compose', 'ps', '--status', 'running', '--services'], { cwd: root, encoding: 'utf8' });
if (running.status !== 0 || !running.stdout.split('\n').includes('wordpress')) {
  console.error('The wordpress container is not running. Start the stack with `bun run dev`, then retry.');
  process.exit(1);
}

const result = spawnSync(
  'docker',
  ['compose', 'exec', '-T', 'wordpress', 'wp', 'eval-file', '/workspace/bin/preview-dashboards-seed.php', mode, '--allow-root'],
  { cwd: root, encoding: 'utf8' },
);
if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout || 'wp eval-file failed\n');
  process.exit(result.status || 1);
}
const line = result.stdout.trim().split('\n').reverse().find((text) => text.startsWith('{'));
let report;
try {
  report = JSON.parse(line ?? '');
} catch {
  process.stdout.write(result.stdout);
  console.error('Could not read the seed report.');
  process.exit(1);
}
for (const item of report.done ?? []) console.log(`✓ ${item}`);
for (const item of report.skipped ?? []) console.log(`- ${item}`);
if (mode === 'seed') {
  console.log('\nSynthetic preview ready. Sign in as an administrator and open:');
  for (const [label, url] of Object.entries(report.urls ?? {})) console.log(`  ${label.padEnd(36)} ${url}`);
  console.log('\nPremium pages show their "Not configured" state: the preview never connects a Premium service.');
  console.log('Remove the synthetic data with: bun run preview:dashboards -- --clean');
}

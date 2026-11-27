#!/usr/bin/env node
// Install the pinned browser-gate tools (tools.json) into AGENCY_VERIFY_TOOLS (default
// ~/.cache/agency-verify), outside the bun workspace, then the Playwright Chromium build.
//   node packages/verify/install-tools.mjs [--with-deps] [--skip-browser]
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { packageDir, parseArgs, readJson, toolsDir } from './lib/common.mjs';

const args = parseArgs(); const dir = toolsDir(); mkdirSync(dir, { recursive: true });
if (!existsSync(path.join(dir, 'package.json'))) writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'agency-verify-tools', private: true }, null, 2) + '\n');
const { dependencies } = readJson(path.join(packageDir, 'tools.json'));
const specs = Object.entries(dependencies).map(([name, version]) => `${name}@${version}`);
execFileSync('npm', ['install', '--prefix', dir, '--no-audit', '--no-fund', '--save-exact', ...specs], { stdio: 'inherit' });
if (!args['skip-browser']) {
  execFileSync(path.join(dir, 'node_modules', '.bin', 'playwright'), ['install', ...(args['with-deps'] ? ['--with-deps'] : []), 'chromium'], { stdio: 'inherit' });
}
console.log(JSON.stringify({ outcome: 'installed', directory: dir, tools: specs }, null, 2));

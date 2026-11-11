#!/usr/bin/env node
// email-kit — single entry point. Commands are discovered from kit/commands/<name>.mjs.
// Each command module exports `meta` ({ summary, usage, booleans? }) and `async run({ args, argv })`
// returning { code, summary, data, findings }. See kit/CONTRACTS.md.
import { EXIT, listCommands, loadCommand, runCommand } from './lib/cli.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 22)) {
  console.error(`email-kit needs Node.js 22.22 or later (found ${process.versions.node}).`);
  process.exit(EXIT.ENV);
}

const argv = process.argv.slice(2);
const json = argv.includes('--json');
const name = argv[0];

if (!name || name === 'help' || name === '--help') {
  console.log('email-kit — deterministic toolkit (no model calls)\n\nUsage: node kit/cli.mjs <command> [options] [--json]\n\nCommands:');
  for (const c of listCommands()) {
    const mod = await loadCommand(c);
    console.log(`  ${c.padEnd(10)} ${mod?.meta?.summary ?? ''}`);
  }
  console.log('\nExit codes: 0 ok · 1 critical findings · 2 environment problem · 3 usage error');
  process.exit(EXIT.OK);
}

try {
  const res = await runCommand(argv);
  if (json) console.log(JSON.stringify({ command: argv.filter((a) => a !== '--json').join(' '), code: res.code, ...res.data, findings: res.findings, summary: res.summary }, null, 2));
  else if (res.summary.length) (res.code >= EXIT.ENV ? console.error : console.log)(res.summary.join('\n'));
  process.exitCode = res.code;
} catch (err) {
  const code = [EXIT.ENV, EXIT.USAGE].includes(err.code) ? err.code : EXIT.ENV;
  if (json) console.log(JSON.stringify({ command: argv.join(' '), code, error: err.message }, null, 2));
  else console.error(code === EXIT.USAGE ? err.message : `email-kit failed: ${err.stack || err.message}`);
  process.exitCode = code;
}

// setup [--check] [--copy-skills] — verify and prepare the environment. Makes no model calls and touches no store.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { EXIT } from '../lib/cli.mjs';
import { KIT_DIR, WORKSPACE_DIR, SKILLS_DIR } from '../lib/paths.mjs';
import { findPython, chromiumInstalled } from '../lib/env.mjs';

export const meta = {
  summary: 'Check Node, dependencies, Chromium, Python/XlsxWriter and skill links; install what is missing',
  usage: 'setup [--check] [--copy-skills]',
  booleans: ['copy-skills'],
};

const LINKS = ['.claude/skills', '.agents/skills'];

function linkState(rel) {
  const abs = path.join(WORKSPACE_DIR, rel);
  let st;
  try { st = fs.lstatSync(abs); } catch { return 'absent'; }
  if (st.isSymbolicLink()) return fs.existsSync(abs) ? 'symlink' : 'broken';
  return st.isDirectory() ? 'copy' : 'other';
}

function copySkills(abs) {
  fs.rmSync(abs, { recursive: true, force: true });
  fs.cpSync(SKILLS_DIR, abs, { recursive: true });
}

function ensureLink(rel, copy) {
  const abs = path.join(WORKSPACE_DIR, rel);
  const state = linkState(rel);
  if (copy) { copySkills(abs); return 'copy (refreshed)'; }
  if (state === 'symlink') return 'symlink';
  if (state === 'copy') { copySkills(abs); return 'copy (refreshed)'; }
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (state !== 'absent') fs.rmSync(abs, { recursive: true, force: true });
  try { fs.symlinkSync(path.join('..', 'skills'), abs, 'dir'); return 'symlink (created)'; } catch { copySkills(abs); return 'copy (symlinks unavailable)'; }
}

export async function run({ args }) {
  const check = !!args.flags.check;
  const lines = [];
  let hard = false;
  const sh = (cmd, argv, cwd = KIT_DIR) => spawnSync(cmd, argv, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  lines.push(`Node.js ${process.versions.node} — ok (22.22+ required)`);

  let deps = fs.existsSync(path.join(KIT_DIR, 'node_modules', 'mjml')) && fs.existsSync(path.join(KIT_DIR, 'node_modules', 'ajv'));
  if (!deps && !check) { const r = sh('npm', ['ci']); deps = r.status === 0; if (!deps) lines.push(`npm ci failed: ${(r.stderr || '').split('\n')[0]}`); }
  lines.push(`Node dependencies — ${deps ? 'installed (pinned in kit/package-lock.json)' : 'MISSING'}`);
  if (!deps) hard = true;

  let chromium = deps && (await chromiumInstalled());
  if (deps && !chromium && !check) { sh('npx', ['playwright', 'install', 'chromium']); chromium = await chromiumInstalled(); }
  lines.push(`Chromium for Playwright — ${chromium ? 'installed' : 'missing (needed for: snapshot, template preview, token preview image)'}`);

  let py = findPython();
  if (!py && !check) {
    const venv = path.join(KIT_DIR, '.venv');
    if (sh('python3', ['-m', 'venv', venv]).status === 0) sh(path.join(venv, 'bin', 'pip'), ['install', '--quiet', 'xlsxwriter==3.3.*']);
    py = findPython();
  }
  lines.push(`Python with xlsxwriter — ${py ? `${py.python} (xlsxwriter ${py.xlsxwriter})` : 'missing (needed for: workbook build)'}`);

  const hasSkills = fs.existsSync(SKILLS_DIR);
  for (const rel of LINKS) {
    const state = check || !hasSkills ? linkState(rel) : ensureLink(rel, !!args.flags['copy-skills']);
    lines.push(`Skill link ${rel} — ${state}`);
  }
  lines.push('');
  lines.push('Harness notes:');
  lines.push('  Claude Code reads skills from .claude/skills; Codex from .agents/skills. Both point at skills/.');
  lines.push('  If your harness does not list the skills through the link, run: node kit/cli.mjs setup --copy-skills');
  lines.push('  Codex: website analysis needs network access (.codex/config.toml) or run the snapshot command yourself.');
  if (hard) lines.push('', 'Environment is not ready. Run: node kit/cli.mjs setup   (from the workspace root; needs npm and network access)');
  return {
    code: hard ? EXIT.ENV : EXIT.OK, summary: lines,
    data: { node: process.versions.node, dependencies: deps, chromium, python: py, links: Object.fromEntries(LINKS.map((l) => [l, linkState(l)])) },
  };
}

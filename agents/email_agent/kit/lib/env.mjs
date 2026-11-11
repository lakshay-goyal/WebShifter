// Environment probes shared by setup and by commands that need Chromium or Python.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KIT_DIR } from './paths.mjs';
import { EnvError } from './cli.mjs';

/** Path to a Python interpreter that can import xlsxwriter, or null. Prefers the toolkit's own virtual environment. */
export function findPython() {
  const candidates = [path.join(KIT_DIR, '.venv', 'bin', 'python'), path.join(KIT_DIR, '.venv', 'Scripts', 'python.exe'), 'python3', 'python'];
  for (const c of candidates) {
    if (c.includes(path.sep) && !fs.existsSync(c)) continue;
    const r = spawnSync(c, ['-c', 'import xlsxwriter; print(xlsxwriter.__version__)'], { encoding: 'utf8' });
    if (r.status === 0) return { python: c, xlsxwriter: r.stdout.trim() };
  }
  return null;
}

export function requirePython() {
  const p = findPython();
  if (!p) throw new EnvError('Python 3 with the xlsxwriter package was not found.', 'node kit/cli.mjs setup   (or: python3 -m venv kit/.venv && kit/.venv/bin/pip install "xlsxwriter==3.3.*")');
  return p;
}

/** Whether Playwright's Chromium binary is installed (does not launch it). */
export async function chromiumInstalled() {
  try {
    const { chromium } = await import('playwright');
    return fs.existsSync(chromium.executablePath());
  } catch { return false; }
}

/** Launch headless Chromium or throw an EnvError naming the fix. */
export async function launchChromium(options = {}) {
  let chromium;
  try { ({ chromium } = await import('playwright')); } catch { throw new EnvError('The playwright package is not installed.', 'node kit/cli.mjs setup'); }
  try { return await chromium.launch({ headless: true, ...options }); } catch (err) {
    throw new EnvError(`Headless Chromium could not launch: ${String(err.message).split('\n')[0]}`, 'node kit/cli.mjs setup   (downloads Chromium; see skills/website-analyzer/references/browser-fallbacks.md if it cannot run in this sandbox)');
  }
}

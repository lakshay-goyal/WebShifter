// Shared CLI plumbing: errors, argument parsing, command loading and in-process invocation.
// Exit codes (blueprint §1.5): 0 success, 1 completed with critical findings, 2 environment problem, 3 usage error.
import fs from 'node:fs';
import path from 'node:path';
import { KIT_DIR } from './paths.mjs';

export const EXIT = { OK: 0, FINDINGS: 1, ENV: 2, USAGE: 3 };

export class UsageError extends Error {
  constructor(message) { super(message); this.code = EXIT.USAGE; }
}
export class EnvError extends Error {
  /** @param {string} message what is missing  @param {string} [fix] command that fixes it */
  constructor(message, fix) { super(message); this.code = EXIT.ENV; this.fix = fix; }
}

const GLOBAL_BOOLEANS = new Set(['json', 'help', 'all', 'check', 'failed', 'force', 'quiet']);

/** Parse argv into { _: positionals, flags }. `--k v`, `--k=v`, and boolean `--k` are accepted. */
export function parseArgs(argv, booleans = []) {
  const bools = new Set([...GLOBAL_BOOLEANS, ...booleans]);
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--') || a === '--') { out._.push(a); continue; }
    const eq = a.indexOf('=');
    if (eq > 0) { out.flags[a.slice(2, eq)] = a.slice(eq + 1); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (bools.has(key) || next === undefined || next.startsWith('--')) out.flags[key] = true;
    else { out.flags[key] = next; i++; }
  }
  return out;
}

export function listCommands() {
  const dir = path.join(KIT_DIR, 'commands');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort();
}

export async function loadCommand(name) {
  if (!/^[a-z][a-z-]*$/.test(name || '')) return null;
  const file = path.join(KIT_DIR, 'commands', `${name}.mjs`);
  if (!fs.existsSync(file)) return null;
  return import(file);
}

/**
 * Run a toolkit command in-process. Never prints, never exits.
 * @param {string[]} argv e.g. ['validate', 'workflows', '--store', 'acme']
 * @returns {Promise<{code:number, summary:string[], data:object, findings:object[]}>}
 */
export async function runCommand(argv) {
  const [name, ...rest] = argv;
  const mod = await loadCommand(name);
  if (!mod) throw new UsageError(`Unknown command "${name}". Available: ${listCommands().join(', ')}`);
  const args = parseArgs(rest, mod.meta?.booleans || []);
  try {
    const res = (await mod.run({ args, argv: rest })) || {};
    return {
      code: res.code ?? EXIT.OK,
      summary: [].concat(res.summary ?? []),
      data: res.data ?? {},
      findings: res.findings ?? [],
    };
  } catch (err) {
    if (err instanceof UsageError || err instanceof EnvError) {
      const summary = [err.message];
      if (err.fix) summary.push(`Fix: ${err.fix}`);
      if (err instanceof UsageError && mod.meta?.usage) summary.push(`Usage: ${[].concat(mod.meta.usage).join('\n       ')}`);
      return { code: err.code, summary, data: { error: err.message, fix: err.fix }, findings: [] };
    }
    throw err;
  }
}

/** Required string flag. */
export function need(args, flag) {
  const v = args.flags[flag];
  if (v === undefined || v === true || v === '') throw new UsageError(`Missing required option --${flag}`);
  return String(v);
}

/** Comma-separated list flag → array (or null when absent). */
export function listFlag(args, flag) {
  const v = args.flags[flag];
  if (v === undefined || v === true) return null;
  return String(v).split(',').map((s) => s.trim()).filter(Boolean);
}

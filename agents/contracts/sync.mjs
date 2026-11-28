#!/usr/bin/env node
// Vendor agents/contracts/** byte-identically into each boilerplate.
//   node agents/contracts/sync.mjs           copy (and delete vendored files that no longer exist here)
//   node agents/contracts/sync.mjs --check   exit 1 on any drift, change nothing
// Every subfolder (email/, whatsapp/, telemetry/, …) is copied generically. This script itself is not vendored.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(SOURCE, '..', '..');
export const TARGETS = [
  path.join(REPO, 'boilerplate', 'shopify-boilerplate', 'contracts', 'agency'),
  path.join(REPO, 'boilerplate', 'wordpress-boilerplate', 'contracts', 'agency'),
];
const EXCLUDE = new Set(['sync.mjs', 'node_modules', '.DS_Store']);

export function listFiles(root, rel = '') {
  if (!fs.existsSync(path.join(root, rel))) return [];
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    if (EXCLUDE.has(entry.name)) continue;
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listFiles(root, child));
    else if (entry.isFile()) out.push(child);
  }
  return out.sort();
}

/** Differences between the canonical folder and one vendored copy. */
export function drift(source, target) {
  const want = listFiles(source);
  const have = new Set(listFiles(target));
  const problems = [];
  for (const rel of want) {
    if (!have.has(rel)) problems.push({ kind: 'missing', rel });
    else if (!fs.readFileSync(path.join(source, rel)).equals(fs.readFileSync(path.join(target, rel)))) problems.push({ kind: 'changed', rel });
    have.delete(rel);
  }
  for (const rel of have) problems.push({ kind: 'extra', rel });
  return problems;
}

export function sync(source, target) {
  const problems = drift(source, target);
  for (const p of problems) {
    const dest = path.join(target, p.rel);
    if (p.kind === 'extra') fs.rmSync(dest);
    else {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(source, p.rel), dest);
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let failed = false;
  for (const target of TARGETS) {
    const label = path.relative(REPO, target);
    const problems = check ? drift(SOURCE, target) : sync(SOURCE, target);
    if (!problems.length) console.log(`${label}: in sync`);
    for (const p of problems) console.log(`${label}: ${check ? 'drift' : 'synced'} ${p.kind} ${p.rel}`);
    if (check && problems.length) failed = true;
  }
  if (failed) {
    console.error('Vendored contracts drifted. Run: node agents/contracts/sync.mjs');
    process.exit(1);
  }
}

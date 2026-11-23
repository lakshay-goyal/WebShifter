// init <store_id> --url <url> — create outputs/<store_id>/ and an empty manifest.
import fs from 'node:fs';
import { EXIT, UsageError, need } from '../lib/cli.mjs';
import { storeDir, STORE_ID_RE } from '../lib/paths.mjs';
import { manifestPath, newManifest, saveManifest } from '../lib/manifest.mjs';

export const meta = { summary: 'Create the output directory and an empty manifest for a store', usage: 'init <store_id> --url <url>' };

export async function run({ args }) {
  const store = args._[0];
  if (!store || !STORE_ID_RE.test(store)) throw new UsageError('Give a store id made of lowercase letters, digits and hyphens (for example: northwind-coffee).');
  const url = need(args, 'url');
  let parsed;
  try { parsed = new URL(url); } catch { throw new UsageError(`Not a valid URL: ${url}`); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new UsageError('The store URL must start with http:// or https://');
  if (fs.existsSync(manifestPath(store))) {
    return { code: EXIT.OK, summary: [`Store ${store} already exists at ${storeDir(store)}; nothing changed. Use "manifest plan" to continue it.`], data: { store, created: false } };
  }
  fs.mkdirSync(storeDir(store), { recursive: true });
  saveManifest(store, newManifest(store, parsed.href));
  return { code: EXIT.OK, summary: [`Created ${storeDir(store)} with an empty manifest.`], data: { store, created: true, dir: storeDir(store) } };
}

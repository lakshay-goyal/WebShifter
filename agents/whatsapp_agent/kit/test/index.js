// Entry for `node --test test/` (Node 24 resolves a directory argument to its index file).
// `npm test` runs test/*.test.mjs directly; this file just loads the same suites.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
for (const file of readdirSync(here).filter(f => f.endsWith('.test.mjs')).sort()) await import(new URL(file, import.meta.url));

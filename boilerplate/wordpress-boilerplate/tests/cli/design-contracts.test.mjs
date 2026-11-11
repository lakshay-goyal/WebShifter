import { test, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

test('strict component check rejects missing or unconsumed customization hooks', () => {
  const source = resolve(import.meta.dir, '../..');
  const root = mkdtempSync(join(tmpdir(), 'agency-design-contract-'));
  try {
    mkdirSync(join(root, 'bin'));
    cpSync(join(source, 'bin/components.mjs'), join(root, 'bin/components.mjs'));
    cpSync(join(source, 'modules/components'), join(root, 'modules/components'), { recursive: true });
    const path = join(root, 'modules/components/components/hero/component.json');
    const original = JSON.parse(readFileSync(path, 'utf8'));
    for (const customization of [[], [{ variable:'--agency-ui-hero-nonexistent', default:'1rem', affects:'must have an actual CSS consumer' }]]) {
      writeFileSync(path, JSON.stringify({ ...original, customization }));
      const result = spawnSync(process.execPath, [join(root, 'bin/components.mjs'), 'check', '--strict'], {encoding:'utf8'});
      expect(result.status).toBe(1);
      expect(result.stderr + result.stdout).toMatch(/customization/);
    }
    writeFileSync(path, JSON.stringify(original));
    expect(spawnSync(process.execPath, [join(root, 'bin/components.mjs'), 'check', '--strict']).status).toBe(0);
  } finally { rmSync(root, {recursive:true,force:true}); }
});

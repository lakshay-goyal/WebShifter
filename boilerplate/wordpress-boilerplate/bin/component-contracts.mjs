import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => JSON.parse(readFileSync(resolve(root, relative), 'utf8'));
const contract = read('modules/components/contracts/commerce-ui.json');
const hero = read('modules/components/components/hero/component.json');
for (const [name, values] of Object.entries({ variant: contract.hero.layouts, tone: [...contract.hero.tones, ...Object.keys(contract.hero.wordpress_legacy_tones)], titleAs: contract.hero.heading_elements, mediaPosition: contract.hero.media_positions })) {
  assert.deepEqual([...hero.props.find(p => p.name === name).values].sort(), [...values].sort(), `${name} contract drift`);
}
for (const mapping of Object.values(contract.hero.slots)) {
  for (const slot of [mapping.wordpress].flat()) assert(hero.slots[slot], `Missing native slot: ${slot}`);
}
const peer = resolve(root, '../shopify/packages/components/contracts/commerce-ui.json');
if (existsSync(peer)) assert.deepEqual(JSON.parse(readFileSync(peer, 'utf8')), contract, 'Cross-platform intent contract drift');
const grid = read('modules/components/components/product-grid/component.json');
const count = grid.props.find(p => p.name === 'loadingCount');
assert.equal(count.min, contract.product_grid.loading_count.min);
assert.equal(count.max, contract.product_grid.loading_count.max);
console.log('Canonical Hero options/slots, legacy compatibility and ProductGrid bounds passed.');

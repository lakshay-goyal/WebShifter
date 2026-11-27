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
for (const [family, definition] of Object.entries(contract.families)) {
  const manifest = read(`modules/components/components/${definition.wordpress_component}/component.json`);
  const prop = manifest.props.find(entry => entry.name === 'variant');
  assert(prop, `Missing variant contract for ${family}`);
  const aliases = definition.wordpress_aliases || {};
  const expected = definition.variants.map(value => aliases[value] || value);
  assert.deepEqual([...prop.values].sort(), expected.sort(), `${family} native variant drift`);
  if (definition.state_precedence) {
    const state = manifest.props.find(entry => entry.name === 'state');
    assert(state, `Missing request-state contract for ${family}`);
    assert.deepEqual([...state.values].sort(), [...definition.state_precedence].sort(), `${family} state drift`);
  }
}
const recipes = read('modules/components/contracts/composition-recipes.json');
for (const recipe of recipes.recipes) {
  const ids = new Set();
  for (const section of recipe.sections) {
    assert(!ids.has(section.id), `${recipe.id} repeats section ID ${section.id}`);
    ids.add(section.id);
    const definition = section.family === 'product_grid' ? null : contract.families[section.family];
    const aliases = definition?.wordpress_aliases || (section.family === 'product_grid' ? { rail: 'carousel' } : {});
    const nativeVariant = aliases[section.variant] || section.variant;
    if (section.family === 'hero') {
      assert(contract.hero.layouts.includes(nativeVariant), `${recipe.id}/${section.id} has invalid hero variant`);
    } else {
      const component = section.family === 'product_grid' ? 'product-grid' : definition?.wordpress_component;
      assert(component, `${recipe.id}/${section.id} has unknown family`);
      const manifest = read(`modules/components/components/${component}/component.json`);
      assert(manifest.props.find(prop => prop.name === 'variant')?.values.includes(nativeVariant), `${recipe.id}/${section.id} has unsupported native variant`);
    }
  }
}
// The Shopify twin lives beside this repo in the agency monorepo: boilerplate/shopify-boilerplate.
// A missing peer FAILS in CI only inside the monorepo layout (boilerplate/create-client.sh beside this
// repo); a standalone boilerplate checkout, scaffolded clients and local runs warn. Override with
// PEER_BOILERPLATE_DIR, or DESIGN_SYSTEM_PARITY=optional|required.
const peerRoot = process.env.PEER_BOILERPLATE_DIR ?? resolve(root, '../shopify-boilerplate');
const peer = resolve(peerRoot, 'packages/components/contracts/commerce-ui.json');
const peerRecipes = resolve(peerRoot, 'packages/components/contracts/composition-recipes.json');
const parityMode = process.env.DESIGN_SYSTEM_PARITY;
const inMonorepo = existsSync(resolve(root, '../create-client.sh'));
const peerRequired = parityMode === 'required' || (parityMode !== 'optional' && process.env.CI === 'true' && inMonorepo && !existsSync(resolve(root, 'CLIENT.md')));
if (existsSync(peer) && existsSync(peerRecipes)) {
  assert.deepEqual(JSON.parse(readFileSync(peerRecipes, 'utf8')), recipes, 'Cross-platform composition recipe drift');
  assert.deepEqual(JSON.parse(readFileSync(peer, 'utf8')), contract, 'Cross-platform intent contract drift');
  console.log(`Cross-platform contracts match ${peerRoot}.`);
} else if (peerRequired) {
  throw new Error(`Shopify peer contracts not found under ${peerRoot} (CI=true in the agency monorepo). Set PEER_BOILERPLATE_DIR or DESIGN_SYSTEM_PARITY=optional.`);
} else {
  console.warn(`warning: Shopify peer contracts not found under ${peerRoot}; cross-platform drift check skipped.`);
}
const grid = read('modules/components/components/product-grid/component.json');
const count = grid.props.find(p => p.name === 'loadingCount');
assert.equal(count.min, contract.product_grid.loading_count.min);
assert.equal(count.max, contract.product_grid.loading_count.max);
console.log('Canonical Hero options/slots, legacy compatibility and ProductGrid bounds passed.');

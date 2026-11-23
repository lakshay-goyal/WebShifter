#!/usr/bin/env node
// Offline contract check. An optional Shopify path only reads the reference.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => JSON.parse(readFileSync(join(root, p), 'utf8'));
const reference = read('config/storefront-parity.json');
const tokens = read('packages/design-tokens/tokens.json');
assert.deepEqual(Object.keys(tokens.color).sort(), Object.keys(reference.colors).sort(), 'Semantic color token names changed');
assert.deepEqual(Object.keys(tokens.radius).sort(), Object.keys(reference.radius).sort(), 'Semantic radius token names changed');
if (process.argv.includes('--template-reference')) {
  for (const [key, color] of Object.entries(reference.colors)) assert.equal(tokens.color[key], color, `Template color drift: ${key}`);
  assert.deepEqual(tokens.radius, reference.radius, 'Template corner radius drift');
}
const theme = read('wordpress/themes/agency-block-theme/theme.json');
const fragment = existsSync(join(root, 'config/design-source.json')) ? read('config/design-source.json').tokens_fragment : 'packages/design-tokens/generated/theme-json.tokens.json';
assert(typeof fragment === 'string' && !fragment.startsWith('/') && !fragment.split('/').includes('..'), 'Design source must be repository-relative');
const generated = read(fragment);
for (const slug of Object.keys(reference.colors)) assert(generated.settings?.color?.palette?.some(color => color.slug === slug), `Missing semantic client color: ${slug}`);
assert.deepEqual(theme.settings.color.palette, generated.settings.color.palette, 'Regenerate/apply theme tokens');
const sectionRegistry = readFileSync(join(root, 'wordpress/themes/agency-block-theme/inc/storefront.php'), 'utf8');
for (const section of reference.sections) assert(sectionRegistry.includes(`'${section}' =>`), `Missing storefront section: ${section}`);
for (const id of reference.layouts) assert(existsSync(join(root, 'modules/components/components', id, 'component.json')), `Missing layout: ${id}`);
for (const id of reference.templates || []) assert(existsSync(join(root, 'wordpress/themes/agency-block-theme/templates', id + '.html')), `Missing commerce template: ${id}`);
for (const [name, equivalent] of Object.entries(reference.componentEquivalents || {})) {
  const path = equivalent.component ? `modules/components/components/${equivalent.component}/component.json` : `modules/${equivalent.module}/module.json`;
  assert(existsSync(join(root, path)), `Missing Shopify component counterpart: ${name}`);
}
const commerceSelected = read('agency.config.json').modules?.includes('commerce');
if (commerceSelected || existsSync(join(root, 'modules/commerce'))) {
  for (const cls of reference.commerceClasses) assert(existsSync(join(root, 'modules/commerce/lib', cls + '.php')), `Missing commerce class: ${cls}`);
}
for (const page of ['cart', 'checkout']) {
  const html = readFileSync(join(root, `wordpress/themes/agency-block-theme/templates/page-${page}.html`), 'utf8');
  assert(html.includes('wp:post-content'), `Native ${page} must render assigned page content`);
}
const referencePath = process.argv.slice(2).find(arg => !arg.startsWith('--'));
if (referencePath) {
  const source = resolve(referencePath);
  for (const [path, hash] of Object.entries(reference.sourceSha256)) {
    const current = createHash('sha256').update(readFileSync(join(source, path))).digest('hex');
    assert.equal(current, hash, `Shopify reference changed: ${path}. Review parity before updating the snapshot.`);
  }
}
const count = readdirSync(join(root, 'modules/components/components')).length;
console.log(`Parity contract passed: ${reference.sections.length} Shopify section counterparts, ${reference.layouts.length} layouts, ${count} native components, ${commerceSelected || existsSync(join(root, 'modules/commerce')) ? reference.commerceClasses.length : 0} installed commerce classes. This checks contracts and tokens; it does not assert pixel-identical rendering.`);

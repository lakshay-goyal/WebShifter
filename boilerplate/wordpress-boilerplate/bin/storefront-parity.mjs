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
// Default token baseline vs design_system. config/storefront-parity.json colors/radius are the
// agency default baseline; client palettes are fragments applied on top (context/design/client-tokens.json
// via design-source.json) and are never compared with the design system.
const designSystemDir = process.env.DESIGN_SYSTEM_DIR ?? resolve(root, '../../design_system');
const resolvedTokens = join(designSystemDir, 'tokens/resolved-design-tokens.generated.json');
const parityMode = process.env.DESIGN_SYSTEM_PARITY;
// Required in CI only inside the agency monorepo (boilerplate/create-client.sh beside this repo). A
// standalone boilerplate checkout (its own .github/workflows/validate.yml) has no design_system/ sibling.
const inMonorepo = existsSync(resolve(root, '../create-client.sh'));
const designSystemRequired = parityMode === 'required' || (parityMode !== 'optional' && process.env.CI === 'true' && inMonorepo && !existsSync(join(root, 'CLIENT.md')));
const DS_COLORS = { base: 'surface', contrast: 'text', primary: 'action', 'primary-hover': 'action-hover', secondary: 'surface-subtle', tertiary: 'rating-star', muted: 'text-muted', surface: 'canvas', border: 'border', 'border-strong': 'border-strong', success: 'success', danger: 'danger' };
const DS_RADIUS = { sm: 'radius.small', md: 'radius.medium', lg: 'radius.large', pill: 'radius.pill' };
const rgbOf = value => {
  const hex = String(value).trim().toLowerCase().match(/^#([0-9a-f]{6})$/);
  if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16)).join(' ');
  const rgb = String(value).match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  return rgb ? rgb.slice(1, 4).map(n => Math.round(Number(n))).join(' ') : String(value);
};
const px = value => { const m = String(value).trim().match(/^(-?[\d.]+)(px|rem)$/); return m ? Number(m[1]) * (m[2] === 'rem' ? 16 : 1) : NaN; };
let designSystemNote = 'design system not checked';
if (existsSync(resolvedTokens)) {
  const ds = JSON.parse(readFileSync(resolvedTokens, 'utf8'))['agency-default-light'];
  assert(ds, 'agency-default-light missing from design_system resolved tokens');
  const drift = [];
  for (const [slug, role] of Object.entries(DS_COLORS)) {
    const expected = ds['semantic.color.' + role];
    if (reference.colors[slug] !== undefined && expected !== undefined && rgbOf(reference.colors[slug]) !== rgbOf(expected)) drift.push(`color ${slug}: baseline ${reference.colors[slug]} vs design system ${role} ${expected}`);
  }
  for (const [slug, role] of Object.entries(DS_RADIUS)) {
    const a = px(reference.radius[slug]), b = px(ds[role]);
    // Pill radii are "fully rounded" on both sides; any value >= 100px is equivalent.
    if (!(a === b || (a >= 100 && b >= 100))) drift.push(`radius ${slug}: baseline ${reference.radius[slug]} vs design system ${role} ${ds[role]}`);
  }
  assert.equal(drift.length, 0, 'Default token baseline (config/storefront-parity.json) drifted from design_system agency-default-light:\n  ' + drift.join('\n  ') + '\nReview the design-system release and update the baseline and packages/design-tokens defaults; client palettes stay in their fragment.');
  designSystemNote = `default baseline matches design_system agency-default-light (${Object.keys(DS_COLORS).length} colors, ${Object.keys(DS_RADIUS).length} radii)`;
} else if (designSystemRequired) {
  throw new Error(`Design system not found at ${designSystemDir} (CI=true in the agency monorepo). Check out design_system/ beside boilerplate/, set DESIGN_SYSTEM_DIR, or set DESIGN_SYSTEM_PARITY=optional for a deliberate standalone build.`);
} else {
  console.warn(`warning: design system not found at ${designSystemDir}; skipped default-baseline vs design-system check.`);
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
console.log(`Parity contract passed: ${reference.sections.length} Shopify section counterparts, ${reference.layouts.length} layouts, ${count} native components, ${commerceSelected || existsSync(join(root, 'modules/commerce')) ? reference.commerceClasses.length : 0} installed commerce classes. This checks contracts and tokens; it does not assert pixel-identical rendering. Design system: ${designSystemNote}.`);

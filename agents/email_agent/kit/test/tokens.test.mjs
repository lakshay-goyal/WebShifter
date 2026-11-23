// Track A — tokens commands and `validate tokens` rules. Covers DS-2, DS-3, DS-4 (blueprint §3.3) at the command
// level, the logo recovery path, the theme/preview generator and the default token set.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, approveFixture, FIXTURES, KIT } from './helpers.mjs';
import { validateFile } from '../lib/schema.mjs';
import { hashFile } from '../lib/hash.mjs';
import { renderTheme } from '../lib/theme.mjs';
import { imageFileInfo, imageInfo } from '../lib/tokens-image.mjs';
import { convertColour, contrast, adjustForContrast, ratioOf, walkTokens, traceOf, getToken, contrastPairs } from '../lib/tokens.mjs';

const EMAIL = 'design/email.tokens.json';
const BRAND = 'design/brand.tokens.json';
const DEFAULTS = path.join(KIT, '..', 'skills', 'design-system-extractor', 'assets', 'default-email-tokens.json');
const critical = (r) => r.json.findings.filter((f) => f.severity === 'critical');
const criticalChecks = (r) => [...new Set(critical(r).map((f) => f.check))].sort();
const check = (s) => s.cli('tokens', 'check', '--store', s.store, '--json');
/** Edit the fixture's email tokens, run `tokens check`, return the result. */
function withTokens(mutate, file = EMAIL) {
  const s = makeStore();
  const doc = s.readJson(file);
  mutate(doc, s);
  s.writeJson(file, doc);
  const r = check(s);
  s.cleanup();
  return r;
}

test('tokens convert: any CSS colour → 6-digit sRGB hex', () => {
  const s = makeStore({ fixture: null, init: false });
  const hex = (...args) => s.cli('tokens', 'convert', ...args, '--json');
  const cases = {
    '#1E3A8A': '#1e3a8a', '#abc': '#aabbcc', 'rgb(30, 58, 138)': '#1e3a8a', 'rgb(30 58 138)': '#1e3a8a', 'hsl(210 50% 40%)': '#336699',
    rebeccapurple: '#663399', '30, 58, 138': '#1e3a8a', 'oklch(62% 0.19 255)': '#1d84f5', 'oklch(0.55 0.15 40)': convertColour('oklch(0.55 0.15 40)').hex,
    'color-mix(in srgb, red 50%, blue)': '#800080', 'color-mix(in srgb, #1e3a8a 70%, white)': '#6275ad', 'color(display-p3 1 0 0)': convertColour('color(display-p3 1 0 0)').hex,
  };
  for (const [input, expected] of Object.entries(cases)) {
    const r = hex(input);
    assert.equal(r.code, 0, `${input}: ${r.stdout}${r.stderr}`);
    assert.equal(r.json.hex, expected, input);
    assert.match(r.json.hex, /^#[0-9a-f]{6}$/);
    assert.deepEqual(r.json.dtcg, { colorSpace: 'srgb', components: r.json.components, hex: r.json.hex });
  }
  // translucent colours need their background; nothing is guessed
  const alpha = hex('rgba(31, 41, 55, 0.04)');
  assert.equal(alpha.code, 3);
  assert.match(alpha.json.error, /--on/);
  const flat = hex('rgba(31, 41, 55, 0.04)', '--on', '#ffffff');
  assert.deepEqual([flat.code, flat.json.hex, flat.json.flattened_on], [0, '#f6f6f7', '#ffffff']);
  assert.equal(hex('rgb(0 0 0 / 50%)', '--on', 'white').json.hex, '#808080');
  assert.equal(hex('color-mix(in srgb, black 25%, transparent)', '--on', '#ffffff').json.hex, '#bfbfbf');
  // out-of-gamut colours are mapped and say so
  const wide = hex('oklch(0.7 0.4 150)');
  assert.equal(wide.code, 0);
  assert.match(wide.json.notes.join(' '), /gamut/);
  // not a static colour → usage error, never a guess
  for (const bad of ['var(--color-button)', 'linear-gradient(red, blue)', 'currentcolor', 'not-a-colour']) assert.equal(hex(bad).code, 3, bad);
  assert.equal(s.cli('tokens', 'convert').code, 3);
  assert.equal(s.cli('tokens', 'frobnicate').code, 3);
  s.cleanup();
});

test('tokens contrast: WCAG ratio, which thresholds pass, and the nearest passing colour', () => {
  const s = makeStore({ fixture: null, init: false });
  const run = (...args) => s.cli('tokens', 'contrast', ...args, '--json');
  const bw = run('#000000', '#ffffff');
  assert.deepEqual([bw.code, bw.json.ratio, bw.json.passes], [0, 21, { body_text_4_5: true, large_text_or_boundary_3: true }]);
  assert.deepEqual(run('#767676', '#ffffff').json.passes, { body_text_4_5: true, large_text_or_boundary_3: true });
  const near = run('#777777', '#ffffff'); // 4.48: below 4.5, and must not round up to a pass
  assert.equal(near.json.ratio, 4.47);
  assert.deepEqual(near.json.passes, { body_text_4_5: false, large_text_or_boundary_3: true });
  assert.deepEqual(run('#aaaaaa', '#ffffff').json.passes, { body_text_4_5: false, large_text_or_boundary_3: false });
  assert.match(s.cli('tokens', 'contrast', '#777777', '#ffffff').stdout, /4\.5:1 body text: FAIL\n.*3:1 large text.*button boundaries: pass/);
  // --min turns it into a check
  assert.equal(run('#9ca3af', '#ffffff', '--min', '4.5').code, 1);
  assert.equal(run('#9ca3af', '#ffffff', '--min', '2').code, 0);
  assert.equal(run('#1f2937', '#ffffff', '--min', '4.5').code, 0);
  // translucent text is flattened against its background
  assert.equal(run('rgba(31, 41, 55, 0.85)', '#ffffff').json.foreground, convertColour('rgba(31, 41, 55, 0.85)', { on: '#ffffff' }).hex);
  assert.equal(run('#000').code, 3);
  assert.equal(run('#000', '#fff', '--min', 'lots').code, 3);

  // DS-4 at the command level: a low-contrast brand pair → adjusted pair passes, original reported
  const low = run('#9ca3af', '#ffffff', '--min', '4.5');
  const adj = low.json.adjustment;
  assert.deepEqual([adj.changed, adj.which, adj.original, adj.direction], [true, 'text', '#9ca3af', 'darker']);
  assert.equal(adj.original_ratio, 2.53);
  assert.ok(ratioOf(adj.adjusted, '#ffffff') >= 4.5 && adj.adjusted_ratio >= 4.5);
  assert.ok(ratioOf(adj.adjusted, '#ffffff') < 5.2, 'a small step, not a jump to black');
  assert.equal(run(adj.adjusted, '#ffffff', '--min', '4.5').code, 0);
  // button text on a brand fill: adjust the fill instead
  const fill = run('#ffffff', '#f59e0b', '--min', '4.5', '--adjust', 'background').json.adjustment;
  assert.deepEqual([fill.which, fill.original], ['background', '#f59e0b']);
  assert.ok(ratioOf('#ffffff', fill.adjusted) >= 4.5);
  // on a dark surface the text is lightened
  assert.equal(adjustForContrast('#374151', '#111827').direction, 'lighter');
  assert.equal(adjustForContrast('#111827', '#ffffff').changed, false);
  assert.equal(contrast('#fff', '#000').exact, 21);
  s.cleanup();
});

test('the Wave 0 fixture tokens pass: tokens check and validate tokens agree, zero critical', () => {
  const s = makeStore();
  const a = check(s);
  const b = s.cli('validate', 'tokens', '--store', s.store, '--json');
  assert.equal(a.code, 0, a.stdout);
  assert.deepEqual(critical(a), []);
  assert.deepEqual(a.json.findings, b.json.findings);
  // every recorded ratio in the fixture is the computed one
  const t = s.readJson(EMAIL);
  for (const p of contrastPairs(t)) {
    const rec = traceOf(getToken(t, p.text)).contrast;
    assert.ok(Math.abs(rec.ratio - ratioOf(getToken(t, p.text).$value, getToken(t, p.background).$value)) <= 0.011, p.text);
  }
  s.cleanup();
  const empty = makeStore({ fixture: null });
  assert.deepEqual(criticalChecks(check(empty)), ['TOK-00']);
  empty.cleanup();
});

test('DS-2: oklch() colours and rem sizes are rejected until converted to hex and px', () => {
  const oklch = withTokens((t) => { t.color.text.link.$value = 'oklch(0.38 0.14 265)'; });
  assert.equal(oklch.code, 1);
  assert.ok(critical(oklch).some((f) => f.location.startsWith('/color/text/link')));
  const rem = withTokens((t) => { t.size.body.$value = { value: 1, unit: 'rem' }; });
  assert.equal(rem.code, 1);
  assert.ok(critical(rem).some((f) => f.location.startsWith('/size/body')));
  for (const bad of ['var(--color-button)', '{color.action.primary}', 'rgb(30, 58, 138)', '#1E3A8A', '#fff']) {
    assert.equal(withTokens((t) => { t.color.action.primary.fill.$value = bad; }).code, 1, bad);
  }
  assert.ok(criticalChecks(withTokens((t) => { t.font.body.$value = ['var(--font-body-family)', 'Arial', 'sans-serif']; })).includes('TOK-01'));
  // converted through the toolkit, with the transform recorded → passes
  const hex = convertColour('oklch(0.38 0.14 265)').hex;
  const ok = withTokens((t) => {
    const x = t.color.text.link;
    x.$value = hex;
    x.$extensions['dev.emailkit'].transform = 'oklch(0.38 0.14 265) → hex';
    x.$extensions['dev.emailkit'].contrast = { against: 'color.surface.content', ratio: contrast(hex, t.color.surface.content.$value).ratio, required: 4.5 };
    t.size.body.$extensions['dev.emailkit'].transform = '1rem → 16px at the desktop snapshot';
  });
  assert.equal(ok.code, 0, ok.stdout);
  // derivation limits
  assert.deepEqual(criticalChecks(withTokens((t) => { t.size.body.$value.value = 12; })), ['TOK-02']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.radius.button.$value.value = 40; })), ['TOK-02']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.space.md.$value.value = 15; })), ['TOK-02']);
});

test('DS-3: a font stack holds the web font, at least one system font and a generic family', () => {
  const s = makeStore();
  const t = s.readJson(EMAIL);
  assert.deepEqual(t.font.heading.$value, ['Fraunces', 'Georgia', 'Times New Roman', 'serif']);
  s.cleanup();
  assert.deepEqual(criticalChecks(withTokens((t2) => { t2.font.heading.$value = ['Fraunces', 'serif']; })), ['TOK-04'], 'no system font');
  assert.deepEqual(criticalChecks(withTokens((t2) => { t2.font.heading.$value = ['Fraunces', 'Georgia']; })), ['TOK-04'], 'no generic family');
  assert.deepEqual(criticalChecks(withTokens((t2) => { t2.font.body.$value = ['Inter', 'Some Other Webfont', 'sans-serif']; })), ['TOK-04']);
  assert.equal(withTokens((t2) => { t2.font.body.$value = ['Inter', 'Arial', 'sans-serif']; }).code, 0);
  assert.equal(withTokens((t2) => { t2.font.body.$value = ['Courier New', 'monospace']; }).code, 0, 'a system font may lead the stack');
});

test('DS-4: a low-contrast pair fails; the adjusted pair passes with the original recorded', () => {
  // a record that overstates the ratio is caught by re-computation
  const lie = withTokens((t) => { t.color.text.muted.$value = '#9ca3af'; });
  assert.deepEqual(criticalChecks(lie), ['TOK-06']);
  assert.ok(critical(lie).some((f) => /does not match the computed ratio/.test(f.message)));
  // a truthful record still fails the threshold, and the fix names the command
  const low = withTokens((t) => { t.color.text.muted.$value = '#9ca3af'; t.color.text.muted.$extensions['dev.emailkit'].contrast.ratio = 2.53; });
  assert.deepEqual(criticalChecks(low), ['TOK-06']);
  assert.match(critical(low)[0].recommended_fix, /tokens contrast #9ca3af #ffffff --min 4\.5/);
  // a threshold lowered to make it pass is caught too
  assert.deepEqual(criticalChecks(withTokens((t) => { const x = t.color.text.muted; x.$value = '#9ca3af'; x.$extensions['dev.emailkit'].contrast = { against: 'color.surface.content', ratio: 2.53, required: 2 }; })), ['TOK-06']);
  // adjusted with the toolkit, original kept
  const adj = adjustForContrast('#9ca3af', '#ffffff', { min: 4.5 });
  const fixed = withTokens((t) => {
    const x = t.color.text.muted;
    x.$value = adj.adjusted;
    Object.assign(x.$extensions['dev.emailkit'], { original: adj.original, transform: `darkened for contrast: ${adj.original} (${adj.original_ratio}:1) → ${adj.adjusted} (${adj.adjusted_ratio}:1)`, contrast: { against: 'color.surface.content', ratio: adj.adjusted_ratio, required: 4.5 } });
  });
  assert.equal(fixed.code, 0, fixed.stdout);
  assert.deepEqual(critical(fixed), []);
  // the dark palette is held to the same thresholds
  const dark = withTokens((t) => { t.color.dark.text.body.$value = '#4b5563'; t.color.dark.text.body.$extensions['dev.emailkit'].contrast.ratio = 2.08; });
  assert.deepEqual(criticalChecks(dark), ['TOK-06']);
  assert.ok(critical(dark).every((f) => f.location === '/color/dark/text/body'));
  // button text on fill, wrong background named, missing record
  assert.deepEqual(criticalChecks(withTokens((t) => { t.color.action.primary.fill.$value = '#fde68a'; })), ['TOK-06']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.color.text.footer.$extensions['dev.emailkit'].contrast.against = 'color.surface.content'; })), ['TOK-06']);
  assert.deepEqual(criticalChecks(withTokens((t) => { delete t.color.text.link.$extensions['dev.emailkit'].contrast; })), ['TOK-06']);
  // large headings may use the 3:1 threshold; small ones may not
  const large = (t) => { t.size.h3.$value.value = 24; t.size.h2.$value.value = 26; const x = t.color.text.heading; x.$value = '#8b8b8b'; x.$extensions['dev.emailkit'].contrast = { against: 'color.surface.content', ratio: contrast('#8b8b8b', '#ffffff').ratio, required: 3 }; };
  assert.equal(withTokens(large).code, 0);
  assert.deepEqual(criticalChecks(withTokens((t) => { large(t); t.size.h3.$value.value = 18; })), ['TOK-06']);
});

test('derivation trace: derived_from must point at an existing brand token', () => {
  assert.deepEqual(criticalChecks(withTokens((t) => { t.radius.button.$extensions['dev.emailkit'].derived_from = 'radius.pill'; })), ['TOK-05']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.radius.button.$extensions['dev.emailkit'].derived_from = 'radius'; })), ['TOK-05'], 'a group is not a token');
  assert.equal(withTokens((t) => { Object.assign(t.radius.button.$extensions['dev.emailkit'], { derived_from: null, confidence: 'default', transform: 'default value' }); }).code, 0);
  const noBrand = withTokens((_, s) => { fs.rmSync(path.join(s.root, BRAND)); }, EMAIL);
  assert.ok(criticalChecks(noBrand).includes('TOK-05'));
  const brandWarn = withTokens((b) => { b.color.action.primary.$value.hex = '#ff0000'; b.radius.button.$extensions['dev.emailkit'].confidence = 'default'; }, BRAND);
  assert.equal(brandWarn.code, 0);
  assert.ok(['TOK-20', 'TOK-21'].every((c) => brandWarn.json.findings.some((f) => f.check === c && f.severity === 'warning')));
});

test('logo: must be an existing raster file with dimensions; an SVG is rasterised at 2× under assets/', () => {
  assert.deepEqual(criticalChecks(withTokens((t) => { t.logo.file.$value = 'site/assets/missing.png'; })), ['TOK-08']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.logo.file.$value = '../outside.png'; })), ['TOK-08']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.logo.width.$value.value = 0; })), ['TOK-08']);
  assert.deepEqual(criticalChecks(withTokens((t) => { t.logo.file.$value = ''; })), ['TOK-08'], 'a hosted URL without a saved file');
  assert.equal(withTokens((t) => { t.logo.file.$value = ''; t.logo.src.$value = ''; }).code, 0, 'no logo at all is allowed: text wordmark');

  const s = makeStore();
  fs.copyFileSync(path.join(FIXTURES, 'track-a', 'logo.svg'), path.join(s.root, 'site/assets/logo-header-inline.svg'));
  const t = s.readJson(EMAIL);
  t.logo.file.$value = 'site/assets/logo-header-inline.svg';
  s.writeJson(EMAIL, t);
  const svg = check(s);
  assert.deepEqual(criticalChecks(svg), ['TOK-08']);
  assert.match(critical(svg)[0].recommended_fix, /tokens rasterize --store <store_id> site\/assets\/logo-header-inline\.svg/);
  assert.match(s.cli('tokens', 'theme', '--store', s.store).stdout, /the logo is an SVG\. Rasterise it: node kit\/cli\.mjs tokens rasterize --store northwind-coffee/);

  const r = s.cli('tokens', 'rasterize', '--store', s.store, 'site/assets/logo-header-inline.svg', '--width', '120', '--json');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual([r.json.file, r.json.pixel_width, r.json.pixel_height, r.json.display_width, r.json.display_height, r.json.needs_hosting], ['assets/logo-header-inline-2x.png', 240, 64, 120, 32, true]);
  const png = fs.readFileSync(path.join(s.root, r.json.file));
  assert.deepEqual(imageInfo(png), { format: 'png', width: 240, height: 64 });
  assert.equal(png[25], 6, 'RGBA: transparent background kept');
  Object.assign(t.logo.file, { $value: r.json.file });
  t.logo.src.$value = '';
  t.logo.needsHosting.$value = true;
  s.writeJson(EMAIL, t);
  assert.equal(check(s).code, 0);
  // usage
  assert.equal(s.cli('tokens', 'rasterize', '--store', s.store, 'site/assets/logo.png').code, 3, 'a PNG needs no rasterising');
  assert.equal(s.cli('tokens', 'rasterize', '--store', s.store, 'nope.svg').code, 3);
  assert.equal(s.cli('tokens', 'rasterize', '--store', s.store).code, 3);
  s.cleanup();
  assert.deepEqual(imageFileInfo(path.join(FIXTURES, 'track-a', 'logo.svg')), { format: 'svg', width: 120, height: 32 });
});

test('tokens theme: writes theme and preview, compiles, and is idempotent (DS-7 for the generated files)', () => {
  const s = makeStore();
  for (const f of ['design/theme.mjml', 'design/token-preview.html', 'design/token-preview.png']) fs.rmSync(path.join(s.root, f), { force: true });
  const first = s.cli('tokens', 'theme', '--store', s.store, '--json');
  assert.equal(first.code, 0, first.stdout + first.stderr);
  assert.equal(first.json.compiled, true);
  assert.deepEqual(first.json.written, ['design/theme.mjml', 'design/token-preview.html', 'design/token-preview.png']);
  assert.equal(s.read('design/theme.mjml'), renderTheme(s.readJson(EMAIL)));
  const html = s.read('design/token-preview.html');
  for (const needle of ['#1e3a8a', 'Fraunces', 'Primary button', 'Dark palette', '../site/assets/logo.png', '10.35:1']) assert.ok(html.includes(needle), needle);
  assert.equal(imageFileInfo(path.join(s.root, 'design/token-preview.png')).format, 'png');
  assert.ok(!s.exists('.theme-check') && !s.exists('templates'), 'no probe files left behind');
  const hashes = () => ['design/theme.mjml', 'design/token-preview.html', 'design/token-preview.png', EMAIL, BRAND].map((f) => hashFile(path.join(s.root, f)));
  const before = hashes();
  const second = s.cli('tokens', 'theme', '--store', s.store, '--json');
  assert.deepEqual([second.code, second.json.written, second.json.unchanged.length], [0, [], 3]);
  assert.deepEqual(hashes(), before);
  // the design stage can be recorded on top of it
  approveFixture(s, ['site']);
  const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'design');
  assert.equal(rec.code, 0, rec.stdout + rec.stderr);
  // a token change regenerates the theme; nothing else
  const t = s.readJson(EMAIL);
  t.radius.button.$value.value = 12;
  s.writeJson(EMAIL, t);
  assert.ok(check(s).json.findings.some((f) => f.check === 'TOK-10' && f.severity === 'warning' && f.artifact === 'design/theme.mjml'), 'stale theme is reported');
  const third = s.cli('tokens', 'theme', '--store', s.store, '--json');
  assert.ok(third.json.written.includes('design/theme.mjml'));
  assert.match(s.read('design/theme.mjml'), /border-radius="12px"/);
  // invalid tokens: nothing is written
  t.color.text.body.$value = 'oklch(0.3 0 0)';
  s.writeJson(EMAIL, t);
  const mjml = hashFile(path.join(s.root, 'design/theme.mjml'));
  const bad = s.cli('tokens', 'theme', '--store', s.store, '--json');
  assert.equal(bad.code, 1);
  assert.equal(hashFile(path.join(s.root, 'design/theme.mjml')), mjml);
  s.cleanup();
  const empty = makeStore({ fixture: null });
  assert.equal(empty.cli('tokens', 'theme', '--store', empty.store).code, 3);
  empty.cleanup();
});

test('DS-6 inputs: the default token set is schema-valid, passes every rule, and every token is marked default', () => {
  assert.deepEqual(validateFile(DEFAULTS, 'email-tokens').errors, []);
  const s = makeStore({ fixture: null, store: 'defaults-only' });
  fs.mkdirSync(path.join(s.root, 'design'), { recursive: true });
  fs.copyFileSync(DEFAULTS, path.join(s.root, EMAIL));
  s.writeJson(BRAND, { $extensions: { 'dev.emailkit': { schema: 'urn:emailkit:brand-tokens', schema_version: '1-0-0' } } });
  const r = check(s);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.findings.filter((f) => f.severity !== 'info'), []);
  let count = 0;
  walkTokens(s.readJson(EMAIL), (p, tok) => { count++; assert.deepEqual([traceOf(tok).confidence, traceOf(tok).derived_from], ['default', null], p); });
  assert.match(r.json.findings.find((f) => f.check === 'TOK-09').message, new RegExp(`^${count} token\\(s\\)`));
  assert.equal(s.cli('tokens', 'theme', '--store', s.store).code, 0);
  s.cleanup();
});

test('help lists the tokens command', () => {
  const s = makeStore({ fixture: null, init: false });
  assert.match(s.cli('help').stdout, /^ {2}tokens\s/m);
  s.cleanup();
});

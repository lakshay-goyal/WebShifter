// Template stage: build, lint, preview (blueprint §3.7 acceptance tests TB-1 … TB-9, PRD §20 seeded defects).
// Stores are temporary (makeStore); the shared fixture templates live in kit/test/fixtures/track-c/templates.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { approveFixture, KIT } from './helpers.mjs';
import { templateStore } from './fixtures/track-c/store.mjs';
import { chromiumInstalled } from '../lib/env.mjs';
import { renderTheme } from '../lib/theme.mjs';
import { renderPlainText } from '../lib/template.mjs';
import { renderFixture, buildFixture } from '../lib/template-render.mjs';
import { TIER_BUDGET_BYTES } from '../lib/reserved.mjs';

const hasChromium = await chromiumInstalled();
const T1 = 'em_order_confirmation_1';
const AC1 = 'em_abandoned_checkout_1';
const AC2 = 'em_abandoned_checkout_2';
const T3 = 'em_welcome_1';
const T4 = 'em_welcome_2';

const file = (id, name = 'source.mjml') => `templates/${id}/en/${name}`;
const build = (s, ...a) => s.cli('template', 'build', '--store', s.store, ...a, '--json');
const lint = (s, ...a) => s.cli('template', 'lint', '--store', s.store, ...a, '--json');
const checks = (r, severity) => [...new Set(r.json.findings.filter((f) => !severity || f.severity === severity).map((f) => f.check))];
const found = (r, check) => r.json.findings.find((f) => f.check === check);
const browserRan = (r) => r.json.browser === 'ran';
/** Replace exactly one occurrence, or fail loudly so a fixture change cannot silently disarm a seeded defect. */
const swap = (text, from, to) => { assert.equal(text.split(from).length - 1 >= 1, true, `fixture no longer contains: ${from}`); return text.replace(from, to); };
const edit = (s, rel, from, to) => s.write(rel, swap(s.read(rel), from, to));
const insertBeforeFooter = (s, id, mjml) => edit(s, file(id), '<mj-section mj-class="section-footer">', `${mjml}\n    <mj-section mj-class="section-footer">`);
const bytesOf = (s, id) => Buffer.byteLength(s.read(file(id, 'email.html')));

test('TB-1: the fixture templates compile strict, T1 is under 40 KB, lint has no critical finding', () => {
  const s = templateStore();
  const b = build(s, '--all');
  assert.equal(b.code, 0, b.stdout);
  assert.deepEqual(b.json.built.map((e) => [e.email_id, e.built]), [[AC1, true], [AC2, true], [T1, true]]);
  const t1 = b.json.built.find((e) => e.email_id === T1);
  assert.equal(t1.tier, 'T1');
  assert.ok(t1.bytes < TIER_BUDGET_BYTES.T1 && t1.bytes === bytesOf(s, T1), `T1 is ${t1.bytes} bytes`);
  const html = s.read(file(T1, 'email.html'));
  assert.match(html, /^<!doctype html>/);
  assert.ok(html.split('\n').length > 200, 'output is never minified');
  assert.ok(s.exists(file(T1, 'email.txt')));
  assert.ok(!s.exists('previews'), 'build writes no previews');
  assert.ok(!JSON.stringify(s.readJson('manifest.json').artifacts ?? {}).includes('templates/'), 'build records nothing in the manifest');

  const l = lint(s);
  assert.equal(l.code, 0, l.stdout);
  assert.equal(l.json.counts.critical, 0);
  assert.equal(l.json.emails.length, 3);
  // The fixture lints with no warnings (its plain text carries the same line-items loop as the HTML, so X-04 holds).
  assert.deepEqual(checks(l, 'warning').filter((c) => c !== 'TPL-10'), []);
  s.cleanup();
});

test('TB-2: a T3 email with a product row stacks at 390 px without overflow and is under 90 KB', { skip: !hasChromium && 'Chromium is not installed' }, (t) => {
  const s = templateStore({ extended: true });
  assert.equal(build(s, '--email', T3).code, 0);
  assert.ok(bytesOf(s, T3) < TIER_BUDGET_BYTES.T3);
  const html = s.read(file(T3, 'email.html'));
  assert.match(html, /\{% for product in featured_products limit: 2 %\}[\s\S]*mj-column-per-50[\s\S]*\{% endfor %\}/);
  const l = lint(s, '--email', T3);
  if (!browserRan(l)) { s.cleanup(); return t.skip(`Chromium did not launch: ${l.json.browser}`); }
  assert.equal(l.json.counts.critical, 0, l.stdout);
  assert.ok(!checks(l).includes('L-02') && !checks(l).includes('TPL-10'));

  // Seeded: content that only a rendered check can catch — it overflows at 390 px but not statically.
  edit(s, file(T3), '<mj-text mj-class="lead"><p>', '<mj-text mj-class="lead"><p style="white-space:nowrap">Thanks for joining us and for reading this very long line that will not wrap on a phone screen at all. ');
  assert.equal(build(s, '--email', T3).code, 0);
  const bad = lint(s, '--email', T3);
  assert.equal(bad.code, 1);
  assert.equal(found(bad, 'L-02').severity, 'critical');
  assert.match(found(bad, 'L-02').message, /overflow at 390 px/);
  s.cleanup();
});

test('TB-3: a T4 letter has no images, is under 20 KB and lints clean', () => {
  const s = templateStore({ extended: true });
  assert.equal(build(s, '--email', T4).code, 0);
  const html = s.read(file(T4, 'email.html'));
  assert.ok(!/<img\b/.test(html), 'no images');
  assert.ok(Buffer.byteLength(html) < TIER_BUDGET_BYTES.T4, `${Buffer.byteLength(html)} bytes`);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.ok(!/ek-btn-/.test(html.slice(html.indexOf('<body'))), 'a letter has no button');
  const l = lint(s, '--email', T4, '--no-browser');
  assert.equal(l.json.counts.critical, 0, l.stdout);
  assert.deepEqual(checks(l).filter((c) => c !== 'TPL-10'), []);
  // A button in a letter is reported against the tier.
  edit(s, file(T4), '<mj-spacer mj-class="spacer" />', '<mj-button mj-class="btn-primary" href="https://example-store.test/pages/brew-guides">Read the brew guides</mj-button>\n<mj-spacer mj-class="spacer" />');
  build(s, '--email', T4);
  assert.equal(found(lint(s, '--email', T4, '--no-browser'), 'TIER-02').severity, 'warning');
  s.cleanup();
});

test('TB-4: sources reference theme classes only (no hex colours, font names or px font sizes)', () => {
  const s = templateStore({ extended: true });
  for (const id of [T1, AC1, AC2, T3, T4]) {
    const src = s.read(file(id));
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src.replace(/&#\d+;/g, '')), `${id}: hex colour`);
    assert.ok(!/font-family|font-size|line-height|<mj-style|<mj-attributes|<mj-font/.test(src), `${id}: literal typography or styling`);
    assert.ok(src.includes('<mj-include path="../../../design/theme.mjml" />'));
  }
  assert.equal(build(s, '--all').code, 0);
  const l = lint(s, '--no-browser');
  assert.ok(!checks(l).some((c) => /^TPL-0[4-9]$/.test(c)), JSON.stringify(checks(l)));
  s.cleanup();
});

test('TB-5: a colour token change rebuilds email.html while source.mjml stays byte-identical', () => {
  const s = templateStore();
  assert.equal(build(s, '--all').code, 0);
  const before = { html: s.read(file(T1, 'email.html')), source: s.read(file(T1)) };
  assert.ok(before.html.includes('#1e3a8a') && !before.html.includes('#0f766e'));
  const tokens = s.readJson('design/email.tokens.json');
  tokens.color.action.primary.fill.$value = '#0f766e';
  s.writeJson('design/email.tokens.json', tokens);
  s.write('design/theme.mjml', renderTheme(tokens)); // what `tokens theme` does

  // Before the rebuild the linter says the HTML is stale; nothing else is wrong.
  const stale = lint(s, '--no-browser');
  assert.deepEqual(checks(stale, 'critical'), ['TPL-02']);
  const b = build(s, '--all');
  assert.equal(b.code, 0);
  assert.ok(b.json.built.every((e) => e.wrote.length === 1 && e.wrote[0].endsWith('email.html')), 'only email.html is rewritten');
  const after = s.read(file(T1, 'email.html'));
  assert.notEqual(after, before.html);
  assert.ok(after.includes('#0f766e'));
  assert.equal(s.read(file(T1)), before.source);
  assert.equal(lint(s, '--no-browser').json.counts.critical, 0);
  s.cleanup();
});

test('TB-6: the adversarial fixture renders with no unescaped <script>, and long values do not break the layout', async (t) => {
  const s = templateStore();
  assert.equal(build(s, '--email', AC1).code, 0);
  const html = s.read(file(AC1, 'email.html'));
  const variables = s.readJson('workflows/wf_abandoned_checkout.workflow.json').variables;
  const fixture = buildFixture(variables, 'adversarial');
  assert.match(fixture.customer.first_name, /<script>alert/);
  assert.match(fixture.checkout.recovery_url, /"><script>/);
  const r = await renderFixture(html, variables, 'adversarial');
  assert.equal(r.ok, true, r.error);
  assert.ok(!/<script/i.test(r.output), 'no script element in the render');
  assert.ok(r.output.includes('&lt;script&gt;alert(&#34;ek-xss&#34;)'), 'the hostile value is present, escaped');
  assert.ok(!/href="[^"]*<script/.test(r.output) && !/onerror="/.test(r.output));
  assert.ok(!/\{\{|\{%/.test(r.output), 'every placeholder was rendered');

  const l = lint(s, '--email', AC1);
  assert.ok(!checks(l).includes('P-07'), l.stdout);
  if (!browserRan(l)) { s.cleanup(); return t.diagnostic('rendered P-07 layout check skipped: no Chromium'); }
  // Seeded: a cell that refuses to wrap overflows only with the adversarial (very long) values.
  edit(s, file(AC1), '<td>{{ item.title }}<br />', '<td style="white-space:nowrap">{{ item.title }}<br />');
  build(s, '--email', AC1);
  const bad = lint(s, '--email', AC1);
  assert.equal(found(bad, 'P-07').severity, 'critical');
  assert.ok(!checks(bad).includes('L-02'), 'the normal fixture still fits');
  s.cleanup();
});

test('TB-7: with all optional variables missing the email is complete and sensible', async () => {
  const s = templateStore();
  assert.equal(build(s, '--email', AC2).code, 0);
  const variables = s.readJson('workflows/wf_abandoned_checkout.workflow.json').variables;
  assert.equal(buildFixture(variables, 'missing').customer.first_name, undefined);
  const r = await renderFixture(s.read(file(AC2, 'email.html')), variables, 'missing');
  assert.equal(r.ok, true, r.error);
  assert.ok(r.output.includes('Hi there, your items are still saved.'));
  assert.ok(r.output.includes('href="https://example-store.test/checkouts/abc/recover"'));
  assert.ok(!checks(lint(s, '--email', AC2, '--no-browser')).some((c) => ['P-05', 'P-08'].includes(c)));

  // Seeded: an empty fallback satisfies P-05 on paper but leaves "Hi , your items" — P-08 catches it.
  edit(s, file(AC2), '{{ customer.first_name | default: "there" }}', '{{ customer.first_name | default: "" }}');
  build(s, '--email', AC2);
  const bad = lint(s, '--email', AC2, '--no-browser');
  assert.equal(found(bad, 'P-08').severity, 'critical');
  s.cleanup();
});

test('TB-8: building one email touches no other template', () => {
  const s = templateStore();
  assert.equal(build(s, '--all').code, 0);
  const all = [T1, AC1, AC2].flatMap((id) => ['source.mjml', 'email.html', 'email.txt'].map((n) => file(id, n)));
  const snap = () => Object.fromEntries(all.map((rel) => [rel, `${fs.statSync(path.join(s.root, rel)).mtimeMs}:${s.read(rel).length}`]));
  const before = snap();
  // Nothing changed → nothing is rewritten, not even the email asked for.
  const same = build(s, '--email', AC2);
  assert.deepEqual(same.json.built.map((e) => [e.email_id, e.wrote]), [[AC2, []]]);
  assert.deepEqual(snap(), before);
  // A theme change makes every email.html stale; building one email rewrites only that one.
  const tokens = s.readJson('design/email.tokens.json');
  tokens.color.text.link.$value = '#0f766e';
  s.write('design/theme.mjml', renderTheme(tokens));
  const one = build(s, '--email', AC2);
  assert.deepEqual(one.json.built.map((e) => [e.email_id, e.wrote]), [[AC2, [file(AC2, 'email.html')]]]);
  const after = snap();
  assert.deepEqual(Object.keys(after).filter((k) => after[k] !== before[k]), [file(AC2, 'email.html')]);
  // An unknown email is an error, and --email with --all is a usage error.
  const none = build(s, '--email', 'em_does_not_exist');
  assert.equal(none.code, 1);
  assert.equal(found(none, 'TPL-03').artifact, 'templates/em_does_not_exist');
  assert.equal(s.cli('template', 'build', '--store', s.store, '--email', AC2, '--all').code, 3);
  assert.equal(s.cli('template', 'frobnicate', '--store', s.store).code, 3);
  s.cleanup();
});

test('TB-9: a {% for %} loop survives compilation unchanged', () => {
  const s = templateStore();
  assert.equal(build(s, '--email', T1).code, 0);
  const src = s.read(file(T1));
  const html = s.read(file(T1, 'email.html'));
  const tags = (text) => text.replace(/<!--(?!\[if |<!\[endif\])[\s\S]*?-->/g, '').match(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g).sort();
  assert.equal(html.split('{% for item in order.line_items limit: 5 %}').length - 1, 1);
  assert.equal(html.split('{% endfor %}').length - 1, 1);
  // Every placeholder of the source is in the HTML, unaltered; the subject's placeholder appears twice (title and aria-label).
  const want = tags(src);
  const got = tags(html);
  got.splice(got.indexOf('{{ order.number }}'), 1);
  assert.deepEqual(got, want);
  assert.ok(html.includes('{{ customer.first_name | default: "there" }}') && html.includes('href="{{ order.status_url | url }}"'));
  assert.ok(!checks(lint(s, '--email', T1, '--no-browser')).includes('P-06'));
  s.cleanup();
});

test('strict-mode errors come back as findings naming the line, and no HTML is written', () => {
  const s = templateStore();
  edit(s, file(T1), '<mj-text mj-class="h1">', '<mj-text mj-class="h1" bogus="1">');
  const line = s.read(file(T1)).split('\n').findIndex((l) => l.includes('bogus="1"')) + 1;
  const b = build(s, '--email', T1);
  assert.equal(b.code, 1);
  const f = found(b, 'TPL-01');
  assert.equal(f.severity, 'critical');
  assert.equal(f.artifact, file(T1));
  assert.equal(f.location, `line ${line}`);
  assert.match(f.message, /bogus/);
  assert.ok(!s.exists(file(T1, 'email.html')), 'a failed compile writes no email.html');
  assert.ok(s.exists(file(T1, 'email.txt')), 'the plain text does not depend on the MJML');
  const l = lint(s, '--email', T1, '--no-browser');
  assert.equal(l.code, 1);
  assert.equal(found(l, 'TPL-01').location, `line ${line}`);
  s.cleanup();
});

// Each seeded defect is caught with the PRD's rule ID and severity. Static rules only, so no browser is needed.
const DEFECTS = [
  ['missing alt', T1, 'I-03', 'critical', (s) => edit(s, file(T1), ' alt="" width="64"', ' width="64"')],
  ['undeclared placeholder', T1, 'P-01', 'critical', (s) => edit(s, file(T1), '<mj-table role="presentation">', '<mj-text mj-class="text"><p>Code: {{ order.discount_code }}</p></mj-text>\n<mj-table role="presentation">')],
  ['disallowed filter', T1, 'P-02', 'critical', (s) => edit(s, file(T1), 'we have received order {{ order.number }}.', 'we have received order {{ order.number | downcase }}.')],
  ['unclosed block tag', AC1, 'P-02', 'critical', (s) => edit(s, file(AC1), '<mj-raw>{% endfor %}</mj-raw>', '')],
  ['optional variable without fallback', T1, 'P-05', 'critical', (s) => edit(s, file(T1), '{{ customer.first_name | default: "there" }}', '{{ customer.first_name }}')],
  ['URL variable without the url filter', T1, 'P-03', 'critical', (s) => edit(s, file(T1), 'href="{{ order.status_url | url }}"', 'href="{{ order.status_url }}"')],
  ['variable outside its declared context', T1, 'P-03', 'critical', (s) => edit(s, file(T1), '<td class="ek-cell-value">{{ order.number }}</td>', '<td class="ek-cell-value">{{ order.status_url | url }}</td>')],
  ['placeholder inside a tag', T1, 'P-04', 'critical', (s) => edit(s, file(T1), '<td class="ek-cell-label">Total</td>', '<td {{ order.number }} class="ek-cell-label">Total</td>')],
  ['<script> tag', T1, 'H-06', 'critical', (s) => insertBeforeFooter(s, T1, '<mj-raw><script>alert(1)</script></mj-raw>')],
  ['event handler attribute', AC2, 'H-06', 'critical', (s) => edit(s, file(AC2), '<a class="ek-link" href=', '<a class="ek-link" onclick="x()" href=')],
  ['language differs from the content file', T1, 'H-01', 'critical', (s) => edit(s, file(T1), '<mjml lang="en" dir="ltr">', '<mjml lang="fr" dir="ltr">')],
  ['title differs from the subject', T1, 'H-02', 'warning', (s) => edit(s, file(T1), '<mj-title>Order {{ order.number }} confirmed</mj-title>', '<mj-title>Your order</mj-title>')],
  ['preview text differs from the content file', T1, 'H-05', 'warning', (s) => edit(s, file(T1), 'A summary of what you ordered', 'Big news about what you ordered')],
  ['hidden content', AC2, 'SEC-7', 'critical', (s) => edit(s, file(AC2), '<mj-spacer mj-class="spacer" />', '<mj-text mj-class="text"><p style="display:none">keyword keyword keyword</p></mj-text>\n<mj-spacer mj-class="spacer" />')],
  ['oversize HTML (tier budget)', T1, 'S-01', 'warning', (s) => insertBeforeFooter(s, T1, `<mj-section mj-class="section"><mj-column>${'<mj-text mj-class="text"><p>Filler paragraph to push the compiled size over the tier budget.</p></mj-text>'.repeat(45)}</mj-column></mj-section>`)],
  ['oversize HTML (Gmail clipping)', T1, 'S-01', 'critical', (s) => insertBeforeFooter(s, T1, `<mj-section mj-class="section"><mj-column>${'<mj-text mj-class="text"><p>Filler paragraph to push the compiled size over the clipping limit.</p></mj-text>'.repeat(190)}</mj-column></mj-section>`)],
  ['literal colour in the source', T1, 'TPL-05', 'critical', (s) => edit(s, file(T1), '<mj-text mj-class="h1">', '<mj-text mj-class="h1" color="#ff0000">')],
  ['font name in the source', T1, 'TPL-06', 'critical', (s) => edit(s, file(T1), '<mj-text mj-class="h1">', '<mj-text mj-class="h1" font-family="Georgia, serif">')],
  ['font size in the source', T1, 'TPL-07', 'critical', (s) => edit(s, file(T1), '<mj-text mj-class="h1">', '<mj-text mj-class="h1" font-size="40px">')],
  ['styling defined in the source', T1, 'TPL-04', 'critical', (s) => edit(s, file(T1), '<mj-include path="../../../design/theme.mjml" />', '<mj-include path="../../../design/theme.mjml" />\n<mj-style>.x { margin: 0; }</mj-style>')],
  ['class the theme does not define', T1, 'TPL-08', 'warning', (s) => edit(s, file(T1), '<mj-text mj-class="h1">', '<mj-text mj-class="headline">')],
  ['missing unsubscribe link on a commercial email', AC2, 'K-05', 'critical', (s) => edit(s, file(AC2), '<a class="ek-footer-link" href="{{ unsubscribe_url | url }}">Unsubscribe</a> &nbsp;&middot;&nbsp; ', '')],
  ['link to a domain outside the allow-list', AC2, 'K-01', 'critical', (s) => edit(s, file(AC2), 'href="https://example-store.test/policies/refund-policy"', 'href="https://other-shop.example/policies/refund-policy"')],
  ['plain http link', AC2, 'K-01', 'critical', (s) => edit(s, file(AC2), 'href="https://example-store.test/policies/refund-policy"', 'href="http://example-store.test/policies/refund-policy"')],
  ['URL shortener', AC2, 'K-02', 'critical', (s) => edit(s, file(AC2), 'href="https://example-store.test/policies/refund-policy"', 'href="https://bit.ly/3xYzAbC"')],
  ['link text shows another domain', AC2, 'K-04', 'critical', (s) => insertBeforeFooter(s, AC2, '<mj-section mj-class="section"><mj-column><mj-text mj-class="text"><p><a class="ek-link" href="https://example-store.test/account">www.secure-bank.com/login</a></p></mj-text></mj-column></mj-section>')],
  ['vague link text', AC2, 'A-04', 'warning', (s) => insertBeforeFooter(s, AC2, '<mj-section mj-class="section"><mj-column><mj-text mj-class="text"><p>For our policy <a class="ek-link" href="https://example-store.test/policies/refund-policy">click here</a>.</p></mj-text></mj-column></mj-section>')],
  ['image over plain http', AC2, 'I-01', 'critical', (s) => edit(s, file(AC2), '<mj-spacer mj-class="spacer" />', '<mj-image mj-class="img" src="http://example-store.test/cdn/a.png" alt="A bag of coffee" width="200px" />\n<mj-spacer mj-class="spacer" />')],
  ['image on a third-party host', AC2, 'I-01', 'critical', (s) => edit(s, file(AC2), '<mj-spacer mj-class="spacer" />', '<mj-image mj-class="img" src="https://images.example-cdn.net/a.png" alt="A bag of coffee" width="200px" />\n<mj-spacer mj-class="spacer" />')],
  ['SVG image', AC2, 'I-04', 'critical', (s) => edit(s, file(AC2), '<mj-spacer mj-class="spacer" />', '<mj-image mj-class="img" src="https://example-store.test/cdn/a.svg" alt="A bag of coffee" width="200px" />\n<mj-spacer mj-class="spacer" />')],
  ['layout table without a role', T1, 'A-01', 'critical', (s) => edit(s, file(T1), '<mj-table role="presentation">', '<mj-table>')],
  ['two h1 elements', T1, 'A-02', 'warning', (s) => edit(s, file(T1), '<mj-text mj-class="text"><p>Hi ', '<mj-text mj-class="h1"><h1>Hi ')],
  ['justified text', AC2, 'A-06', 'warning', (s) => edit(s, file(AC2), '<p>Hi {{', '<p style="text-align:justify">Hi {{')],
  ['flexbox layout', AC2, 'L-03', 'critical', (s) => edit(s, file(AC2), '<p>Hi {{', '<p style="display:flex">Hi {{')],
  ['rem unit', AC2, 'L-06', 'critical', (s) => edit(s, file(AC2), '<p>Hi {{', '<p style="margin-left:2rem">Hi {{')],
  ['CSS custom property', AC2, 'L-06', 'critical', (s) => edit(s, file(AC2), '<p>Hi {{', '<p style="margin-left:var(--gap)">Hi {{')],
  ['fixed width wider than the content', AC2, 'L-02', 'critical', (s) => edit(s, file(AC2), '<mj-spacer mj-class="spacer" />', '<mj-table role="presentation" width="900px"><tr><td>Wide</td></tr></mj-table>\n<mj-spacer mj-class="spacer" />')],
  ['text with no inline style', AC2, 'L-07', 'critical', (s) => edit(s, file(AC2), '<mj-spacer mj-class="spacer" />', '<mj-raw><tr><td>Bare words with no class</td></tr></mj-raw>\n<mj-spacer mj-class="spacer" />')],
  ['font stack without a generic family', AC2, 'T-01', 'critical', (s) => edit(s, file(AC2), '<p>Hi {{', '<p style="font-family:Papyrus">Hi {{')],
  ['low-contrast class pairing', AC2, 'A-03', 'critical', (s) => insertBeforeFooter(s, AC2, '<mj-section mj-class="section-band"><mj-column><mj-text mj-class="muted"><p>Quiet words on a tinted band.</p></mj-text></mj-column></mj-section>')],
  ['loop tags between table rows', T1, 'TPL-12', 'warning', (s) => edit(s, file(T1), '<tr><td class="ek-cell-label">Total</td>', '{% if order.total_price %}<tr><td class="ek-cell-label">Total</td>') || edit(s, file(T1), '{{ order.total_price | money }}</td></tr>', '{{ order.total_price | money }}</td></tr>{% endif %}')],
  ['content text missing from the HTML', T1, 'I-05', 'critical', (s) => edit(s, file(T1), '<h1>Thanks for your order</h1>', '<h1>Order received</h1>')],
  ['second primary button in a T1', T1, 'TIER-02', 'warning', (s) => edit(s, file(T1), '<mj-button mj-class="btn-primary" href="{{ order.status_url | url }}">View your order</mj-button>', '<mj-button mj-class="btn-primary" href="{{ order.status_url | url }}">View your order</mj-button>\n<mj-button mj-class="btn-primary" href="{{ order.status_url | url }}">View your order</mj-button>')],
  ['motion the plan does not call for', AC2, 'TIER-03', 'warning', (s) => edit(s, file(AC2), '<mj-image mj-class="logo" />', '<mj-image mj-class="logo motion-fade" />')],
  ['email.html edited by hand', T1, 'TPL-02', 'critical', (s) => { build(s, '--email', T1); edit(s, file(T1, 'email.html'), 'Thanks for your order', 'Thanks for your order!'); }, { build: false }],
  ['plain-text part missing', T1, 'X-01', 'critical', (s) => { build(s, '--email', T1); fs.rmSync(path.join(s.root, file(T1, 'email.txt'))); }, { build: false }],
  ['plain text lacks the call-to-action URL', T1, 'X-02', 'critical', (s) => { const rel = `content/${T1}.en.content.json`; const c = s.readJson(rel); c.plain_text = swap(c.plain_text, 'View your order: {{ order.status_url | url }}\n\n', ''); s.writeJson(rel, c); }],
  ['plain text of a commercial email lacks the unsubscribe line', AC2, 'X-02', 'critical', (s) => { const rel = `content/${AC2}.en.content.json`; const c = s.readJson(rel); c.plain_text = swap(c.plain_text, 'Unsubscribe: {{ unsubscribe_url | url }}\n', ''); s.writeJson(rel, c); }],
  ['plain text contains HTML', AC2, 'X-03', 'warning', (s) => { const rel = `content/${AC2}.en.content.json`; const c = s.readJson(rel); c.plain_text = swap(c.plain_text, 'Your items are still saved.', '<p>Your items are still saved.</p>'); s.writeJson(rel, c); }],
  ['one-time code in a T2 email', AC2, 'SEC-10', 'critical', (s) => { const rel = `content/${AC2}.en.content.json`; const c = s.readJson(rel); c.blocks.push({ type: 'code', value: '{{ checkout.id }}' }); s.writeJson(rel, c); }],
];

test('seeded defects are caught with the expected rule ID and severity', async (t) => {
  for (const [name, id, check, severity, seed, opts = {}] of DEFECTS) {
    await t.test(`${check} — ${name}`, () => {
      const s = templateStore();
      seed(s);
      if (opts.build !== false) build(s, '--email', id);
      const l = lint(s, '--email', id, '--no-browser');
      const hit = l.json.findings.find((f) => f.check === check && f.severity === severity);
      assert.ok(hit, `expected ${check} (${severity}); got ${JSON.stringify(l.json.findings.map((f) => `${f.check}:${f.severity}`))}`);
      assert.ok(hit.artifact.startsWith(`templates/${id}/en/`), hit.artifact);
      assert.equal(hit.owner_skill.length > 0 && hit.area, 'template');
      assert.ok(hit.recommended_fix.length > 10 || severity === 'info', 'every finding says how to fix it');
      assert.equal(l.code, l.json.counts.critical > 0 ? 1 : 0);
      s.cleanup();
    });
  }
});

test('rendered checks: axe-core violations (A-08) and dark-scheme contrast (D-04) are reported', { skip: !hasChromium && 'Chromium is not installed' }, (t) => {
  const s = templateStore();
  // A-08: an ARIA problem that no static rule looks for.
  edit(s, file(AC2), '<p><a class="ek-link"', '<p role="banana"><a class="ek-link"');
  build(s, '--email', AC2);
  const l = lint(s, '--email', AC2);
  if (!browserRan(l)) { s.cleanup(); return t.skip(`Chromium did not launch: ${l.json.browser}`); }
  const axe = found(l, 'A-08');
  assert.equal(axe.severity, 'warning');
  assert.match(axe.message, /axe-core aria-roles/);
  assert.equal(l.code, 0, 'A-08 is a warning');
  // D-04: a dark palette whose muted text is too dim. Light mode still passes; only the emulated dark scheme fails.
  const tokens = s.readJson('design/email.tokens.json');
  tokens.color.dark.text.muted.$value = '#4b5563';
  s.write('design/theme.mjml', renderTheme(tokens));
  build(s, '--email', T1);
  const dark = lint(s, '--email', T1);
  assert.equal(found(dark, 'D-04').severity, 'warning');
  assert.ok(!checks(dark).includes('A-03'));
  s.cleanup();
});

test('without Chromium the rendered checks are reported as skipped, never as passed', () => {
  const s = templateStore();
  build(s, '--all');
  const l = lint(s, '--no-browser');
  assert.equal(l.code, 0);
  assert.match(l.json.browser, /^skipped/);
  const skipped = found(l, 'TPL-10');
  assert.equal(skipped.severity, 'warning');
  assert.match(skipped.message, /skipped, not passed/);
  for (const id of ['L-02', 'L-07', 'P-07', 'P-08', 'A-05', 'A-08', 'D-04']) assert.ok(skipped.message.includes(id), id);
  // Chromium genuinely missing (an empty browsers directory): lint still works and says what it skipped;
  // preview exits 2 with the command that fixes it.
  const empty_browsers = fs.mkdtempSync(path.join(s.outputs, 'no-browsers-'));
  const run = (...args) => spawnSync(process.execPath, [path.join(KIT, 'cli.mjs'), ...args], { env: { ...s.env, PLAYWRIGHT_BROWSERS_PATH: empty_browsers }, encoding: 'utf8' });
  const noChromium = run('template', 'lint', '--store', s.store, '--json');
  assert.equal(noChromium.status, 0, noChromium.stdout);
  const out = JSON.parse(noChromium.stdout);
  assert.equal(out.browser, 'skipped');
  assert.match(out.browser_reason, /could not launch/);
  assert.equal(out.counts.critical, 0);
  assert.ok(out.findings.some((f) => f.check === 'TPL-10' && f.severity === 'warning'));
  const noPreview = run('template', 'preview', '--store', s.store, '--email', T1);
  assert.equal(noPreview.status, 2);
  assert.match(noPreview.stderr, /Fix: node kit\/cli\.mjs setup/);
  assert.ok(!s.exists('previews'));
  // No templates at all: nothing to check, nothing skipped.
  const empty = templateStore({ templates: false });
  const none = lint(empty);
  assert.equal(none.code, 0);
  assert.deepEqual(none.json.findings, []);
  s.cleanup(); empty.cleanup();
});

test('email.txt is rendered from plain_text: wrapped at 78, placeholders and URLs never broken', () => {
  const long = 'Hello {{ customer.first_name | default: "there" }}, this sentence is long enough that it has to be wrapped somewhere before the seventy-eighth column is reached, and then again.';
  const url = 'Track it here: https://example-store.test/orders/a-very-long-path/that-goes-on/and-on/and-on/until-it-passes-the-limit?token=abcdef';
  const out = renderPlainText({ plain_text: `${long}\r\n\n- {{ item.title }} x {{ item.quantity }} and a note that is long enough to need a second line for this list item, indented\n${url}\n\n\n` });
  const lines = out.split('\n');
  assert.ok(out.endsWith('\n') && !out.endsWith('\n\n') && !out.includes('\r'));
  assert.ok(out.includes('{{ customer.first_name | default: "there" }}'), 'placeholder kept whole');
  assert.ok(out.includes('{{ item.title }} x {{ item.quantity }}'));
  assert.ok(lines.includes('https://example-store.test/orders/a-very-long-path/that-goes-on/and-on/and-on/until-it-passes-the-limit?token=abcdef'), 'URL kept whole on its own line');
  // Width is counted as printed: a logic tag prints nothing, an output about as much as its example (12 when unknown).
  const printed = (l) => l.replace(/\{%[\s\S]*?%\}/g, '').replace(/\{\{[\s\S]*?\}\}/g, 'x'.repeat(12));
  for (const l of lines) assert.ok(printed(l).length <= 78 || !/\s/.test(printed(l).trim()), `line too long: ${l}`);
  assert.ok(lines.length >= 7, 'the long lines were wrapped');
  // A loop row is never broken just because its template text is long.
  const row = '{% for item in order.line_items limit: 5 %}- {{ item.title }} x {{ item.quantity }}, {{ item.price | money }}';
  assert.equal(renderPlainText({ plain_text: `${row}\n{% endfor %}` }), `${row}\n{% endfor %}\n`);
  assert.ok(lines.some((l) => /^ {2}\S/.test(l)), 'list items get a hanging indent');
  assert.equal(out.replace(/\s+/g, ' ').trim(), `${long} - {{ item.title }} x {{ item.quantity }} and a note that is long enough to need a second line for this list item, indented ${url}`, 'only whitespace changes');

  const s = templateStore();
  build(s, '--email', T1);
  const txt = s.read(file(T1, 'email.txt'));
  assert.equal(txt, renderPlainText(s.readJson(`content/${T1}.en.content.json`), s.readJson('workflows/wf_order_confirmation.workflow.json').variables));
  assert.equal(txt, `${s.readJson(`content/${T1}.en.content.json`).plain_text}\n`, 'short lines are left exactly as written');
  assert.ok(txt.includes('{% for item in order.line_items limit: 5 %}- {{ item.title }} x {{ item.quantity }}\n{% endfor %}'));
  assert.ok(!/<[a-z]/i.test(txt));
  s.cleanup();
});

test('template preview writes five screenshots per email at 390 px and 600 px, light and dark', { skip: !hasChromium && 'Chromium is not installed' }, (t) => {
  const s = templateStore();
  // Nothing built yet: preview reports it rather than rendering a stale file.
  const early = s.cli('template', 'preview', '--store', s.store, '--email', T1, '--json');
  if (early.code === 2) { s.cleanup(); return t.skip('Chromium did not launch'); }
  assert.equal(early.code, 1);
  assert.equal(early.json.findings[0].check, 'TPL-02');
  build(s, '--all');
  const p = s.cli('template', 'preview', '--store', s.store, '--email', T1, '--json');
  assert.equal(p.code, 0, p.stdout);
  const names = ['en-390-dark.png', 'en-390-light-optional-missing.png', 'en-390-light.png', 'en-600-dark.png', 'en-600-light.png'];
  assert.deepEqual(fs.readdirSync(path.join(s.root, 'previews', T1)).sort(), names);
  assert.ok(!s.exists(`previews/${AC1}`), '--email limits the previews');
  const size = (name) => { const b = fs.readFileSync(path.join(s.root, 'previews', T1, name)); assert.equal(b.subarray(1, 4).toString(), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.equal(size('en-390-light.png')[0], 390);
  assert.equal(size('en-600-dark.png')[0], 600);
  assert.ok(size('en-390-light.png')[1] > 400, 'full-page screenshot');
  // Light and dark differ; the optional-missing render differs from the normal one.
  const bytes = (name) => fs.readFileSync(path.join(s.root, 'previews', T1, name));
  assert.ok(!bytes('en-390-light.png').equals(bytes('en-390-dark.png')));
  assert.ok(!bytes('en-390-light.png').equals(bytes('en-390-light-optional-missing.png')));
  s.cleanup();
});

test('template lint is the templates stage validator: record accepts clean templates and refuses a critical one', () => {
  const s = templateStore();
  approveFixture(s);
  build(s, '--all');
  const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'templates', '--json');
  assert.equal(rec.code, 0, rec.stdout);
  for (const id of [T1, AC1, AC2]) for (const n of ['source.mjml', 'email.html', 'email.txt']) assert.ok(rec.json.recorded.includes(file(id, n)), file(id, n));
  assert.deepEqual(rec.json.refused, []);
  // A theme change makes the HTML stale_mechanical and leaves the sources current (PRD §14.3).
  const tokens = s.readJson('design/email.tokens.json');
  tokens.color.text.link.$value = '#0f766e';
  s.write('design/theme.mjml', renderTheme(tokens));
  const plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'template-only', '--json');
  const state = (rel) => plan.json.stages.flatMap((x) => x.artifacts).find((a) => a.path === rel)?.state ?? 'current';
  assert.equal(state(file(T1, 'email.html')), 'stale_mechanical');
  assert.equal(state(file(T1)), 'current');
  build(s, '--all');
  // A critical finding on one artifact: that artifact is refused, the stage is failed, the others are recorded.
  edit(s, file(AC2), '<a class="ek-footer-link" href="{{ unsubscribe_url | url }}">Unsubscribe</a> &nbsp;&middot;&nbsp; ', '');
  build(s, '--email', AC2);
  const bad = s.cli('manifest', 'record', '--store', s.store, '--stage', 'templates', '--json');
  assert.equal(bad.code, 1);
  assert.equal(bad.json.status, 'failed');
  assert.deepEqual(bad.json.refused.map((r) => r.path), [file(AC2, 'email.html')]);
  assert.ok(bad.json.recorded.includes(file(T1, 'email.html')));
  s.cleanup();
});

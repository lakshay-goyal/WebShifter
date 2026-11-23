// Placeholder transpilers (PRD §14.4): fixture table per target syntax, the per-email contract checks, and the
// target-syntax parse checks. The table lives in kit/test/fixtures/track-e/transpile-cases.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FIXTURES, makeFullStore } from './helpers.mjs';
import { transpileText, transpileEmail, SYNTAXES, TEMPLATE_EXTENSION } from '../lib/transpile.mjs';
import { checkSyntax } from '../lib/transpile-check.mjs';
import { Liquid } from 'liquidjs';

const table = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'track-e', 'transpile-cases.json'), 'utf8'));
const run = (c, syntax) => transpileText(c.input, { syntax, context: c.context ?? 'html', variables: table.variables, names: c.names?.[syntax] ?? {} });

for (const syntax of SYNTAXES) {
  test(`transpile table: ${syntax}`, async (t) => {
    for (const c of table.cases) {
      await t.test(c.id, () => {
        const want = c.expect[syntax];
        const got = run(c, syntax);
        if (want && typeof want === 'object' && want.reject) {
          assert.equal(got.ok, false, `expected a rejection, got: ${got.output}`);
          assert.equal(got.output, null, 'a rejected template has no output at all');
          assert.ok(got.errors.some((e) => e.construct === want.reject), `expected construct "${want.reject}", got ${JSON.stringify(got.errors)}`);
          for (const e of got.errors) assert.ok(e.message.length > 20 && typeof e.raw === 'string', 'every rejection carries a specific message and the offending text');
          return;
        }
        assert.equal(got.ok, true, JSON.stringify(got.errors));
        assert.equal(got.output, typeof want === 'string' ? want : want.output);
        assert.deepEqual(got.contracts, typeof want === 'string' ? [] : want.contracts);
        const parsed = checkSyntax(got.output, syntax);
        assert.deepEqual(parsed.errors, [], 'the output parses in the target syntax');
      });
    }
  });
}

test('the table covers every required construct, and every non-neutral target has a rejected construct', () => {
  const ids = table.cases.map((c) => c.id);
  for (const need of ['output', 'default', 'filter-money', 'filter-date', 'filter-upcase', 'filter-truncate', 'url-context', 'conditional-with-else', 'comparison-number', 'loop-with-limit', 'nested-loop-inner-item', 'nested-loop-outer-item-access']) assert.ok(ids.includes(need), need);
  for (const syntax of SYNTAXES.filter((s) => s !== 'neutral')) {
    assert.ok(table.cases.some((c) => c.expect[syntax]?.reject && c.expect[syntax].reject !== 'syntax' && c.expect[syntax].reject !== 'undeclared' && c.expect[syntax].reject !== 'mapping'), `${syntax} rejects at least one neutral construct`);
  }
  assert.deepEqual(Object.keys(TEMPLATE_EXTENSION).sort(), [...SYNTAXES].sort());
});

test('neutral pass-through is byte-identical; only placeholders change on other targets', () => {
  const src = '<style>.a{width:100%;}</style>\n<p style="margin:0">Hi {{ customer.first_name | default: "there" }} — 100% {curly} braces</p>\n';
  assert.equal(transpileText(src, { syntax: 'neutral', variables: table.variables }).output, src);
  const strip = (s) => s.replace(/\{\{[^\n]*?\}\}/g, '§');
  for (const syntax of ['shopify-liquid', 'klaviyo-django']) assert.equal(strip(transpileText(src, { syntax, variables: table.variables }).output), strip(src));
});

test('Shopify Liquid: every HTML output is escaped except whole URLs; rendered adversarial data stays inert', async () => {
  const src = '<a href="{{ cart.recovery_url | url }}">{{ store.name }}</a> {{ customer.first_name | default: "<b>" }} {% for item in order.line_items limit: 2 %}{{ item.title }}{% endfor %}';
  const r = transpileText(src, { syntax: 'shopify-liquid', variables: table.variables });
  const outputs = r.output.match(/\{\{[^}]*\}\}/g);
  assert.deepEqual(outputs.filter((o) => !o.endsWith('| escape }}')), ['{{ cart.recovery_url }}']);
  assert.deepEqual(r.outputs.map((o) => [o.registryPath, o.context, o.escaped]), [['cart.recovery_url', 'url', false], ['store.name', 'text', true], ['customer.first_name', 'text', true], ['order.line_items[].title', 'text', true]]);
  // LiquidJS does not escape by default, like Shopify Liquid: the added filter is what makes the output safe.
  const html = await new Liquid().parseAndRender(r.output, { cart: { recovery_url: 'https://x.test/' }, store: { name: '<script>alert(1)</script>' }, order: { line_items: [{ title: '"><img src=x>' }, { title: 'b' }, { title: 'never' }] } });
  assert.ok(!html.includes('<script>') && !html.includes('<img') && !html.includes('never'), html);
  assert.ok(html.includes('&lt;b&gt;'), 'the default text is escaped too');
});

test('transpileEmail: parts share one data set — format conflicts fail the email with a specific message', () => {
  const opts = { syntax: 'klaviyo-django', variables: table.variables };
  const ok = transpileEmail({ html: '<p>{{ order.total_price | money }}</p>', text: 'Total {{ order.total_price | money }}', subject: 'Order {{ order.number }}', preview_text: 'Thanks' }, opts);
  assert.equal(ok.ok, true);
  assert.deepEqual([ok.html, ok.text, ok.subject, ok.preview_text], ['<p>{{ order.total_price }}</p>', 'Total {{ order.total_price }}', 'Order {{ order.number }}', 'Thanks']);
  assert.deepEqual(ok.contracts, [{ kind: 'format', format: 'money', registryPath: 'order.total_price' }]);
  assert.deepEqual(ok.html_outputs, [{ registryPath: 'order.total_price', context: 'text', escaped: false }]);

  const mixed = transpileEmail({ html: '{{ order.total_price | money }}', text: 'Total {{ order.total_price }}' }, opts);
  assert.equal(mixed.ok, false);
  assert.equal(mixed.html, null);
  assert.match(mixed.errors[0].message, /with and without the money filter/);
  const compared = transpileEmail({ html: '{{ order.total_price | money }}{% if order.total_price > 50 %}x{% endif %}', text: '' }, opts);
  assert.equal(compared.errors[0].construct, 'format_conflict');
  // The same email is fine on Shopify Liquid, where money is a template filter and no data contract exists.
  assert.equal(transpileEmail({ html: '{{ order.total_price | money }}', text: 'Total {{ order.total_price }}' }, { ...opts, syntax: 'shopify-liquid' }).ok, true);
  // A rejection in any part fails the whole email and names the part.
  const bad = transpileEmail({ html: '<p>ok</p>', text: 'x', subject: '{{ store.name | upcase }}' }, { ...opts, syntax: 'handlebars' });
  assert.deepEqual([bad.ok, bad.html, bad.errors[0].part, bad.errors[0].construct], [false, null, 'subject', 'upcase']);
});

test('parse checks refuse target text the transpiler never emits', () => {
  for (const [syntax, texts] of Object.entries(table.invalid)) {
    for (const text of texts) assert.equal(checkSyntax(text, syntax).ok, false, `${syntax} should refuse: ${text}`);
  }
  assert.throws(() => checkSyntax('x', 'mustache'), /Unknown template syntax/);
  assert.throws(() => transpileText('x', { syntax: 'mustache' }), /Unknown template syntax/);
});

test('the fixture package transpiles and parses in every target syntax; determinism', () => {
  const s = makeFullStore();
  try {
    for (const emailId of ['em_order_confirmation_1', 'em_abandoned_checkout_1', 'em_abandoned_checkout_2']) {
      const wf = s.readJson(`workflows/${s.readJson('plan/email-plan.json').emails[emailId].workflow_id}.workflow.json`);
      const content = s.readJson(`content/${emailId}.en.content.json`);
      const parts = { html: s.read(`templates/${emailId}/en/email.html`), text: s.read(`templates/${emailId}/en/email.txt`), subject: content.subject, preview_text: content.preview_text };
      for (const syntax of SYNTAXES) {
        const r = transpileEmail(parts, { syntax, variables: wf.variables });
        assert.equal(r.ok, true, `${emailId} ${syntax}: ${JSON.stringify(r.errors)}`);
        for (const part of ['html', 'text', 'subject', 'preview_text']) assert.deepEqual(checkSyntax(r[part], syntax).errors, [], `${emailId} ${syntax} ${part}`);
        assert.deepEqual(transpileEmail(parts, { syntax, variables: wf.variables }), r, 'same input, same output');
        if (syntax === 'neutral') assert.equal(r.html, parts.html);
        if (syntax === 'klaviyo-django') assert.ok(!/\{\{[^}]*\| /.test(r.html) && /\{\{ customer\.first_name\|default:'there' \}\}/.test(r.html), 'Django-style filters');
        if (syntax === 'handlebars') assert.ok(!r.html.includes('{%') && (emailId === 'em_abandoned_checkout_2' || r.html.includes('{{#each ')));
        if (syntax === 'shopify-liquid') assert.ok(r.html.includes('{{ store.name | escape }}') && r.text.includes('{{ store.name }}'), 'escape in HTML only');
      }
    }
  } finally { s.cleanup(); }
});

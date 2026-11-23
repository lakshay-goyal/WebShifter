// Track B: deterministic content checks behind `validate content` and `content lint` (blueprint §3.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, FIXTURES } from './helpers.mjs';
import { checkContent, checkContents, scanText } from '../lib/rules/content.mjs';

const pkg = path.join(FIXTURES, 'package');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const AC1 = 'content/em_abandoned_checkout_1.en.content.json';
const AC2 = 'content/em_abandoned_checkout_2.en.content.json';
const OC1 = 'content/em_order_confirmation_1.en.content.json';
const fixture = () => {
  const ac = readJson(path.join(pkg, 'workflows/wf_abandoned_checkout.workflow.json'));
  const oc = readJson(path.join(pkg, 'workflows/wf_order_confirmation.workflow.json'));
  return {
    plan: readJson(path.join(pkg, 'plan/email-plan.json')), profile: readJson(path.join(pkg, 'business-profile.json')),
    workflows: { [ac.workflow_id]: ac, [oc.workflow_id]: oc },
    ac1: readJson(path.join(pkg, AC1)), ac2: readJson(path.join(pkg, AC2)), oc1: readJson(path.join(pkg, OC1)),
  };
};
const run = (f, rel, content) => checkContent({ rel, content, plan: f.plan, profile: f.profile, workflows: f.workflows });
const ids = (findings, severity) => [...new Set(findings.filter((x) => !severity || x.severity === severity).map((x) => x.check))].sort();
const of = (findings, check, severity) => findings.filter((x) => x.check === check && (!severity || x.severity === severity));
const variable = (f, wf, p) => f.workflows[wf].variables.find((v) => v.path === p);

test('the Wave 0 fixture passes validate content and content lint with no findings at all', () => {
  const s = makeStore();
  const v = s.cli('validate', 'content', '--store', s.store, '--json');
  assert.equal(v.code, 0, v.stdout);
  assert.deepEqual(v.json.findings, []);
  const l = s.cli('content', 'lint', '--store', s.store, '--json');
  assert.equal(l.code, 0);
  assert.deepEqual(l.json.findings, []);
  assert.equal(l.json.files.length, 3);
  s.cleanup();
});

test('content lint reports the same findings as validate content and filters by email', () => {
  const s = makeStore();
  const a = s.readJson(AC1); a.subject = 'Re: your basket'; s.writeJson(AC1, a);
  const o = s.readJson(OC1); o.variables_used = o.variables_used.filter((p) => p !== 'order.number'); s.writeJson(OC1, o);
  const strip = (r) => r.json.findings.map((f) => `${f.id}|${f.check}|${f.artifact}|${f.location}|${f.message}`);
  const v = s.cli('validate', 'content', '--store', s.store, '--json');
  const l = s.cli('content', 'lint', '--store', s.store, '--json');
  assert.equal(v.code, 1); assert.equal(l.code, 1);
  assert.deepEqual(strip(l), strip(v));
  assert.deepEqual([...new Set(v.json.findings.map((f) => f.check))].sort(), ['CNT-02', 'CNT-09']);
  const one = s.cli('content', 'lint', '--store', s.store, '--email', 'em_order_confirmation_1', '--json');
  assert.equal(one.code, 1);
  assert.deepEqual(one.json.files, [OC1]);
  assert.ok(one.json.findings.length > 0 && one.json.findings.every((f) => f.artifact === OC1 && f.check === 'CNT-02'));
  const clean = s.cli('content', 'lint', '--store', s.store, '--email', 'em_abandoned_checkout_2', '--json');
  assert.equal(clean.code, 0);
  assert.deepEqual(clean.json.findings, []);
  const two = s.cli('content', 'lint', '--store', s.store, '--email', 'em_abandoned_checkout_1,em_abandoned_checkout_2', '--json');
  assert.equal(two.json.files.length, 2);
  assert.equal(s.cli('content', 'lint', '--store', s.store, '--email', 'em_nope_1').code, 3);
  assert.equal(s.cli('content', 'lint').code, 3);
  assert.equal(s.cli('content', 'polish', '--store', s.store).code, 3);
  // A failing content file keeps the copy stage from being recorded for that file.
  s.cleanup();
});

test('CW-7: seeded copy containing "ships in 2 days" with no fact is flagged', () => {
  const s = makeStore();
  s.write(AC1, fs.readFileSync(path.join(FIXTURES, 'track-b/seeded-content/em_abandoned_checkout_1.en.content.json'), 'utf8'));
  const r = s.cli('content', 'lint', '--store', s.store, '--email', 'em_abandoned_checkout_1', '--json');
  assert.equal(r.code, 1);
  const hits = r.json.findings.filter((f) => f.check === 'CNT-04');
  assert.deepEqual(hits.map((f) => f.location).sort(), ['/blocks/4/text', '/plain_text']);
  assert.ok(hits.every((f) => f.severity === 'critical' && /2 days/.test(f.message) && f.owner_skill === 'email-copywriter'));
  assert.deepEqual([...new Set(r.json.findings.map((f) => f.check))], ['CNT-04']);
  s.cleanup();
});

test('CW-2 and CW-3: a returns sentence must cite a usable fact; without the fact the sentence has to go', () => {
  const f = fixture();
  const cited = f.ac1.blocks[4];
  assert.deepEqual(cited.claims, [{ fact_id: 'fact_returns_window' }]); // CW-2
  assert.deepEqual(run(f, AC1, f.ac1), []);
  // The fact is removed from the profile: the claim no longer resolves.
  const gone = fixture();
  gone.profile.facts = gone.profile.facts.filter((x) => x.id !== 'fact_returns_window');
  assert.deepEqual(ids(run(gone, AC1, gone.ac1), 'critical'), ['CNT-03']);
  // The fact is only awaiting confirmation: same result.
  const pending = fixture();
  Object.assign(pending.profile.facts[0], { status: 'needs_confirmation', value: null });
  assert.deepEqual(ids(run(pending, AC1, pending.ac1), 'critical'), ['CNT-03']);
  // Dropping the citation but keeping the sentence is an invented policy: flagged in the block and in the plain text.
  delete gone.ac1.blocks[4].claims;
  const invented = run(gone, AC1, gone.ac1);
  assert.deepEqual(ids(invented, 'critical'), ['CNT-04']);
  assert.deepEqual(of(invented, 'CNT-04').map((x) => x.location).sort(), ['/blocks/4/text', '/plain_text']);
  // CW-3: the sentence is absent everywhere → clean.
  gone.ac1.blocks.splice(4, 1);
  gone.ac1.plain_text = gone.ac1.plain_text.replace('Unopened items can be returned within 30 days of delivery.\n\n', '');
  assert.deepEqual(run(gone, AC1, gone.ac1), []);
  // A cited block must use the figure the fact states.
  const wrong = fixture();
  wrong.ac1.blocks[4].text = 'Unopened items can be returned within 45 days of delivery.';
  const w = run(wrong, AC1, wrong.ac1);
  assert.equal(of(w, 'CNT-11', 'warning').length, 1);
  assert.equal(of(w, 'CNT-04', 'critical').length, 1); // the plain text still says 30 days, which no cited block states any more
});

test('CNT-04 and CNT-05: the pattern scan finds uncited prices, percentages, durations, offers, deadlines, numbers and superlatives', () => {
  const critical = ['Save $20 on your order', 'Now 15% off', 'Half price this week', 'Delivery takes 3 to 5 business days', 'Arrives within a week', 'Next-day delivery',
    'Free shipping on every order', 'Backed by our money-back promise', 'A two-year warranty', 'Use your discount at checkout', 'Only 3 left', 'Trusted by 10,000 customers',
    'Offer expires soon', 'Last chance to order', 'Costs 20 EUR', 'ships in 2 days', 'A 30-day trial'];
  for (const text of critical) assert.ok(scanText(text).protectedHits.length > 0, text);
  const soft = ['The best coffee in town', 'Roasted in 4 batches', 'Our award-winning blend', '#1 choice'];
  for (const text of soft) { const r = scanText(text); assert.ok(r.protectedHits.length === 0 && r.softHits.length > 0, text); }
  const clean = ['Still thinking it over?', 'Have a great day', 'Best regards', 'Hi {{ customer.first_name | default: "there" }}, your items are saved.',
    'Order {{ order.number }} confirmed', '{% for item in order.line_items limit: 5 %}- {{ item.title }}{% endfor %}', 'Read more at https://example-store.test/pages/100-days',
    'Your item is back in stock', 'We ship to your door', 'Thanks for your order'];
  for (const text of clean) { const r = scanText(text); assert.deepEqual([r.protectedHits, r.softHits, r.elapsed], [[], [], []], text); }

  const f = fixture();
  f.ac2.subject = 'Save 20% today';
  f.ac2.blocks[1].text += ' We are the fastest roaster around, with 12 blends.';
  f.ac2.blocks[2].label = 'Get free shipping';
  const r = run(f, AC2, f.ac2);
  assert.deepEqual(of(r, 'CNT-04', 'critical').map((x) => x.location).sort(), ['/blocks/2/label', '/subject']);
  assert.deepEqual(of(r, 'CNT-05', 'warning').map((x) => x.message).sort(), ['Uncited number: “12”.', 'Uncited superlative: “fastest”.']);
  // The subject may repeat a figure that a cited block states.
  const g = fixture();
  g.ac1.subject = 'Returns within 30 days';
  assert.deepEqual(run(g, AC1, g.ac1), []);
});

test('CNT-06: elapsed-time expressions need timing_sensitive: true (PRD §17.4)', () => {
  for (const text of ['You left this an hour ago', 'It\'s been a while', 'Yesterday you added these', 'It has been 3 days since your visit', 'A few days ago you looked at this', 'Since you left, we saved your basket'])
    assert.ok(scanText(text).elapsed.length > 0, text);
  const f = fixture();
  f.ac1.blocks[1].text = 'Hi {{ customer.first_name | default: "there" }}, you left these behind an hour ago.';
  let r = run(f, AC1, f.ac1);
  assert.deepEqual(ids(r), ['CNT-06']);
  assert.equal(r[0].severity, 'critical');
  f.ac1.timing_sensitive = true; // declared: allowed, and not mistaken for an uncited duration
  assert.deepEqual(run(f, AC1, f.ac1), []);
});

test('variables: P-01, P-02, P-03, P-05, SEC-9 and variables_used (CNT-02)', () => {
  const f = fixture();
  f.ac1.blocks[1].text = 'Hi {{ customer.first_name }}, your {{ checkout.coupon_code }} awaits. {{ checkout.id }} {{ customer.first_name | capitalize }}';
  f.ac1.blocks[3].href = '{{ checkout.recovery_url }}';
  let r = run(f, AC1, f.ac1);
  assert.equal(of(r, 'P-05', 'critical').length, 1); // CW-5: optional first name without default or conditional
  assert.equal(of(r, 'P-01', 'critical').length, 1); // undeclared variable
  assert.equal(of(r, 'P-02', 'critical').length, 1); // filter outside the allow-list
  assert.equal(of(r, 'P-03', 'critical').length, 2); // checkout.id has no display context; whole-URL value without the url filter
  assert.ok(of(r, 'CNT-02', 'critical')[0].message.includes('missing: checkout.coupon_code, checkout.id'));

  // CW-5 passes with a default, with an inline conditional, or inside a conditional block.
  const g = fixture();
  g.ac1.blocks[1] = { type: 'conditional', if: 'customer.first_name', blocks: [{ type: 'paragraph', text: 'Hi {{ customer.first_name }}, the items below are saved for you.' }], else: [{ type: 'paragraph', text: 'The items below are saved for you.' }] };
  g.ac1.plain_text = g.ac1.plain_text.replace('Hi {{ customer.first_name | default: "there" }},', '{% if customer.first_name %}Hi {{ customer.first_name }},{% else %}Hello,{% endif %}');
  assert.deepEqual(run(g, AC1, g.ac1), []);
  g.ac1.blocks[1].else[0].text = 'Hi {{ customer.first_name }}.'; // the else branch is not guarded
  assert.deepEqual(ids(run(g, AC1, g.ac1)), ['P-05']);

  // variables_used: exactly the computed set — placeholders, block sources, conditions and footer variables.
  const h = fixture();
  h.oc1.variables_used = [...h.oc1.variables_used, 'order.id'].filter((p) => p !== 'unsubscribe_url' && p !== 'order.line_items');
  r = of(run(h, OC1, h.oc1), 'CNT-02');
  assert.equal(r.length, 1);
  assert.match(r[0].message, /missing: order\.line_items, unsubscribe_url; not used: order\.id/);
  h.oc1.variables_used = [...fixture().oc1.variables_used].reverse(); // order does not matter
  assert.deepEqual(run(h, OC1, h.oc1), []);
  h.oc1.blocks.push({ type: 'conditional', if: 'order.total_price >= 100', blocks: [{ type: 'paragraph', text: 'Thank you for a large order.' }] });
  assert.deepEqual(run(h, OC1, h.oc1), []); // order.total_price is already used
  h.oc1.blocks.push({ type: 'conditional', if: 'order.gift_note', blocks: [{ type: 'paragraph', text: 'Your gift note is included.' }] });
  assert.deepEqual(ids(run(h, OC1, h.oc1)), ['CNT-02', 'P-01']);

  // Loops only over arrays; structure must close inside the string.
  const k = fixture();
  k.oc1.plain_text = k.oc1.plain_text.replace('order.line_items limit: 5', 'order.number').replace('{% endfor %}', '');
  r = run(k, OC1, k.oc1);
  assert.ok(of(r, 'P-02', 'critical').length >= 2);

  // SEC-9 and subject context.
  const m = fixture();
  variable(m, 'wf_order_confirmation', 'order.number').pii = 'sensitive';
  m.oc1.preview_text = 'Status of {{ order.total_price | money }} order {{ order.number }} and where to follow it.';
  r = run(m, OC1, m.oc1);
  assert.equal(of(r, 'SEC-9', 'critical').length, 2); // subject and preview
  m.oc1.subject = 'Your {{ order.total_price | money }} order is confirmed';
  assert.equal(of(run(m, OC1, m.oc1), 'P-03', 'critical').length, 1); // order.total_price is not allowed in the subject
});

test('CNT-01: the file must be a planned email in a planned language, with its workflow present', () => {
  const f = fixture();
  assert.equal(of(run(f, 'content/em_abandoned_checkout_1.fr.content.json', f.ac1), 'CNT-01', 'critical').length, 1);
  f.ac1.lang = 'fr';
  assert.ok(of(run(f, 'content/em_abandoned_checkout_1.fr.content.json', f.ac1), 'CNT-01', 'critical').some((x) => /not planned/.test(x.message)));
  const g = fixture();
  g.ac1.email_id = 'em_surprise_1';
  assert.ok(of(run(g, 'content/em_surprise_1.en.content.json', g.ac1), 'CNT-01', 'critical').some((x) => /not in the plan/.test(x.message)));
  const h = fixture();
  delete h.workflows.wf_abandoned_checkout;
  assert.ok(of(run(h, AC1, h.ac1), 'CNT-01', 'critical').some((x) => /has no file yet/.test(x.message)));
});

test('CW-1, SEC-6 and CNT-07: nothing promotional in a transactional email', () => {
  const f = fixture();
  assert.ok(!f.oc1.blocks.some((b) => b.type === 'product_row'));
  assert.match(f.oc1.subject, /order\.number/); // the subject names the order
  f.oc1.subject = 'Order {{ order.number }} confirmed — shop now for new arrivals';
  f.oc1.blocks.push({ type: 'paragraph', text: 'You might also like our best-sellers.' }, { type: 'product_row', source: 'order.line_items', limit: 2 });
  const r = run(f, OC1, f.oc1);
  assert.equal(of(r, 'SEC-6', 'critical').length, 1);
  assert.equal(of(r, 'CNT-07', 'critical').length, 2); // wording and block
  assert.ok(of(r, 'CNT-10', 'critical').some((x) => /T1/.test(x.message))); // a product row is also outside T1
  // The same wording in a commercial email is not this rule's business.
  const g = fixture();
  g.ac2.blocks[1].text += ' You might also like our new arrivals.';
  assert.deepEqual(run(g, AC2, g.ac2), []);
});

test('CNT-08 and CNT-09: subject and preview guidance; no reply or forward prefix', () => {
  const f = fixture();
  f.ac1.subject = 'Your coffee is still in the basket and we kept everything exactly as you left it';
  f.ac1.preview_text = 'Saved.';
  let r = run(f, AC1, f.ac1);
  assert.deepEqual(ids(r), ['CNT-08']);
  assert.equal(r.length, 2);
  assert.ok(r.every((x) => x.severity === 'warning'));
  for (const subject of ['Re: your basket', 'FWD: your basket', 'Fw: your basket']) {
    const g = fixture();
    g.ac1.subject = subject;
    assert.deepEqual(ids(run(g, AC1, g.ac1), 'critical'), ['CNT-09'], subject);
  }
  // Length is measured with example values, not with the placeholder text.
  const h = fixture();
  h.oc1.subject = 'Order {{ order.number }} confirmed for {{ customer.first_name | default: "you" }}';
  assert.deepEqual(run(h, OC1, h.oc1).filter((x) => x.check === 'CNT-08'), []);
});

test('SEC-5 and X-02: footer elements for the legal class and markets; the plain text carries them and every call to action', () => {
  const f = fixture();
  f.ac1.footer.elements = ['sender_identity', 'unsubscribe_link'];
  f.ac1.variables_used = f.ac1.variables_used.filter((p) => !['store.postal_address', 'preferences_url'].includes(p));
  f.ac1.plain_text = f.ac1.plain_text.replace('{{ store.postal_address }}\n', '').replace('\nEmail preferences: {{ preferences_url | url }}', '');
  let r = run(f, AC1, f.ac1);
  assert.deepEqual(ids(r), ['SEC-5']);
  assert.match(r[0].message, /postal_address, preferences_link/);
  // Canada: identification and unsubscribe on transactional email as well.
  const g = fixture();
  g.plan.workflows.wf_order_confirmation.footer_requirements = [];
  g.workflows.wf_order_confirmation.consent.footer_requirements = [];
  g.oc1.footer.elements = ['postal_address'];
  g.oc1.variables_used = g.oc1.variables_used.filter((p) => !['store.name', 'unsubscribe_url'].includes(p));
  g.oc1.plain_text = g.oc1.plain_text.replace('{{ store.name }}\n', '').replace('\nUnsubscribe: {{ unsubscribe_url | url }}', '');
  r = run(g, OC1, g.oc1);
  assert.deepEqual(ids(r), ['SEC-5']);
  assert.match(r[0].message, /sender_identity, unsubscribe_link/);
  g.profile.markets.value = ['US']; g.plan.markets = ['US'];
  assert.deepEqual(run(g, OC1, g.oc1), []); // for the US alone nothing more is required of a transactional email
  // The postal address must come from a usable profile value.
  const p = fixture();
  p.profile.sender.postal_address = { value: null, status: 'needs_confirmation' };
  assert.equal(of(run(p, AC1, p.ac1), 'SEC-5', 'warning').length, 1);

  // Plain text: calls to action, unsubscribe and sender identity.
  const h = fixture();
  h.ac2.plain_text = 'Hi {{ customer.first_name | default: "there" }},\n\nYour items are still saved.\n\n{{ store.postal_address }}\nEmail preferences: {{ preferences_url | url }}';
  r = of(run(h, AC2, h.ac2), 'X-02', 'critical');
  assert.equal(r.length, 4); // button URL, text link URL, unsubscribe line, sender identity line
  const k = fixture();
  k.ac2.plain_text = k.ac2.plain_text.replace('{{ checkout.recovery_url | url }}', '{{checkout.recovery_url|url}}').replace('\n{{ store.postal_address }}', '');
  r = run(k, AC2, k.ac2);
  assert.deepEqual(r.map((x) => `${x.check} ${x.severity}`), ['X-02 warning']); // spacing inside a placeholder does not matter; a missing address line is a warning
  const x = fixture();
  x.ac2.plain_text += '\n<p>Thanks</p>';
  assert.deepEqual(ids(run(x, AC2, x.ac2)), ['X-03']);
});

test('CNT-10: block types and counts stay within the tier (PRD §12.4)', () => {
  const img = { type: 'image', src: 'https://example-store.test/cdn/a.png', alt: 'Example', width: 600 };
  const link = (n) => ({ type: 'text_link', label: `${['First', 'Second', 'Third'][n - 1]} page`, href: `https://example-store.test/pages/p${n}` });
  const withPlain = (c, extra) => { c.plain_text += extra; return c; };
  // T1: one primary action, nothing secondary, no imagery blocks.
  const f = fixture();
  f.oc1.blocks.push(img, { type: 'button', label: 'Track', href: '{{ order.status_url | url }}', variant: 'secondary' });
  assert.equal(of(run(f, OC1, f.oc1), 'CNT-10', 'critical').length, 2);
  // T2: one primary, one secondary, three images, one product row of two.
  const g = fixture();
  g.ac2.blocks.push(link(1));
  withPlain(g.ac2, '\nFirst page: https://example-store.test/pages/p1');
  assert.equal(of(run(g, AC2, g.ac2), 'CNT-10', 'critical').length, 1);
  const h = fixture();
  h.ac1.blocks.push(img, img, { type: 'hero', heading: 'Hello', image: { src: img.src, alt: 'Example', width: 600 } });
  assert.deepEqual(run(h, AC1, h.ac1), []);
  h.ac1.blocks.push(img);
  assert.equal(of(run(h, AC1, h.ac1), 'CNT-10', 'critical').length, 1);
  const p = fixture();
  p.ac1.blocks.push({ type: 'product_row', source: 'checkout.line_items', limit: 4 });
  assert.equal(of(run(p, AC1, p.ac1), 'CNT-10', 'critical').length, 2); // a row of four; four images
  p.ac1.blocks[p.ac1.blocks.length - 1].limit = 2;
  assert.deepEqual(run(p, AC1, p.ac1), []);
  // T3: up to three secondary actions and eight images.
  const t3 = fixture();
  t3.plan.emails.em_abandoned_checkout_2.presentation_tier = 'T3';
  t3.ac2.blocks.push(link(1), link(2), { type: 'product_row', source: 'checkout.line_items', limit: 4 }, img, img, img, img);
  t3.ac2.variables_used.push('checkout.line_items');
  withPlain(t3.ac2, '\nhttps://example-store.test/pages/p1\nhttps://example-store.test/pages/p2');
  assert.deepEqual(run(t3, AC2, t3.ac2), []);
  t3.ac2.blocks.push(img, link(3));
  withPlain(t3.ac2, '\nhttps://example-store.test/pages/p3');
  assert.equal(of(run(t3, AC2, t3.ac2), 'CNT-10', 'critical').length, 2);
  // T4 (CW-6): a letter — no imagery blocks, no buttons, one text link or "just reply".
  const t4 = fixture();
  t4.plan.emails.em_abandoned_checkout_2.presentation_tier = 'T4';
  assert.equal(of(run(t4, AC2, t4.ac2), 'CNT-10', 'critical').length, 1); // the fixture email has a button
  t4.ac2.blocks = [{ type: 'paragraph', text: 'Hi {{ customer.first_name | default: "there" }}, I saw you did not finish your order. Is there anything I can help with? Just reply to this email.' },
    { type: 'text_link', label: 'Return to your basket', href: '{{ checkout.recovery_url | url }}' }, { type: 'signature', name: 'Alex', role: 'Customer care' }];
  assert.deepEqual(run(t4, AC2, t4.ac2), []);
  t4.ac2.blocks.push({ type: 'line_items', source: 'checkout.line_items' });
  t4.ac2.variables_used.push('checkout.line_items');
  assert.equal(of(run(t4, AC2, t4.ac2), 'CNT-10', 'critical').length, 1);
  t4.ac2.blocks[3].columns = ['title', 'quantity'];
  assert.deepEqual(run(t4, AC2, t4.ac2), []);
  // Alternatives of a conditional are not added together.
  const c = fixture();
  c.oc1.blocks[4] = { type: 'conditional', if: 'order.status_url', blocks: [c.oc1.blocks[4]], else: [{ type: 'button', label: 'View your order', href: '{{ order.status_url | url }}' }] };
  assert.deepEqual(run(c, OC1, c.oc1), []);
});

test('SEC-10: one-time codes and reset links only in T1, with no other link above them', () => {
  const f = fixture();
  const wf = f.workflows.wf_abandoned_checkout;
  wf.variables.push({ path: 'customer.login_code', type: 'string', required: true, source: 'event', pii: 'sensitive', context: ['html_text'], example: '123456' },
    { path: 'customer.reset_url', type: 'url', required: true, source: 'event', pii: 'sensitive', context: ['url'], example: 'https://example-store.test/reset?t=abc' });
  f.ac2.blocks.push({ type: 'code', value: '{{ customer.login_code }}', label: 'Your code' });
  f.ac2.variables_used.push('customer.login_code');
  let r = of(run(f, AC2, f.ac2), 'SEC-10', 'critical');
  assert.equal(r.length, 2); // T2 email; links above the code
  // In a T1 email with the security action first, it passes.
  const g = fixture();
  g.workflows.wf_order_confirmation.variables.push({ path: 'customer.reset_url', type: 'url', required: true, source: 'event', pii: 'sensitive', context: ['url'], example: 'https://example-store.test/reset?t=abc' });
  g.oc1.blocks[4].href = '{{ customer.reset_url | url }}';
  g.oc1.plain_text = g.oc1.plain_text.replace('{{ order.status_url | url }}', '{{ customer.reset_url | url }}');
  g.oc1.variables_used = g.oc1.variables_used.map((p) => (p === 'order.status_url' ? 'customer.reset_url' : p));
  assert.deepEqual(run(g, OC1, g.oc1), []);
  g.plan.emails.em_order_confirmation_1.presentation_tier = 'T2';
  r = of(run(g, OC1, g.oc1), 'SEC-10', 'critical');
  assert.equal(r.length, 1);
});

test('CNT-12: language versions of one email use the same variables', () => {
  const f = fixture();
  f.plan.emails.em_abandoned_checkout_2.languages = ['en', 'de'];
  const de = structuredClone(f.ac2);
  de.lang = 'de';
  const docs = [{ rel: AC2, content: f.ac2 }, { rel: 'content/em_abandoned_checkout_2.de.content.json', content: de }];
  assert.deepEqual(checkContents({ docs, plan: f.plan, profile: f.profile, workflows: f.workflows }), []);
  de.blocks[1].text = 'Ihre Artikel sind noch gespeichert.';
  de.plain_text = de.plain_text.replace('Hi {{ customer.first_name | default: "there" }},\n\n', '');
  de.variables_used = de.variables_used.filter((p) => p !== 'customer.first_name');
  const r = checkContents({ docs, plan: f.plan, profile: f.profile, workflows: f.workflows });
  assert.deepEqual(r.map((x) => `${x.check} ${x.severity} ${x.artifact}`), ['CNT-12 warning content/em_abandoned_checkout_2.de.content.json']);
});

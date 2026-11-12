// Shopify native and custom-storefront handoff targets (blueprint IH-2, IH-3, IH-5), and the commerce-platform origin
// of events on an ESP target. Tests in a describe block share one temporary store and run in order.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFullStore, FIXTURES } from './helpers.mjs';
import { hashDir } from '../lib/hash.mjs';
import { checkSyntax } from '../lib/transpile-check.mjs';
import { getAdapter } from '../adapters/index.mjs';
import { UNMAPPED } from '../adapters/shared.mjs';
import { builtInAutomations } from '../adapters/shopify.mjs';
import { RUNTIME_OPTIONS } from '../adapters/custom-storefront.mjs';

const workflow = (id) => JSON.parse(fs.readFileSync(path.join(FIXTURES, 'package', 'workflows', `${id}.workflow.json`), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const cli = (s, sub, target) => s.cli('handoff', sub, '--store', s.store, '--target', target, '--json');
const criticals = (s) => s.cli('validate', 'handoff', '--store', s.store, '--json').json.findings.filter((f) => f.severity === 'critical');
const section = (guide, id) => guide.slice(guide.indexOf(`## ${id} `), guide.indexOf('\n## ', guide.indexOf(`## ${id} `) + 1));
const EMAILS = ['em_abandoned_checkout_1', 'em_abandoned_checkout_2', 'em_order_confirmation_1'];
const features = (gaps) => gaps.map((g) => g.feature);

describe('shopify and custom-storefront on the approved fixture package', () => {
  let s;
  before(() => { s = makeFullStore({ report: true, release: true }); });
  after(() => s.cleanup());

  test('IH-2: Shopify — Liquid with escape, built-in automation and deviations for the commercial workflow', () => {
    const check = cli(s, 'check', 'shopify');
    assert.equal(check.code, 0, check.stderr);
    assert.equal(s.exists('handoff'), false, 'check writes nothing');
    const r = cli(s, 'build', 'shopify');
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.deepEqual([r.json.adapter, r.json.fallback, r.json.network_calls], ['shopify', false, 0]);
    assert.deepEqual([r.json.capabilities.max_delay, r.json.capabilities.max_delay_evidence, r.json.capabilities.workflow_api], ['P90D', '[V][SH-8]', null]);
    assert.ok(r.json.files.every((f) => !f.startsWith('payloads/')), 'no workflow API, so no payload');
    const d = 'handoff/shopify';
    for (const id of EMAILS) {
      const html = s.read(`${d}/templates/${id}/en/email.liquid`);
      assert.equal(checkSyntax(html, 'shopify-liquid').ok, true);
      assert.equal(checkSyntax(s.read(`${d}/templates/${id}/en/email.txt`), 'shopify-liquid').ok, true);
      assert.match(html, /\{\{ customer\.first_name \| default: "there" \| escape \}\}/);
    }
    assert.match(s.read(`${d}/templates/em_order_confirmation_1/en/email.liquid`), /\{\{ order\.number \| escape \}\}/);

    const guide = s.read(`${d}/build-guide.md`);
    const commercial = section(guide, 'wf_abandoned_checkout');
    assert.match(commercial, /Nearest built-in automation for trigger `checkout\.abandoned` .*Flow "Customer abandons checkout" \(10 minutes after email capture\) \[V\]\[SH-6\]\[SH-11\]/);
    assert.match(commercial, /admin-only.*\[V\]\[SH-9\]\[SH-10\]/);
    assert.match(commercial, /Trigger timing: canonical derivation is `checkout\.started` with no `order\.placed` within `PT1H`.*"10 minutes after email capture".*Deviation: PT1H against 10 minutes/);
    assert.match(commercial, /Waits: canonical has 2 wait\(s\) — wait_1 PT1H, wait_2 P1D — and 2 send\(s\).*capped at P90D \[V\]\[SH-8\]: no canonical wait exceeds the cap/);
    for (const line of [/Exit condition `order_placed`.*stop on purchase is built into the recovery automations/, /Exit condition `items_unavailable`.*no equivalent is recorded \[U\]/, /Send window: canonical `\{"timezone":"recipient"/, /Frequency cap: canonical `\{"respect_global_cap":true/, /Consent guard: .*send only to subscribed customers.*\[V\]\[SH-3\]\[SH-5\].*keep the automation on subscribed customers only/]) assert.match(commercial, line);
    const transactional = section(guide, 'wf_order_confirmation');
    assert.match(transactional, /Build surface: a Shopify notification.*no API for notification templates was found \[U\]/);
    assert.match(transactional, /integrator to choose the notification type/);
    assert.match(transactional, /templates\/em_order_confirmation_1\/en\/email\.liquid/);
    assert.doesNotMatch(transactional, /Nearest built-in automation/);

    const em = s.readJson(`${d}/event-mapping.json`).workflows;
    const trigger = em.wf_abandoned_checkout.events.find((e) => e.roles.includes('trigger'));
    assert.deepEqual([trigger.availability, trigger.platform_name, trigger.evidence], ['native', 'Flow "Customer abandons checkout" (10 minutes after email capture)', '[V][SH-6][SH-11]']);
    const vm = s.readJson(`${d}/variable-mapping.json`);
    assert.deepEqual(vm.sending_code_must_escape, [], 'every HTML output carries the escape filter');
    assert.deepEqual(vm.workflows.wf_order_confirmation.find((v) => v.canonical === 'order.number').status, UNMAPPED);
    assert.deepEqual(features(s.readJson(`${d}/capability-gaps.json`).gaps), ['exit_condition', 'exit_condition']);
    assert.deepEqual(criticals(s), []);
  });

  test('IH-3: custom storefront — event contract, runtime table, interpreter outline, escape list', () => {
    const r = cli(s, 'build', 'custom-storefront');
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.deepEqual([r.json.adapter, r.json.fallback, r.json.network_calls], ['custom-storefront', false, 0]);
    assert.equal(r.json.capabilities.runtime_options.length, 7);
    assert.ok(r.json.workflows.every((w) => !features(w.gaps).includes('trigger_availability')), 'emitting events is integration work, not a gap');
    const d = 'handoff/custom-storefront';
    for (const id of EMAILS) {
      assert.equal(checkSyntax(s.read(`${d}/templates/${id}/en/email.hbs`), 'handlebars').ok, true);
      assert.equal(checkSyntax(s.read(`${d}/templates/${id}/en/email.txt`), 'handlebars').ok, true);
    }
    const events = Object.fromEntries(s.readJson(`${d}/event-mapping.json`).workflows.wf_abandoned_checkout.events.map((e) => [e.canonical, e]));
    assert.ok(Object.values(events).every((e) => e.availability === 'custom' && e.platform_name === e.canonical));
    const started = events['checkout.started'];
    assert.deepEqual([started.origin, started.contract.emitted_by, started.contract.emit_point, started.contract.dedupe_key], ['storefront', 'storefront', 'checkout step', 'checkout.id']);
    assert.equal(started.contract.example.event, 'checkout.started');
    assert.deepEqual(started.contract.example.data.checkout.line_items, [{ title: 'House Blend 340 g', image_url: 'https://example-store.test/cdn/blend.png', price: 14.5, quantity: 1 }]);
    assert.equal(started.contract.example.data.checkout.id, 'chk_1001');
    assert.equal(started.contract.example.data.customer, undefined, 'the profile is not copied into the event');
    assert.ok(started.contract.loaded_at_send.includes('customer.first_name'));
    const placed = events['order.placed'];
    assert.equal(placed.contract.emit_point, 'order creation handler');
    assert.deepEqual(placed.contract.example.data, { customer: { email: 'sam@example.test' } }, 'only the field the exit condition matches on');
    assert.deepEqual([events['checkout.abandoned'].origin, events['checkout.abandoned'].contract.emitted_by], ['runtime', 'runtime (derived)']);
    assert.match(events['checkout.abandoned'].contract.emit_point, /on checkout\.started, wait PT1H/);

    const guide = section(s.read(`${d}/build-guide.md`), 'wf_abandoned_checkout');
    assert.match(guide, /Runtime recommendation \(PRD §21\.3\)\. This workflow: longest single delay P1D \(step wait_2\); total duration P3D \(max_duration\)/);
    for (const o of RUNTIME_OPTIONS) assert.ok(guide.includes(`| ${o.option} | ${o.delay_primitive} | ${o.early_exit} | ${o.limits} | ${o.free_tier} |`), o.option);
    for (const tag of ['[V][RT-1]', '[V][RT-2]', '[V][RT-3]', '[V][RT-4]', '[V][RT-5]', '[V][DL-1]', '[V][RT-6]', '30-day limits [U]']) assert.ok(guide.includes(tag), tag);
    assert.doesNotMatch(guide, /\| exceeded/);
    assert.match(guide, /on event checkout\.started \(dedupe by checkout\.id\):\n\s+durable_sleep\(PT1H\)/);
    assert.match(guide, /if not guard\(state\): exit\("guard_failed"\)/);
    assert.ok(guide.includes('idempotency_key = "{workflow_id}:{step_id}:{checkout.id}")'));
    assert.match(guide, /Guard at send \(mandatory, PRD §11\.5/);
    assert.match(guide, /must HTML-escape when the provider does not: .*customer\.first_name/);
    assert.ok(section(s.read(`${d}/build-guide.md`), 'wf_order_confirmation').includes('idempotency_key = "{workflow_id}:{step_id}:{order.id}")'));

    const vm = s.readJson(`${d}/variable-mapping.json`);
    assert.equal(vm.escapes_by_default, 'unknown');
    for (const tag of ['Amazon SES does not escape [V][DL-6]', '[V][EM-25]', '[V][DL-8]']) assert.ok(vm.escaping_note.includes(tag), tag);
    const escape = vm.sending_code_must_escape.map((x) => x.variable);
    for (const v of ['customer.first_name', 'order.number', 'checkout.line_items[].title']) assert.ok(escape.includes(v), v);
    assert.ok(!escape.includes('checkout.recovery_url'), 'a whole-URL value is not HTML-escaped');
    assert.ok(vm.workflows.wf_abandoned_checkout.every((v) => v.status !== UNMAPPED), 'the canonical paths are the contract');
    assert.deepEqual(criticals(s), []);
  });

  test('determinism, then manifest record for both targets', () => {
    for (const t of ['shopify', 'custom-storefront']) {
      const tree = hashDir(path.join(s.root, 'handoff', t));
      assert.equal(cli(s, 'build', t).code, 0);
      assert.equal(hashDir(path.join(s.root, 'handoff', t)), tree, `${t}: byte-identical rebuild`);
    }
    for (const t of ['shopify', 'custom-storefront']) {
      const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'handoff', '--target', t, '--json');
      assert.equal(rec.code, 0, rec.stdout + rec.stderr);
      assert.ok(s.readJson('manifest.json').artifacts[`handoff/${t}/`], `${t} recorded`);
    }
    assert.deepEqual([...s.readJson('manifest.json').handoff_targets].sort(), ['custom-storefront', 'shopify']);
  });
});

describe('long waits', () => {
  let s;
  before(() => { s = makeFullStore({ report: true, release: true }); });
  after(() => s.cleanup());

  test('IH-5: a 120-day wait on Shopify is a gap against the 90-day cap; the canonical file is byte-unchanged', () => {
    const rel = 'workflows/wf_abandoned_checkout.workflow.json';
    const wf = s.readJson(rel);
    wf.steps.find((x) => x.id === 'wait_2').duration = 'P120D';
    wf.max_duration = 'P150D';
    s.writeJson(rel, wf);
    const bytes = fs.readFileSync(path.join(s.root, rel));
    const r = cli(s, 'check', 'shopify');
    assert.equal(r.code, 0, r.stderr);
    const gaps = r.json.workflows.find((w) => w.workflow_id === 'wf_abandoned_checkout').gaps;
    const gap = gaps.find((g) => g.feature === 'wait_exceeds_max_delay');
    assert.match(gap.detail, /Step wait_2 waits P120D; the target's maximum delay is P90D \[V\]\[SH-8\]/);
    assert.deepEqual([gap.workaround, gap.status], [null, 'unresolved']);
    assert.ok(!features(gaps).includes('total_wait_exceeds_max_delay'), 'reported once');
    assert.ok(fs.readFileSync(path.join(s.root, rel)).equals(bytes), 'canonical workflow unchanged');
    assert.equal(s.exists('handoff'), false);

    // The same workflow on a custom storefront: runtime options whose stated limits it exceeds.
    const c = cli(s, 'check', 'custom-storefront').json.workflows.find((w) => w.workflow_id === 'wf_abandoned_checkout').gaps.find((g) => g.feature === 'runtime_limit');
    assert.match(c.detail, /Inngest — total duration P150D exceeds "30-day maximum run on free plan"/);
    assert.match(c.detail, /Upstash Workflow \/ QStash — step wait_2 \(P120D\) exceeds "QStash free: 7-day maximum delay"/);
    assert.match(c.detail, /Resend Automations — .*\[U\]/);
    assert.doesNotMatch(c.detail, /Cloudflare|Trigger\.dev|pg-boss/);
    assert.match(c.workaround, /Trigger\.dev, Vercel Workflows, Cloudflare Workflows, Database job queue \(pg-boss\)/);
    assert.equal(c.status, 'workaround');
    assert.ok(fs.readFileSync(path.join(s.root, rel)).equals(bytes));
  });
});

test('klaviyo: events originate from the commerce platform integration; the metric name stays unmapped', () => {
  const k = getAdapter('klaviyo');
  const wf = workflow('wf_abandoned_checkout');
  const before = clone(wf);
  const trigger = (ctx) => k.mapEvents(wf, { target: 'klaviyo', ...ctx }).events.find((e) => e.roles.includes('trigger'));
  const viaShopify = trigger({ commerce: 'shopify' });
  assert.deepEqual([viaShopify.availability, viaShopify.origin, viaShopify.origin_evidence, viaShopify.platform_name, viaShopify.evidence], ['native', 'shopify integration', '[V][KL-9]', UNMAPPED, null]);
  assert.equal(viaShopify.commerce_source.source, 'Flow "Customer abandons checkout" (10 minutes after email capture)');
  assert.deepEqual(features(k.check(wf, { target: 'klaviyo', commerce: 'shopify' })), ['exit_condition', 'exit_condition']);
  // A commerce platform without a recorded integration, or none in the profile: the catalogue default stands.
  for (const commerce of ['segment', 'magento', null]) {
    assert.deepEqual([trigger({ commerce }).availability, trigger({ commerce }).origin], ['derivable', null], String(commerce));
    assert.equal(k.check(wf, { target: 'klaviyo', commerce })[0].feature, 'trigger_availability');
  }
  // An event the commerce platform's column does not have stays a gap, and says where it was looked up.
  const birthday = clone(wf);
  birthday.trigger = { event: 'customer.birthday', subject: 'customer', availability: 'derivable' };
  assert.match(k.check(birthday, { target: 'klaviyo', commerce: 'shopify' })[0].detail, /derivable on shopify, the store's commerce platform, whose integration supplies klaviyo with events \[V\]\[KL-9\]/);
  assert.deepEqual(wf, before);
});

test('shopify gaps: business days, steps on a notification, events without a native source, the cap per workflow', () => {
  const sh = getAdapter('shopify');
  assert.deepEqual(builtInAutomations('webhook orders/create; Flow "Order created"'), [{ surface: 'Flow', name: 'Order created', note: null }]);
  assert.deepEqual(builtInAutomations('webhook refunds/create'), []);
  const wf = workflow('wf_abandoned_checkout');
  Object.assign(wf.steps.find((x) => x.id === 'wait_1'), { duration: 'P60D' });
  Object.assign(wf.steps.find((x) => x.id === 'wait_2'), { duration: 'P60D', calendar: 'business_days' });
  wf.exit_conditions = [{ id: 'cancelled', when: { event_occurred: { event: 'order.cancelled', since: 'trigger_time' } }, outcome: 'cancelled' }];
  const before = clone(wf);
  const gaps = sh.check(wf, { target: 'shopify' });
  assert.deepEqual(wf, before);
  assert.deepEqual(features(gaps), ['business_day_wait', 'exit_condition', 'event_availability', 'total_wait_exceeds_max_delay']);
  assert.match(gaps[2].detail, /order\.cancelled .*unknown on shopify/);
  assert.match(gaps[3].detail, /P120D.*"per workflow" \[V\]\[SH-8\].*not recorded \[U\]/);
  assert.equal(gaps[3].workaround, null);
  const tx = workflow('wf_order_confirmation');
  tx.steps.unshift({ id: 'wait_1', type: 'wait', duration: 'PT5M', next: 'send_1' });
  assert.deepEqual(features(sh.check(tx, { target: 'shopify' })), ['notification_step']);
  // A trigger without a Shopify source: a gap with the catalogue's word for it, and no built-in automation is named.
  const birthday = clone(before);
  birthday.trigger = { event: 'customer.birthday', subject: 'customer', availability: 'derivable' };
  assert.match(sh.check(birthday, { target: 'shopify' })[0].detail, /customer\.birthday: the event catalogue records it as derivable on shopify/);
  const notes = sh.emit(birthday, { target: 'shopify', gaps: [], mapping: sh.mapEvents(birthday, {}), emails: [] }).build_notes.join('\n');
  assert.match(notes, /Nearest built-in automation for trigger `customer\.birthday`: none is recorded — unmapped — integrator to supply/);
});

test('Shopify build notes never print "undefined" when a derived trigger declares no window', () => {
  const wf = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'package', 'workflows', 'wf_abandoned_checkout.workflow.json'), 'utf8'));
  delete wf.trigger.derivation.window; // workflow skeletons declare the derivation without a window
  const sh = getAdapter('shopify');
  const notes = sh.emit(wf, { target: 'shopify', gaps: [], mapping: sh.mapEvents(wf, {}), emails: [] }).build_notes.join('\n');
  assert.ok(!/undefined/.test(notes), notes.split('\n').find((l) => /undefined/.test(l)));
  assert.match(notes, /no derivation window/);
});

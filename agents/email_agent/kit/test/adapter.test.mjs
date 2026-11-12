// Platform adapters (PRD §18.10): registry, capability declarations, gap detection, mappings, and the static
// no-network scan (IH-6). Pure functions on the fixture workflows: no store is built here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KIT, FIXTURES } from './helpers.mjs';
import { getAdapter, listAdapters } from '../adapters/index.mjs';
import { makeAdapter, UNMAPPED, VERIFIED_ON } from '../adapters/shared.mjs';
import { checkSyntax } from '../lib/transpile-check.mjs';

const workflow = (id) => JSON.parse(fs.readFileSync(path.join(FIXTURES, 'package', 'workflows', `${id}.workflow.json`), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));

test('registry: known adapters, and the generic fallback for an unknown target', () => {
  assert.deepEqual(listAdapters(), ['custom-storefront', 'generic', 'klaviyo', 'shopify']);
  assert.equal(getAdapter('klaviyo').name, 'klaviyo');
  assert.equal(getAdapter('klaviyo').fallback, false);
  assert.equal(getAdapter('generic').fallback, false);
  const unknown = getAdapter('acme-mail');
  assert.equal(unknown.name, 'generic');
  assert.equal(unknown.fallback, true);
  assert.equal(unknown.capabilities().requested, 'acme-mail');
  assert.equal(getAdapter('constructor').fallback, true);
});

test('every adapter implements the contract and declares only recorded capabilities', () => {
  for (const name of listAdapters()) {
    const a = getAdapter(name);
    for (const fn of ['capabilities', 'check', 'mapEvents', 'transpile', 'emit']) assert.equal(typeof a[fn], 'function', `${name}.${fn}`);
    const c = a.capabilities();
    assert.equal(c.verified_on, VERIFIED_ON);
    assert.equal(c.verified_on, '2026-11-11');
    assert.deepEqual(c.schema_models, [1]);
    assert.deepEqual(Object.keys(c.step_types).sort(), ['branch', 'exit', 'send_email', 'wait']);
    assert.ok(c.sources.length > 0);
    if (name === 'shopify') assert.deepEqual([c.max_delay, c.max_delay_evidence], ['P90D', '[V][SH-8]']);
    else assert.equal(c.max_delay, null, 'the PRD records no maximum delay for this target');
  }
  const k = getAdapter('klaviyo').capabilities();
  assert.equal(k.template_syntax, 'klaviyo-django');
  assert.equal(k.template_extension, 'html');
  assert.equal(k.escapes_by_default, true);
  assert.deepEqual([k.workflow_api.flows.method, k.workflow_api.flows.path, k.workflow_api.flows.evidence], ['POST', '/api/flows', '[V][KL-5]']);
  assert.deepEqual([k.workflow_api.templates.path, k.workflow_api.templates.evidence], ['/api/templates', '[V][KL-7]']);
  const g = getAdapter('generic').capabilities();
  assert.equal(g.template_syntax, 'neutral');
  assert.equal(g.workflow_api, null);
  assert.equal(g.escapes_by_default, false);
});

test('klaviyo mappings: platform_map first, then the one PRD name, otherwise unmapped; events unmapped', () => {
  const wf = workflow('wf_abandoned_checkout');
  wf.variables.find((v) => v.path === 'checkout.recovery_url').platform_map = { klaviyo: 'event.checkout_url', shopify: 'checkout.url' };
  const before = clone(wf);
  const m = getAdapter('klaviyo').mapEvents(wf, { target: 'klaviyo', commerce: 'shopify' });
  assert.deepEqual(wf, before, 'the canonical workflow is not modified');
  const v = Object.fromEntries(m.variables.map((x) => [x.canonical, x]));
  assert.deepEqual([v['customer.first_name'].target_name, v['customer.first_name'].status], ['first_name', 'PRD §14.4']);
  assert.deepEqual([v['checkout.recovery_url'].target_name, v['checkout.recovery_url'].status], ['event.checkout_url', 'platform_map']);
  assert.deepEqual([v['checkout.total_price'].target_name, v['checkout.total_price'].status], ['checkout.total_price', UNMAPPED]);
  assert.deepEqual([v['checkout.line_items[].title'].target_name, v['checkout.line_items[].title'].status], ['title', UNMAPPED]);
  const trigger = m.events.find((e) => e.roles.includes('trigger'));
  assert.equal(trigger.canonical, 'checkout.abandoned');
  assert.equal(trigger.platform_name, UNMAPPED, 'the catalogue has no Klaviyo column');
  assert.equal(trigger.label, 'A checkout is abandoned');
  assert.equal(trigger.commerce_source.platform, 'shopify');
  assert.ok(m.events.some((e) => e.canonical === 'order.placed' && e.roles.includes('exit:order_placed')));
  assert.ok(m.events.every((e) => e.platform_name === UNMAPPED));
});

test('klaviyo transpile uses mapped names and Django-style tags; a rejected construct becomes a gap, not a file', () => {
  const k = getAdapter('klaviyo');
  const wf = workflow('wf_abandoned_checkout');
  const ok = k.transpile({ html: '<p>Hi {{ customer.first_name | default: "there" }}</p>', text: 'Hi {{ customer.first_name | default: "there" }}' }, { workflow: wf });
  assert.equal(ok.ok, true);
  assert.equal(ok.html, "<p>Hi {{ first_name|default:'there' }}</p>");
  assert.equal(ok.extension, 'html');
  assert.equal(checkSyntax(ok.html, 'klaviyo-django').ok, true);

  const bad = k.transpile({ html: '<p>{{ customer.first_name | truncate: 5 }}</p>', text: 'x' }, { workflow: wf });
  assert.equal(bad.ok, false);
  assert.equal(bad.html, null);
  const emails = [{ email_id: 'em_abandoned_checkout_1', lang: 'en', result: bad }];
  const gaps = k.check(wf, { target: 'klaviyo', emails });
  const g = gaps.find((x) => x.feature === 'template_construct');
  assert.ok(g && /em_abandoned_checkout_1\/en/.test(g.detail) && g.workaround);
  const out = k.emit(wf, { target: 'klaviyo', gaps, mapping: k.mapEvents(wf, {}), emails });
  assert.deepEqual(out.files.map((f) => f.path), ['payloads/flows/wf_abandoned_checkout.json']);
});

test('gap detection: fixture workflows on klaviyo and generic', () => {
  for (const name of ['klaviyo', 'generic']) {
    const a = getAdapter(name);
    const ac = a.check(workflow('wf_abandoned_checkout'), { target: name });
    assert.deepEqual(ac.map((g) => g.feature), ['trigger_availability', 'exit_condition', 'exit_condition'], name);
    assert.match(ac[0].detail, /derivable/);
    const oc = a.check(workflow('wf_order_confirmation'), { target: name });
    assert.deepEqual(oc.map((g) => g.feature), ['trigger_availability'], name);
    assert.match(oc[0].detail, /unknown/);
    for (const g of [...ac, ...oc]) assert.ok(g.workaround === null || g.workaround.length > 0);
  }
});

test('gap detection: wait beyond the cap, business-day wait, branch, unsupported schema model; canonical file untouched', () => {
  const capped = makeAdapter({
    name: 'capped', label: 'test target with a 90-day cap', syntax: 'neutral', events_platform: 'shopify',
    step_types: { wait: 'yes', send_email: 'yes', branch: 'no', exit: 'yes' }, max_delay: 'P90D', max_delay_evidence: '[test]',
    escapes_by_default: false, sources: ['test'], workarounds: { wait_cap: 'Chain two delays.' },
  });
  const wf = workflow('wf_abandoned_checkout');
  wf.steps.find((s) => s.id === 'wait_1').duration = 'P120D';
  Object.assign(wf.steps.find((s) => s.id === 'wait_2'), { duration: 'P2D', calendar: 'business_days' });
  wf.steps.push({ id: 'branch_1', type: 'branch', cases: [{ when: { fact: 'customer.is_vip', op: 'eq', value: true }, next: 'send_1' }], default: 'end' });
  wf.exit_conditions = [];
  const before = clone(wf);
  const gaps = capped.check(wf, {});
  assert.deepEqual(wf, before);
  assert.deepEqual(gaps.map((g) => g.feature), ['wait_exceeds_max_delay', 'business_day_wait', 'branch_step']);
  assert.match(gaps[0].detail, /P120D.*P90D/);
  assert.equal(gaps[0].workaround, 'Chain two delays.');
  assert.equal(gaps[1].workaround, null);
  assert.equal(gaps[2].workaround, null);
  // checkout.abandoned is native on the shopify column: no trigger gap. An unknown schema model is a gap.
  wf.schema_version = '2-0-0';
  assert.ok(capped.check(wf, {}).some((g) => g.feature === 'schema_model'));
  // Klaviyo: no cap recorded, so a long wait is not reported; a business-day wait is.
  const k = getAdapter('klaviyo').check(before, { target: 'klaviyo' }).map((g) => g.feature);
  assert.ok(!k.includes('wait_exceeds_max_delay') && k.includes('business_day_wait') && !k.includes('branch_step'));
  assert.ok(getAdapter('generic').check(before, {}).some((g) => g.feature === 'branch_step'));
});

test('IH-6: no network or browser import anywhere in the handoff code', () => {
  const lib = fs.readdirSync(path.join(KIT, 'lib')).filter((f) => /^(handoff|transpile).*\.mjs$/.test(f)).map((f) => path.join(KIT, 'lib', f));
  const adapters = fs.readdirSync(path.join(KIT, 'adapters')).filter((f) => f.endsWith('.mjs')).map((f) => path.join(KIT, 'adapters', f));
  const files = [...adapters, ...lib, path.join(KIT, 'commands', 'handoff.mjs'), path.join(KIT, 'lib', 'rules', 'handoff.mjs')];
  assert.ok(files.length >= 10);
  const banned = /^(node:)?(https?|http2|net|tls|dgram|dns|child_process|worker_threads)$|^(undici|playwright|node-fetch|axios)(\/|-|$)/;
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)) {
      assert.ok(!banned.test(m[1]), `${path.relative(KIT, file)} imports ${m[1]}`);
    }
    const codeOnly = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(codeOnly), `${path.relative(KIT, file)} uses a network API`);
  }
});

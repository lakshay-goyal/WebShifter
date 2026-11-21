// Track B: semantic workflow rules WF-01 … WF-14 and WFX-01 … WFX-11 (PRD §18.6; blueprint §3.5 acceptance tests).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, FIXTURES, KIT } from './helpers.mjs';
import { checkWorkflows, operatorProblem, isIanaTimeZone } from '../lib/rules/workflows.mjs';
import { parseDuration, conditionDepth, analyseGraph } from '../lib/workflow-graph.mjs';

const pkg = path.join(FIXTURES, 'package');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const fixture = () => ({
  plan: readJson(path.join(pkg, 'plan/email-plan.json')),
  profile: readJson(path.join(pkg, 'business-profile.json')),
  ac: readJson(path.join(pkg, 'workflows/wf_abandoned_checkout.workflow.json')),
  oc: readJson(path.join(pkg, 'workflows/wf_order_confirmation.workflow.json')),
});
const docsOf = (...wfs) => wfs.map((wf) => ({ rel: `workflows/${wf.workflow_id}.workflow.json`, wf }));
const run = (f, ...wfs) => checkWorkflows({ docs: docsOf(...(wfs.length ? wfs : [f.ac, f.oc])), plan: f.plan, profile: f.profile });
const ids = (findings, severity) => [...new Set(findings.filter((x) => !severity || x.severity === severity).map((x) => x.check))].sort();
const has = (findings, check, severity) => findings.some((x) => x.check === check && (!severity || x.severity === severity));
const skeleton = (name) => readJson(path.join(KIT, '..', 'skills/email-workflow-generator/assets/skeletons', `${name}.workflow.json`));

test('the Wave 0 fixture passes validate workflows with no findings at all', () => {
  const s = makeStore();
  const r = s.cli('validate', 'workflows', '--store', s.store, '--json');
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.findings, []);
  s.cleanup();
});

test('WG-7: each of the fifteen seeded invalid files is rejected with the expected rule ID', () => {
  const dir = path.join(FIXTURES, 'track-b/invalid-workflows');
  const { cases } = readJson(path.join(dir, 'expected.json'));
  assert.equal(cases.length, 15);
  const covered = new Set(cases.map((c) => c.check));
  for (let n = 1; n <= 13; n++) assert.ok(covered.has(`WF-${String(n).padStart(2, '0')}`), `WF-${n} is covered`);
  assert.ok(cases.filter((c) => c.check === 'WF-02').length > 1);
  for (const c of cases) {
    const s = makeStore();
    s.write(c.install_as, fs.readFileSync(path.join(dir, c.file), 'utf8'));
    const r = s.cli('validate', 'workflows', '--store', s.store, '--json');
    const hit = r.json.findings.find((f) => f.check === c.check && f.severity === c.severity && f.artifact === c.install_as);
    assert.ok(hit, `${c.file}: expected ${c.severity} ${c.check} on ${c.install_as}; got ${JSON.stringify(r.json.findings.map((f) => `${f.severity} ${f.check}`))}`);
    assert.equal(r.code, r.json.findings.some((f) => f.severity === 'critical') ? 1 : 0, c.file);
    if (c.severity === 'critical') assert.equal(r.code, 1, c.file);
    assert.equal(hit.owner_skill, 'email-workflow-generator');
    s.cleanup();
  }
});

test('WF-01: duplicate step, exit-condition and variable identifiers; one workflow_id in two files', () => {
  const f = fixture();
  f.ac.steps.push({ ...f.ac.steps[0] });
  f.ac.exit_conditions.push({ ...f.ac.exit_conditions[0] });
  f.ac.variables.push({ ...f.ac.variables[0] });
  const r = run(f).filter((x) => x.check === 'WF-01');
  assert.equal(r.length, 3);
  const g = fixture();
  const twice = checkWorkflows({ docs: [...docsOf(g.ac, g.oc), { rel: 'workflows/wf_copy.workflow.json', wf: structuredClone(g.oc) }], plan: g.plan, profile: g.profile });
  assert.ok(twice.some((x) => x.check === 'WF-01' && /used by 2 files/.test(x.message)));
});

test('WF-02: missing start, branch targets, and a workflow with no reachable exit', () => {
  const f = fixture();
  f.ac.start_at = 'nowhere';
  assert.ok(has(run(f), 'WF-02', 'critical'));
  const g = fixture();
  g.ac.steps.splice(3, 0, { id: 'split', type: 'branch', cases: [{ when: { fact: 'checkout.total_price', op: 'gte', value: 100 }, next: 'missing_step' }], default: 'send_2' });
  g.ac.steps[2].next = 'split';
  const r = run(g).filter((x) => x.check === 'WF-02');
  assert.equal(r.length, 1);
  assert.equal(r[0].location, '/steps/3/cases/0/next');
  assert.equal(analyseGraph(fixture().ac).ok, true);
});

test('WF-03: each plan email is sent by exactly one step across all workflows', () => {
  const f = fixture();
  f.oc.steps[0].email_id = 'em_abandoned_checkout_1'; // sent twice, belongs to another workflow, and the plan email is left unsent
  const r = run(f).filter((x) => x.check === 'WF-03').map((x) => x.message);
  assert.ok(r.some((m) => /belongs to workflow "wf_abandoned_checkout"/.test(m)));
  assert.ok(r.some((m) => /sent by more than one step/.test(m)));
  assert.ok(r.some((m) => /"em_order_confirmation_1" of this workflow is not sent/.test(m)));
  const missingPlan = checkWorkflows({ docs: docsOf(f.ac), plan: null, profile: f.profile });
  assert.ok(missingPlan.some((x) => x.check === 'WF-03' && x.artifact === 'plan/email-plan.json'));
});

test('WF-04 and WF-05: catalogue events everywhere; operators are type-checked against the registry', () => {
  const f = fixture();
  f.ac.trigger.derivation.from = 'checkout.begun';
  f.ac.integration.required_events.push('order.shipped_twice');
  f.ac.entry.filter.all.push({ fact: 'checkout.line_items', op: 'gt', value: 1 }); // array with gt
  f.ac.entry.filter.all.push({ fact: 'checkout.total_price', op: 'eq', value: 'cheap' }); // money with a string
  f.ac.entry.filter.all.push({ fact: 'checkout.email', op: 'exists', value: true }); // exists takes no value
  f.ac.exit_conditions[0].when.event_occurred.match = { 'customer.email': '$checkout.mail' };
  const r = run(f);
  assert.equal(r.filter((x) => x.check === 'WF-04').length, 2);
  assert.equal(r.filter((x) => x.check === 'WF-05').length, 4);
  assert.equal(operatorProblem('number', 'gte', 3), null);
  assert.equal(operatorProblem('array', 'contains', 'vip'), null);
  assert.equal(operatorProblem('string', 'in', ['a', 'b']), null);
  assert.equal(operatorProblem('boolean', 'eq', true), null);
  assert.equal(operatorProblem('duration', 'gt', 'P2D'), null);
  assert.match(operatorProblem('string', 'in', 'a'), /array literal/);
  assert.match(operatorProblem('boolean', 'gt', true), /cannot be applied/);
  assert.match(operatorProblem('number', 'eq', undefined), /needs a value/);
  const g = fixture();
  g.ac.guard.all.push({ fact: 'run.step_count', op: 'lt', value: 10 }, { fact: 'run.elapsed', op: 'lt', value: 'P3D' });
  assert.deepEqual(run(g), []);
});

test('WG-2: abandoned checkout has an order.placed exit, a consent guard and a dedupe key on the checkout ID', () => {
  const sk = skeleton('abandoned_checkout');
  assert.ok(sk.exit_conditions.some((e) => e.when.event_occurred?.event === 'order.placed'));
  assert.ok(sk.guard.all.some((c) => c.fact === 'consent.marketing_email' && c.op === 'eq' && c.value === true));
  assert.equal(sk.entry.dedupe_key, 'checkout.id');
  // …and the rules insist on each of them.
  const f = fixture();
  f.ac.exit_conditions = [];
  assert.ok(has(run(f), 'WF-07', 'critical'));
  const g = fixture();
  g.ac.guard = { any: [{ fact: 'consent.marketing_email', op: 'eq', value: true }, { fact: 'recipient.suppressed', op: 'eq', value: false }] }; // "any" is not a guard
  assert.ok(has(run(g), 'WF-06', 'critical'));
  const h = fixture();
  h.ac.entry.dedupe_key = 'checkout.token';
  assert.ok(has(run(h), 'WF-09', 'critical'));
  const m = fixture();
  m.ac.consent.by_market = m.ac.consent.by_market.filter((c) => c.market !== 'CA');
  assert.ok(run(m).some((x) => x.check === 'WF-06' && /market CA/.test(x.message)));
  const b = fixture();
  b.ac.consent.by_market[1] = { market: 'CA', basis: 'implied_consent' }; // the plan says express_opt_in with review
  assert.equal(run(b).filter((x) => x.check === 'WF-06').length, 2);
});

test('WG-3: order confirmation has no send window, no frequency cap and no marketing-consent guard', () => {
  const sk = skeleton('order_confirmation');
  assert.equal(sk.send_window, undefined);
  assert.equal(sk.frequency, undefined);
  assert.ok(!JSON.stringify(sk.guard).includes('consent.marketing_email'));
  const f = fixture();
  f.oc.frequency = { respect_global_cap: true };
  f.oc.guard.all.push({ fact: 'consent.marketing_email', op: 'eq', value: true });
  const r = run(f);
  assert.ok(has(r, 'WF-12', 'critical'));
  assert.ok(has(r, 'WFX-06', 'critical'));
  assert.deepEqual(ids(run(fixture())), []);
});

test('WG-4: changing one delay keeps the workflow valid and leaves sequence_summary alone', () => {
  const s = makeStore();
  const rel = 'workflows/wf_abandoned_checkout.workflow.json';
  const other = s.read('workflows/wf_order_confirmation.workflow.json');
  const wf = s.readJson(rel);
  const summary = JSON.stringify(wf.sequence_summary);
  wf.steps[0].duration = 'PT4H';
  wf.steps[0].timing_source = { kind: 'operator', note: 'Operator asked for four hours.' };
  wf.revision += 1;
  s.writeJson(rel, wf);
  const before = s.read(rel);
  const sum = s.cli('workflow', 'summarize', '--store', s.store, '--json');
  assert.equal(sum.code, 0);
  assert.deepEqual(sum.json.updated, []);
  assert.equal(s.read(rel), before);
  assert.equal(JSON.stringify(s.readJson(rel).sequence_summary), summary);
  assert.equal(s.readJson(rel).revision, 2);
  assert.equal(s.read('workflows/wf_order_confirmation.workflow.json'), other);
  const v = s.cli('validate', 'workflows', '--store', s.store, '--json');
  assert.equal(v.code, 0);
  assert.deepEqual(v.json.findings, []);
  s.cleanup();
});

test('WG-5: a B2B payment reminder with business-day delays validates', () => {
  const wf = skeleton('b2b_payment_reminder_overdue');
  wf.consent.by_market = [{ market: 'US', basis: 'not_required', evidence: 'LG-1' }];
  wf.trigger.availability = 'derivable';
  wf.steps = [
    { id: 'send_1', type: 'send_email', email_id: 'em_b2b_payment_reminder_3', next: 'wait_1' },
    { id: 'wait_1', type: 'wait', duration: 'P5D', calendar: 'business_days', next: 'send_2', timing_source: { kind: 'operator', note: 'Operator: second reminder after five business days.' } },
    { id: 'send_2', type: 'send_email', email_id: 'em_b2b_payment_reminder_4', next: 'end' },
    { id: 'end', type: 'exit', outcome: 'completed' },
  ];
  wf.sequence_summary = [{ step: 'send_1', email_id: 'em_b2b_payment_reminder_3', position: 1, of: 2 }, { step: 'send_2', email_id: 'em_b2b_payment_reminder_4', position: 2, of: 2 }];
  const plan = {
    markets: ['US'], platform: { commerce: 'custom', email: 'custom' },
    workflows: { [wf.workflow_id]: { scenario: wf.scenario, legal_class: 'transactional', trigger_event: 'invoice.overdue', email_ids: ['em_b2b_payment_reminder_3', 'em_b2b_payment_reminder_4'], consent_by_market: { US: { basis: 'not_required', review_required: false } }, timings: [] } },
    emails: { em_b2b_payment_reminder_3: { workflow_id: wf.workflow_id }, em_b2b_payment_reminder_4: { workflow_id: wf.workflow_id } },
  };
  const profile = { markets: { value: ['US'] }, platform: { commerce: { value: 'custom' } }, business_calendar: { timezone: 'Europe/Berlin', working_days: ['mon', 'tue', 'wed', 'thu', 'fri'] } };
  assert.equal(wf.steps[1].calendar, 'business_days');
  assert.deepEqual(checkWorkflows({ docs: docsOf(wf), plan, profile }), []);
  // Without a business calendar in the profile, or with a time component, the wait is questioned.
  delete profile.business_calendar;
  wf.steps[1].duration = 'PT36H';
  assert.equal(checkWorkflows({ docs: docsOf(wf), plan, profile }).filter((x) => x.check === 'WFX-04' && x.severity === 'warning').length, 2);
});

test('WF-08: priority, mutual exclusion or exclusive filters settle a shared trigger', () => {
  const twin = () => {
    const f = fixture();
    const b = structuredClone(f.ac);
    b.workflow_id = 'wf_abandoned_checkout_vip';
    b.steps.filter((s) => s.type === 'send_email').forEach((s, i) => { s.email_id = `em_abandoned_checkout_vip_${i + 1}`; });
    b.sequence_summary.forEach((s, i) => { s.email_id = `em_abandoned_checkout_vip_${i + 1}`; });
    f.plan.workflows[b.workflow_id] = { ...f.plan.workflows.wf_abandoned_checkout, email_ids: ['em_abandoned_checkout_vip_1', 'em_abandoned_checkout_vip_2'] };
    f.plan.emails.em_abandoned_checkout_vip_1 = { workflow_id: b.workflow_id };
    f.plan.emails.em_abandoned_checkout_vip_2 = { workflow_id: b.workflow_id };
    return { f, b };
  };
  let { f, b } = twin();
  let r = run(f, f.ac, b, f.oc);
  assert.deepEqual(ids(r), ['WF-08']);
  assert.equal(r.length, 2);
  assert.ok(r.every((x) => x.severity === 'warning'));
  ({ f, b } = twin());
  f.ac.priority = 2; b.priority = 1;
  assert.deepEqual(run(f, f.ac, b, f.oc), []);
  ({ f, b } = twin());
  b.mutually_exclusive_with = ['wf_abandoned_checkout'];
  assert.deepEqual(run(f, f.ac, b, f.oc), []);
  ({ f, b } = twin());
  f.ac.variables.push({ path: 'customer.is_vip', type: 'boolean', required: false, source: 'customer_profile', pii: 'none', context: [] });
  b.variables.push({ path: 'customer.is_vip', type: 'boolean', required: false, source: 'customer_profile', pii: 'none', context: [] });
  f.ac.entry.filter.all.push({ fact: 'customer.is_vip', op: 'eq', value: false });
  b.entry.filter.all.push({ fact: 'customer.is_vip', op: 'eq', value: true });
  assert.deepEqual(run(f, f.ac, b, f.oc), []);
});

test('WF-10: total duration against max_duration; WF-13: durations and time zones', () => {
  const f = fixture();
  f.ac.max_duration = 'PT12H';
  const r = run(f);
  assert.deepEqual(ids(r), ['WF-10']);
  assert.equal(r[0].severity, 'warning');
  const g = fixture();
  g.ac.steps[2].duration = 'P400D';
  g.ac.entry.reentry.min_interval = 'P0D';
  g.ac.exit_conditions[0].when.event_occurred.since = 'P7Dx';
  g.ac.max_duration = 'P2Y';
  assert.equal(run(g).filter((x) => x.check === 'WF-13' && x.severity === 'critical').length, 4);
  assert.deepEqual(parseDuration('P1DT12H'), { ok: true, seconds: 129600, negative: false, hasTime: true });
  assert.equal(parseDuration('P2W').seconds, 14 * 86400);
  assert.equal(parseDuration('-P3D').negative, true);
  for (const bad of ['P', 'PT', '1 hour', 'P1H', 'PT1D', 'P1W2D', '', null]) assert.equal(parseDuration(bad).ok, false, String(bad));
  for (const tz of ['America/Toronto', 'Europe/Berlin', 'UTC', 'Asia/Kolkata']) assert.equal(isIanaTimeZone(tz), true, tz);
  for (const tz of ['Mars/Olympus_Mons', 'EST5', '+02:00', 'Berlin', '', undefined]) assert.equal(isIanaTimeZone(tz), false, String(tz));
});

test('WF-11: required variables need a source the event or the profile can supply', () => {
  const f = fixture();
  f.ac.variables.push(
    { path: 'promo.code', type: 'string', required: true, source: 'event', pii: 'none' }, // invented to make copy easier
    { path: 'checkout.shop_name', type: 'string', required: true, source: 'store', pii: 'none' },
    { path: 'order.owner_name', type: 'string', required: true, source: 'customer_profile', pii: 'personal' },
    { path: 'checkout.score', type: 'number', required: true, source: 'computed', pii: 'none' },
    { path: 'checkout.score_explained', type: 'number', required: true, source: 'computed', pii: 'none', description: 'Sum of line item quantities.' },
    { path: 'promo.banner', type: 'string', required: false, fallback: '', source: 'event', pii: 'none' }, // optional: not this rule's business
  );
  const r = run(f).filter((x) => x.check === 'WF-11');
  assert.equal(r.length, 4);
  assert.ok(r.every((x) => x.severity === 'critical'));
});

test('WF-14: assumed timings must be confirmed, in the workflow and in the plan', () => {
  const f = fixture();
  f.ac.steps[0].timing_source = { kind: 'assumption', confirmed: false };
  let r = run(f);
  assert.deepEqual(ids(r), ['WF-14']);
  assert.equal(r[0].severity, 'warning');
  f.ac.steps[0].timing_source.confirmed = true;
  assert.deepEqual(run(f), []);
  f.plan.workflows.wf_abandoned_checkout.timings[0] = { id: 'wait_1', value: 'PT1H', basis: 'assumption', confirmed: false };
  assert.deepEqual(ids(run(f)), ['WF-14']);
  const g = fixture();
  g.plan.workflows.wf_order_confirmation.timings = [{ id: 'trigger_offset', value: 'P3D', basis: 'assumption', confirmed: false }];
  r = run(g);
  assert.deepEqual(ids(r), ['WF-14']);
  assert.equal(r[0].artifact, 'workflows/wf_order_confirmation.workflow.json');
});

test('WFX rules: timing source, nesting depth, platform names, suppression, plan agreement, footer, summary, idempotency key', () => {
  const f = fixture();
  delete f.ac.steps[0].timing_source;
  delete f.ac.steps[2].timing_source.evidence;
  assert.equal(run(f).filter((x) => x.check === 'WFX-01' && x.severity === 'critical').length, 2);

  const deep = { all: [{ any: [{ not: { all: [{ fact: 'checkout.total_price', op: 'gt', value: 1 }] } }] }] };
  assert.equal(conditionDepth(deep), 4);
  assert.equal(conditionDepth({ all: [{ any: [{ not: { fact: 'checkout.total_price', op: 'gt', value: 1 } }] }] }), 3);
  const g = fixture();
  g.ac.entry.filter = deep;
  assert.deepEqual(ids(run(g), 'critical'), ['WFX-02']);

  const p = fixture();
  p.ac.integration.notes = 'Recovery URL comes from the Shopify checkout object; Klaviyo sends it.';
  p.ac.variables[0].platform_map = { klaviyo: 'first_name' }; // filled by handoff: allowed
  const names = run(p);
  assert.deepEqual(ids(names), ['WFX-03']);
  assert.equal(names.length, 1);
  assert.equal(names[0].location, '/integration/notes');

  const q = fixture();
  q.ac.guard = { all: [{ fact: 'consent.marketing_email', op: 'eq', value: true }] };
  q.oc.guard = { all: [{ fact: 'order.total_price', op: 'gt', value: 0 }] };
  const sup = run(q).filter((x) => x.check === 'WFX-05');
  assert.deepEqual(sup.map((x) => x.severity).sort(), ['critical', 'warning']);

  const h = fixture();
  h.ac.legal_class = 'transactional';
  delete h.ac.send_window; delete h.ac.frequency;
  h.ac.guard = { all: [{ fact: 'recipient.suppressed', op: 'eq', value: false }] };
  h.oc.scenario = 'order_update';
  h.oc.trigger.event = 'order.paid';
  assert.equal(run(h).filter((x) => x.check === 'WFX-07').length, 3);

  const k = fixture();
  k.ac.consent.footer_requirements = ['sender_identity', 'unsubscribe_link'];
  k.ac.consent.unsubscribe = 'not_required';
  k.oc.consent.footer_requirements = ['postal_address']; // Canada: identification and unsubscribe on transactional email too
  k.oc.variables = k.oc.variables.filter((v) => v.path !== 'store.postal_address');
  const foot = run(k).filter((x) => x.check === 'WFX-08');
  assert.equal(foot.length, 4);
  assert.ok(foot.some((x) => /postal_address, preferences_link/.test(x.message)));
  assert.ok(foot.some((x) => /sender_identity, unsubscribe_link/.test(x.message)));
  assert.ok(foot.some((x) => /store\.postal_address/.test(x.message)));

  const m = fixture();
  m.ac.sequence_summary[1].position = 1;
  delete m.oc.sequence_summary;
  assert.equal(run(m).filter((x) => x.check === 'WFX-09' && x.severity === 'critical').length, 2);

  const n = fixture();
  n.ac.trigger.availability = 'custom';
  delete n.ac.integration.notes;
  n.ac.error_handling.idempotency_key = '{workflow_id}:{checkout.id}';
  const w = run(n);
  assert.equal(w.filter((x) => x.check === 'WFX-10').length, 2);
  assert.equal(w.filter((x) => x.check === 'WFX-11').length, 1);
  assert.ok(w.every((x) => x.severity === 'warning'));
});

test('schema-invalid workflow files are reported by schema only, and the stage cannot be recorded', () => {
  const s = makeStore();
  const wf = s.readJson('workflows/wf_abandoned_checkout.workflow.json');
  wf.steps[0].duration = 'one hour';
  s.writeJson('workflows/wf_abandoned_checkout.workflow.json', wf);
  const r = s.cli('validate', 'workflows', '--store', s.store, '--json');
  assert.equal(r.code, 1);
  assert.ok(r.json.findings.every((f) => f.check === 'SCHEMA' || f.artifact !== 'workflows/wf_abandoned_checkout.workflow.json'));
  s.cleanup();
});

test('agency runtime login is a catalogue event and is custom on both boilerplates', () => {
  const catalogue = readJson(path.join(KIT, 'catalogue/events.json'));
  assert.equal(catalogue.events['customer.login'].subject, 'customer');
  assert.equal(catalogue.events['customer.login'].platforms.shopify.availability, 'custom');
  assert.equal(catalogue.events['customer.login'].platforms.woocommerce.availability, 'custom');
  const f = fixture();
  f.oc.trigger = { event: 'customer.login', subject: 'customer', availability: 'custom' };
  f.oc.integration.required_events = ['customer.login'];
  assert.ok(!has(run(f), 'WF-04', 'critical'));
});

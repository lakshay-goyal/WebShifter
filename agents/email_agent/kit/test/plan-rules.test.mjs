// Track B: semantic plan rules PLAN-01 … PLAN-12 (blueprint §3.4 checklist and acceptance tests) and the scenario library.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, FIXTURES, KIT } from './helpers.mjs';
import { checkPlan, SECURITY_FUNCTIONS } from '../lib/rules/plan.mjs';

const pkg = path.join(FIXTURES, 'package');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const fixture = () => ({ plan: readJson(path.join(pkg, 'plan/email-plan.json')), profile: readJson(path.join(pkg, 'business-profile.json')) });
const run = (f) => checkPlan({ plan: f.plan, profile: f.profile, store: 'northwind-coffee' });
const of = (findings, check, severity) => findings.filter((x) => x.check === check && (!severity || x.severity === severity));
const ids = (findings, severity) => [...new Set(findings.filter((x) => !severity || x.severity === severity).map((x) => x.check))].sort();
const library = readJson(path.join(KIT, 'lib/plan-scenarios.json'));
const catalogue = readJson(path.join(KIT, 'catalogue/events.json'));
const REFS = path.join(KIT, '..', 'skills/email-strategy-planner/references');

/** Add a planned workflow with one email to a fixture plan. */
function addWorkflow(f, scenario, { wid = `wf_${scenario}`, legal = 'commercial', event, email = {}, workflow = {} } = {}) {
  const eid = `em_${scenario}_1`;
  f.plan.scenarios[scenario] = { decision: 'included', reason: 'Test.', workflow_ids: [wid] };
  f.plan.workflows[wid] = {
    scenario, legal_class: legal, trigger_event: event, availability: 'unknown', email_ids: [eid], timings: [],
    consent_by_market: Object.fromEntries(f.plan.markets.map((m) => [m, legal === 'commercial'
      ? { basis: 'express_opt_in', review_required: false } : { basis: 'not_required', review_required: false }])),
    ...workflow,
  };
  f.plan.emails[eid] = {
    workflow_id: wid, purpose: 'Test.', legal_class: legal, legal_test_applied: legal === 'commercial' ? 4 : 2,
    classification_inputs: { function: 'lifecycle', sender_persona: 'brand', desired_action: 'visit', urgency: 'low', module_count: 1, has_offer: false },
    presentation_tier: legal === 'commercial' ? 'T2' : 'T1', tier_rule_applied: legal === 'commercial' ? 5 : 2, languages: ['en'], motion: 'none', ...email,
  };
  return eid;
}

test('the Wave 0 fixture passes validate plan with no findings at all', () => {
  const s = makeStore();
  const r = s.cli('validate', 'plan', '--store', s.store, '--json');
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.findings, []);
  s.cleanup();
});

test('PLAN-01: every library scenario needs a decision; unknown and misplaced scenarios are questioned', () => {
  const f = fixture();
  delete f.plan.scenarios.winback;
  f.plan.scenarios.quiz_followup = { decision: 'excluded', reason: 'Not a library scenario.' };
  f.plan.scenario_library_version = '0.9.0';
  const r = run(f);
  assert.equal(of(r, 'PLAN-01', 'critical').length, 1);
  assert.match(of(r, 'PLAN-01', 'critical')[0].message, /winback/);
  assert.equal(of(r, 'PLAN-01', 'warning').length, 2);
  const g = fixture();
  addWorkflow(g, 'b2b_lead_nurture', { event: 'lead.captured', email: { classification_inputs: { function: 'nurture', sender_persona: 'brand', desired_action: 'visit', urgency: 'low', module_count: 1, has_offer: false } } });
  assert.ok(of(run(g), 'PLAN-01', 'warning').some((x) => /B2B scenario/.test(x.message)));
  // The rule is driven by the whole library: all thirty scenarios.
  const empty = fixture();
  empty.plan.scenarios = {}; empty.plan.workflows = {}; empty.plan.emails = {}; empty.plan.compliance_flags = [];
  assert.equal(of(run(empty), 'PLAN-01', 'critical').length, 30);
});

test('PLAN-02 and PLAN-03: scenarios, workflows and emails cross-reference correctly', () => {
  const f = fixture();
  f.plan.scenarios.abandoned_checkout.workflow_ids = [];
  f.plan.scenarios.browse_abandonment.workflow_ids = ['wf_missing'];
  const r = run(f);
  assert.equal(of(r, 'PLAN-02', 'critical').length, 4); // included without workflow; excluded with workflows; undefined workflow; orphan workflow
  const g = fixture();
  g.plan.workflows.wf_abandoned_checkout.email_ids = ['em_abandoned_checkout_1', 'em_ghost_1'];
  g.plan.emails.em_abandoned_checkout_2.languages = ['en', 'fr'];
  g.plan.emails.em_order_confirmation_1.workflow_id = 'wf_abandoned_checkout';
  const r3 = of(run(g), 'PLAN-03', 'critical').map((x) => x.message);
  assert.ok(r3.some((m) => /em_ghost_1/.test(m)));
  assert.ok(r3.some((m) => /"em_abandoned_checkout_2" is not listed in any workflow/.test(m)));
  assert.ok(r3.some((m) => /language\(s\) fr/.test(m)));
  assert.ok(r3.some((m) => /names workflow "wf_abandoned_checkout" but is listed under "wf_order_confirmation"/.test(m)));
  // One legal class per workflow.
  const h = fixture();
  h.plan.emails.em_abandoned_checkout_2 = { ...h.plan.emails.em_abandoned_checkout_2, legal_class: 'transactional', legal_test_applied: 2, presentation_tier: 'T1', tier_rule_applied: 2 };
  assert.ok(of(run(h), 'PLAN-03', 'critical').some((x) => /exactly one legal class/.test(x.message)));
});

test('PLAN-04: trigger events come from the catalogue', () => {
  const f = fixture();
  f.plan.workflows.wf_abandoned_checkout.trigger_event = 'checkout.forgotten';
  f.plan.workflows.wf_order_confirmation.availability = 'custom';
  const r = run(f);
  assert.equal(of(r, 'PLAN-04', 'critical').length, 1);
  assert.equal(of(r, 'PLAN-04', 'warning').length, 1);
  const g = fixture();
  g.plan.workflows.wf_order_confirmation.trigger_event = 'order.paid'; // a catalogue event, but not the library trigger
  assert.deepEqual(ids(run(g)), ['PLAN-04']);
});

test('SP-4: an order confirmation is transactional, T1, legal test 2, tier rule 2 — and nothing else passes', () => {
  const ok = fixture();
  const e = ok.plan.emails.em_order_confirmation_1;
  assert.deepEqual([e.legal_class, e.presentation_tier, e.legal_test_applied, e.tier_rule_applied], ['transactional', 'T1', 2, 2]);
  assert.deepEqual(run(ok), []);
  const mutate = (change) => { const f = fixture(); change(f.plan.emails.em_order_confirmation_1); return run(f); };
  assert.deepEqual(ids(mutate((x) => { x.legal_test_applied = 4; }), 'critical'), ['PLAN-05']);
  assert.deepEqual(ids(mutate((x) => { x.tier_rule_applied = 5; }), 'critical'), ['PLAN-06']);
  assert.deepEqual(ids(mutate((x) => { x.presentation_tier = 'T2'; }), 'critical'), ['PLAN-06']);
  assert.ok(ids(mutate((x) => { x.presentation_tier = 'T3'; }), 'critical').includes('PLAN-07'));
  assert.ok(ids(mutate((x) => { x.presentation_tier = 'T3'; x.tier_override = { from: 'T1', reason: 'Operator wants a showcase.' }; }), 'critical').includes('PLAN-07')); // no override lifts the prohibition
  assert.deepEqual(ids(mutate((x) => { x.classification_inputs.has_offer = true; }), 'critical'), ['PLAN-05', 'PLAN-11']);
  // A documented override to T2 is accepted.
  assert.deepEqual(mutate((x) => { x.presentation_tier = 'T2'; x.tier_override = { from: 'T1', reason: 'Operator wants the branded layout.' }; }), []);
});

test('PLAN-05 and PLAN-06: classifications are re-applied wherever the inputs decide them', () => {
  // A library-commercial scenario cannot be classed transactional.
  const f = fixture();
  Object.assign(f.plan.emails.em_abandoned_checkout_1, { legal_class: 'transactional', legal_test_applied: 2, presentation_tier: 'T1', tier_rule_applied: 2 });
  assert.ok(of(run(f), 'PLAN-05', 'critical').some((x) => /library classes commercial/.test(x.message)));
  // Security functions: legal test 1, tier rule 1.
  assert.ok(SECURITY_FUNCTIONS.includes('password_reset'));
  const g = fixture();
  addWorkflow(g, 'password_reset', { legal: 'transactional', event: 'customer.password_reset_requested',
    email: { classification_inputs: { function: 'password_reset', sender_persona: 'system', desired_action: 'reset_password', urgency: 'high', module_count: 0, has_offer: false } } });
  const sec = run(g);
  assert.equal(of(sec, 'PLAN-05', 'critical').length, 1);
  assert.equal(of(sec, 'PLAN-06', 'critical').length, 1);
  Object.assign(g.plan.emails.em_password_reset_1, { legal_test_applied: 1, tier_rule_applied: 1 });
  assert.deepEqual(ids(run(g), 'critical'), []);
  // Tier rules 3 and 4 have preconditions; modifiers explain a different tier.
  const t = fixture();
  const e = t.plan.emails.em_abandoned_checkout_2;
  Object.assign(e, { presentation_tier: 'T4', tier_rule_applied: 3 });
  assert.equal(of(run(t), 'PLAN-06', 'critical').length, 1); // sender is the brand, not a person or team
  e.classification_inputs.sender_persona = 'named_person';
  assert.deepEqual(run(t), []);
  Object.assign(e, { presentation_tier: 'T3', tier_rule_applied: 4 });
  assert.equal(of(run(t), 'PLAN-06', 'critical').length, 1); // one module only
  e.classification_inputs.module_count = 3;
  assert.deepEqual(run(t), []);
  e.classification_inputs.urgency = 'high';
  assert.equal(of(run(t), 'PLAN-06', 'critical').length, 1); // high urgency caps at T2
  Object.assign(e, { presentation_tier: 'T2', tier_modifier: 'Urgency is high: capped at T2.' });
  assert.deepEqual(run(t), []);
  Object.assign(e, { presentation_tier: 'T4', tier_rule_applied: 5, tier_modifier: 'Deliberate change of register.' });
  assert.equal(of(run(t), 'PLAN-06', 'critical').length, 1); // only step 3 or later, or B2B sales follow-ups
  e.classification_inputs.sequence_position = 3;
  assert.deepEqual(run(t), []);
  delete e.tier_modifier;
  assert.equal(of(run(t), 'PLAN-06', 'critical').length, 1); // a different tier needs a recorded modifier
});

test('SP-2 style: in a B2B plan sales follow-ups are T4 and nothing is T3', () => {
  const f = fixture();
  f.plan.business_model = 'b2b'; f.profile.business_model.value = 'b2b';
  const eid = addWorkflow(f, 'b2b_quote_followup', { event: 'b2b.quote_sent', workflow: { timings: [{ id: 'wait_1', value: 'P2D', calendar: 'business_days', basis: 'assumption', confirmed: false }] },
    email: { presentation_tier: 'T4', tier_rule_applied: 3, classification_inputs: { function: 'sales_followup', sender_persona: 'named_person', desired_action: 'reply', urgency: 'medium', module_count: 0, has_offer: false } } });
  let r = run(f);
  assert.deepEqual(ids(r, 'critical'), []);
  assert.equal(of(r, 'PLAN-10', 'info').length, 1); // the assumed timing is listed for Gate 2
  Object.assign(f.plan.emails[eid], { tier_rule_applied: 5, tier_modifier: 'B2B sales follow-up becomes T4.' });
  assert.deepEqual(ids(run(f), 'critical'), []);
  Object.assign(f.plan.emails[eid], { presentation_tier: 'T3', tier_rule_applied: 4, classification_inputs: { ...f.plan.emails[eid].classification_inputs, module_count: 3 } });
  delete f.plan.emails[eid].tier_modifier;
  r = of(run(f), 'PLAN-06', 'critical');
  assert.ok(r.some((x) => /B2B modifier/.test(x.message)));
});

test('SP-3: with markets US and DE, abandoned checkout needs express opt-in and a review flag for DE', () => {
  const f = fixture();
  f.plan.markets = ['US', 'DE']; f.profile.markets.value = ['US', 'DE'];
  const de = (basis, review) => {
    f.plan.workflows.wf_abandoned_checkout.consent_by_market = { US: { basis: 'opt_out_regime', evidence: 'LG-1', review_required: false }, DE: { basis, evidence: 'LG-2', review_required: review } };
    f.plan.workflows.wf_order_confirmation.consent_by_market = { US: { basis: 'not_required', review_required: false }, DE: { basis: 'not_required', review_required: false } };
    f.plan.compliance_flags = [{ workflow_id: 'wf_abandoned_checkout', market: 'DE', reason: 'Express opt-in required; flagged for legal review.' }];
    return run(f);
  };
  assert.deepEqual(de('express_opt_in', true), []);
  assert.deepEqual(ids(de('express_opt_in', false), 'critical'), ['PLAN-08']);
  assert.deepEqual(ids(de('soft_opt_in', true), 'critical'), ['PLAN-08']);
  assert.deepEqual(ids(de('opt_out_regime', true), 'critical'), ['PLAN-08']); // contradicts the matrix row for Germany as well
  // A commercial workflow needs a basis for every profile market; "not_required" is never one.
  delete f.plan.workflows.wf_abandoned_checkout.consent_by_market.DE;
  assert.ok(of(run(f), 'PLAN-08', 'critical').some((x) => /no consent basis for market DE/.test(x.message)));
  const g = fixture();
  g.plan.workflows.wf_abandoned_checkout.consent_by_market.US.basis = 'not_required';
  assert.deepEqual(ids(run(g), 'critical'), ['PLAN-08']);
  const h = fixture();
  h.plan.workflows.wf_abandoned_checkout.consent_by_market.US.basis = 'corporate_subscriber_exempt';
  assert.deepEqual(ids(run(h), 'critical'), ['PLAN-08']);
});

test('PLAN-09: a market outside the launch matrix (US, UK, CA, DE) always carries review_required', () => {
  const f = fixture();
  f.plan.markets = ['US', 'CA', 'FR']; f.profile.markets.value = ['US', 'CA', 'FR'];
  f.plan.workflows.wf_abandoned_checkout.consent_by_market.FR = { basis: 'soft_opt_in', evidence: 'LG-8', review_required: false };
  f.plan.workflows.wf_order_confirmation.consent_by_market.FR = { basis: 'not_required', review_required: false };
  let r = run(f);
  assert.equal(of(r, 'PLAN-09', 'critical').length, 2); // both workflows, transactional included
  assert.equal(of(r, 'PLAN-09', 'warning').length, 1); // strictest known basis
  f.plan.workflows.wf_abandoned_checkout.consent_by_market.FR = { basis: 'express_opt_in', evidence: 'LG-8', review_required: true };
  f.plan.workflows.wf_order_confirmation.consent_by_market.FR.review_required = true;
  r = run(f);
  assert.deepEqual(ids(r, 'critical'), []);
  assert.equal(of(r, 'PLAN-09', 'warning').length, 2); // flagged, but not yet listed in compliance_flags
  f.plan.compliance_flags.push({ workflow_id: 'wf_abandoned_checkout', market: 'FR', reason: 'Unverified market.' }, { workflow_id: 'wf_order_confirmation', market: 'FR', reason: 'Unverified market.' });
  assert.deepEqual(run(f), []);
  // UK and GB both name the United Kingdom row.
  for (const uk of ['GB', 'UK']) {
    const g = fixture();
    g.plan.markets = ['US', 'CA', uk]; g.profile.markets.value = ['US', 'CA', uk];
    g.plan.workflows.wf_abandoned_checkout.consent_by_market[uk] = { basis: 'soft_opt_in', evidence: 'LG-3', review_required: false };
    g.plan.workflows.wf_order_confirmation.consent_by_market[uk] = { basis: 'not_required', review_required: false };
    assert.deepEqual(run(g), [], uk);
  }
});

test('PLAN-10: timings are listed with their basis, and an assumption is never dressed up as a vendor recommendation', () => {
  const f = fixture();
  f.plan.workflows.wf_abandoned_checkout.timings = [];
  assert.deepEqual(ids(run(f), 'critical'), ['PLAN-10']);
  const g = fixture();
  delete g.plan.workflows.wf_abandoned_checkout.timings[0].evidence;
  g.plan.workflows.wf_abandoned_checkout.timings[1].evidence = 'KL-99';
  assert.equal(of(run(g), 'PLAN-10', 'critical').length, 2);
  const h = fixture();
  addWorkflow(h, 'cross_sell', { event: 'order.placed', workflow: { timings: [{ id: 'wait_1', value: 'P14D', basis: 'vendor_recommendation', evidence: 'KL-2', confirmed: true }] } });
  const r = of(run(h), 'PLAN-10', 'critical');
  assert.equal(r.length, 1);
  assert.match(r[0].message, /no vendor source for "cross_sell"/);
  h.plan.workflows.wf_cross_sell.timings = [{ id: 'wait_1', value: 'P14D', basis: 'assumption', confirmed: false }, { id: 'wait_1', value: 'P0D', basis: 'operator', confirmed: true }];
  const again = run(h);
  assert.equal(of(again, 'PLAN-10', 'critical').length, 2); // duplicate ID; zero duration
  assert.equal(of(again, 'PLAN-10', 'info').length, 1); // listed for confirmation at Gate 2
});

test('PLAN-11: no offer and no programme rules without a usable fact, unless the plan lists the gap', () => {
  const f = fixture();
  f.plan.emails.em_abandoned_checkout_2.classification_inputs.has_offer = true;
  assert.deepEqual(ids(run(f), 'critical'), ['PLAN-11']);
  f.profile.facts.push({ id: 'fact_welcome_discount', category: 'discount', value: 'Ten percent off a first order.', status: 'user_provided' });
  assert.deepEqual(run(f), []);
  const g = fixture();
  g.plan.scenarios.loyalty_referral = { decision: 'included', reason: 'Operator request.', workflow_ids: ['wf_loyalty_referral_tier_changed'] };
  addWorkflow(g, 'loyalty_referral', { wid: 'wf_loyalty_referral_tier_changed', event: 'loyalty.tier_changed' });
  assert.deepEqual(ids(run(g), 'critical'), ['PLAN-11']);
  g.plan.operator_supplies = [{ item: 'Loyalty programme rules', needed_for: ['loyalty_referral'], status: 'missing' }];
  assert.deepEqual(ids(run(g), 'critical'), []);
  g.plan.operator_supplies[0].needed_for = ['loyalty'];
  assert.equal(of(run(g), 'PLAN-11', 'warning').length, 1);
});

test('PLAN-12: the plan agrees with the profile, including operator exclusions (SP-6)', () => {
  const f = fixture();
  assert.equal(f.plan.scenarios.browse_abandonment.decision, 'excluded');
  f.profile.requirements.excluded_scenarios = ['browse_abandonment', 'abandoned_checkout'];
  f.profile.requirements.requested_scenarios = ['winback'];
  f.profile.languages.value = ['en', 'fr'];
  f.profile.platform.commerce.value = 'woocommerce';
  f.plan.business_model = 'both';
  const r = of(run(f), 'PLAN-12', 'critical');
  assert.equal(r.length, 5);
  assert.equal(of(checkPlan({ plan: fixture().plan, profile: fixture().profile, store: 'another-store' }), 'PLAN-12', 'critical').length, 1);
  // Without a profile the plan's own header is used and no profile rule fires.
  assert.deepEqual(checkPlan({ plan: fixture().plan, profile: null }), []);
});

test('the scenario library JSON and the planner\'s Markdown library say the same thing (PRD §11.3)', () => {
  const rows = new Map();
  for (const file of ['scenario-library-b2c.md', 'scenario-library-b2b.md']) {
    const group = file.includes('b2b') ? 'b2b' : 'b2c_shared';
    for (const line of fs.readFileSync(path.join(REFS, file), 'utf8').split('\n')) {
      if (!/^\| `[a-z0-9_]+` \|/.test(line)) continue;
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      assert.equal(cells.length, 7, line);
      rows.set(cells[0].replace(/`/g, ''), { group, cells });
    }
  }
  assert.deepEqual([...rows.keys()].sort(), library.scenarios.map((s) => s.id).sort());
  const ticks = (cell) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  for (const sc of library.scenarios) {
    const { group, cells } = rows.get(sc.id);
    assert.equal(group, sc.group, sc.id);
    assert.deepEqual(ticks(cells[1]), sc.trigger_events, `${sc.id}: trigger events`);
    if (sc.trigger_note) assert.ok(cells[1].includes(sc.trigger_note), `${sc.id}: trigger note`);
    assert.equal(cells[2], sc.default_sequence, `${sc.id}: default sequence (with its evidence tags)`);
    assert.equal(cells[3], sc.exit_condition, `${sc.id}: exit condition`);
    assert.equal(cells[4], sc.legal_class_note ?? `${sc.legal_class[0].toUpperCase()}${sc.legal_class.slice(1)}`, `${sc.id}: legal class`);
    assert.equal(cells[5].replace(/`/g, ''), sc.prerequisites, `${sc.id}: prerequisites`);
    assert.deepEqual(ticks(cells[6]), sc.workflows.map((w) => w.skeleton), `${sc.id}: skeletons`);
    for (const ev of sc.trigger_events) assert.ok(catalogue.events[ev], `${ev} is a catalogue event`);
    // Evidence tags survive: a vendor timing names its source, an assumption is marked [A].
    if (sc.timing_basis === 'vendor_recommendation') for (const id of sc.timing_evidence) assert.ok(sc.default_sequence.includes(`[${id}]`), `${sc.id} cites ${id}`);
    if (sc.timing_basis === 'assumption') assert.ok(sc.default_sequence.includes('[A]'), `${sc.id} is marked [A]`);
  }
  const text = fs.readFileSync(path.join(REFS, 'scenario-library-b2c.md'), 'utf8');
  assert.ok(text.includes(`Library version: ${library.version}`));
});

// Track B: `workflow summarize` and the workflow skeletons.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, FIXTURES, KIT } from './helpers.mjs';
import { deriveSequenceSummary } from '../lib/workflow-graph.mjs';
import { checkWorkflows, PLATFORM_NAMES } from '../lib/rules/workflows.mjs';
import { validateFile } from '../lib/schema.mjs';

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const SKELETONS = path.join(KIT, '..', 'skills/email-workflow-generator/assets/skeletons');
const library = readJson(path.join(KIT, 'lib/plan-scenarios.json'));
const catalogue = readJson(path.join(KIT, 'catalogue/events.json'));
const AC = 'workflows/wf_abandoned_checkout.workflow.json';

test('summarize reproduces the fixture summaries exactly and rewrites nothing', () => {
  const s = makeStore();
  const before = Object.fromEntries(['wf_abandoned_checkout', 'wf_order_confirmation'].map((id) => [id, s.read(`workflows/${id}.workflow.json`)]));
  for (const [id, text] of Object.entries(before)) {
    const wf = JSON.parse(text);
    assert.deepEqual(deriveSequenceSummary(wf), { ok: true, summary: wf.sequence_summary }, id);
  }
  const r = s.cli('workflow', 'summarize', '--store', s.store, '--json');
  assert.equal(r.code, 0);
  assert.deepEqual(r.json.updated, []);
  assert.equal(r.json.unchanged.length, 2);
  for (const [id, text] of Object.entries(before)) assert.equal(s.read(`workflows/${id}.workflow.json`), text, id);
  s.cleanup();
});

test('summarize derives a missing or stale summary, changes nothing else, and is idempotent', () => {
  const s = makeStore();
  const original = s.readJson(AC);
  const stale = structuredClone(original);
  stale.sequence_summary = [{ step: 'send_1', email_id: 'em_abandoned_checkout_1', position: 9, of: 9 }];
  s.writeJson(AC, stale);
  const oc = s.readJson('workflows/wf_order_confirmation.workflow.json');
  const { sequence_summary: removed, ...withoutSummary } = oc;
  s.writeJson('workflows/wf_order_confirmation.workflow.json', withoutSummary);

  const check = s.cli('workflow', 'summarize', '--store', s.store, '--check', '--json');
  assert.equal(check.code, 1);
  assert.equal(check.json.out_of_date.length, 2);
  assert.deepEqual(s.readJson(AC), stale); // --check writes nothing

  const r = s.cli('workflow', 'summarize', '--store', s.store, '--json');
  assert.equal(r.code, 0);
  assert.deepEqual(r.json.updated.sort(), [AC, 'workflows/wf_order_confirmation.workflow.json']);
  assert.deepEqual(s.readJson(AC), original); // only sequence_summary differs from the stale file
  const fixed = s.readJson('workflows/wf_order_confirmation.workflow.json');
  assert.deepEqual(fixed, oc);
  const keys = Object.keys(fixed);
  assert.equal(keys[keys.indexOf('steps') + 1], 'sequence_summary'); // a new key goes right after steps
  assert.deepEqual(keys.filter((k) => k !== 'sequence_summary'), Object.keys(withoutSummary));

  const text = s.read(AC);
  const again = s.cli('workflow', 'summarize', '--store', s.store, '--json');
  assert.deepEqual(again.json.updated, []);
  assert.equal(s.read(AC), text);
  assert.equal(s.cli('validate', 'workflows', '--store', s.store).code, 0);
  s.cleanup();
});

test('summarize handles a branch: alternatives share a position; order follows the steps array', () => {
  // The illustrative workflow of PRD §18.7.
  const wf = readJson(path.join(FIXTURES, 'package', AC));
  wf.steps = [
    { id: 'wait_1', type: 'wait', duration: 'PT1H', next: 'send_1' },
    { id: 'send_1', type: 'send_email', email_id: 'em_abandoned_checkout_1', next: 'wait_2' },
    { id: 'wait_2', type: 'wait', duration: 'P1D', next: 'branch_value' },
    { id: 'branch_value', type: 'branch', cases: [{ when: { fact: 'checkout.total_price', op: 'gte', value: 100 }, next: 'send_2_high_value' }], default: 'send_2' },
    { id: 'send_2', type: 'send_email', email_id: 'em_abandoned_checkout_2', next: 'end' },
    { id: 'send_2_high_value', type: 'send_email', email_id: 'em_abandoned_checkout_2_hv', next: 'end' },
    { id: 'end', type: 'exit', outcome: 'completed' },
  ];
  assert.deepEqual(deriveSequenceSummary(wf).summary, [
    { step: 'send_1', email_id: 'em_abandoned_checkout_1', position: 1, of: 2 },
    { step: 'send_2', email_id: 'em_abandoned_checkout_2', position: 2, of: 2 },
    { step: 'send_2_high_value', email_id: 'em_abandoned_checkout_2_hv', position: 2, of: 2 },
  ]);
  // Uneven branches: the short path ends after two emails, the long one sends a third.
  wf.steps.splice(5, 1,
    { id: 'send_2_high_value', type: 'send_email', email_id: 'em_abandoned_checkout_2_hv', next: 'wait_3' },
    { id: 'wait_3', type: 'wait', duration: 'P2D', next: 'send_3' },
    { id: 'send_3', type: 'send_email', email_id: 'em_abandoned_checkout_3', next: 'end' });
  assert.deepEqual(deriveSequenceSummary(wf).summary.map((x) => `${x.step}:${x.position}/${x.of}`), ['send_1:1/3', 'send_2:2/2', 'send_2_high_value:2/3', 'send_3:3/3']);
  // Durations are not part of the summary.
  const slower = structuredClone(wf);
  slower.steps[0].duration = 'PT4H';
  assert.deepEqual(deriveSequenceSummary(slower), deriveSequenceSummary(wf));

  const s = makeStore();
  s.writeJson(AC, wf);
  const r = s.cli('workflow', 'summarize', '--store', s.store, '--only', 'wf_abandoned_checkout', '--json');
  assert.equal(r.code, 0);
  assert.deepEqual(r.json.files, [AC]);
  assert.equal(s.readJson(AC).sequence_summary.length, 4);
  s.cleanup();
});

test('summarize refuses a broken step graph and reports usage errors', () => {
  const s = makeStore();
  const wf = s.readJson(AC);
  wf.steps[3].next = 'wait_1';
  s.writeJson(AC, wf);
  const text = s.read(AC);
  const r = s.cli('workflow', 'summarize', '--store', s.store, '--json');
  assert.equal(r.code, 1);
  assert.equal(r.json.findings[0].check, 'WF-02');
  assert.match(r.json.findings[0].message, /cycle/);
  assert.equal(s.read(AC), text);
  assert.equal(s.cli('workflow', 'summarize', '--store', s.store, '--only', 'wf_nope').code, 3);
  assert.equal(s.cli('workflow', 'summarize').code, 3);
  assert.equal(s.cli('workflow', 'explode', '--store', s.store).code, 3);
  assert.equal(s.cli('workflow', 'summarize', '--store', 'no-such-store').code, 3);
  s.cleanup();
});

test('skeletons: one per library workflow, schema-valid as they stand, catalogue events only, no business specifics', () => {
  const files = fs.readdirSync(SKELETONS).filter((f) => f.endsWith('.workflow.json')).sort();
  const expected = library.scenarios.flatMap((sc) => sc.workflows.map((w) => ({ ...w, scenario: sc.id })));
  assert.deepEqual(files, expected.map((w) => `${w.skeleton}.workflow.json`).sort());
  assert.equal(library.scenarios.length, 30);
  for (const sc of library.scenarios) assert.ok(sc.workflows.length >= 1, sc.id);

  const events = new Set(Object.keys(catalogue.events));
  const platformRe = new RegExp(PLATFORM_NAMES.map((n) => n.replace('.', '\\.')).join('|'), 'i');
  for (const want of expected) {
    const file = path.join(SKELETONS, `${want.skeleton}.workflow.json`);
    assert.deepEqual(validateFile(file, 'workflow').errors, [], want.skeleton);
    const text = fs.readFileSync(file, 'utf8');
    const wf = JSON.parse(text);
    assert.equal(wf.workflow_id, `wf_${want.skeleton}`);
    assert.equal(wf.scenario, want.scenario);
    assert.equal(wf.trigger.event, want.trigger_event, want.skeleton);
    assert.equal(wf.legal_class, want.legal_class, want.skeleton);
    assert.equal(wf.steps.filter((s) => s.type === 'send_email').length, want.emails, want.skeleton);
    assert.equal(wf.provenance.skeleton, want.skeleton);
    const used = text.match(/"(?:event|from|absent)": "([a-z_]+\.[a-z_]+)"/g) ?? [];
    for (const m of [...used.map((u) => u.split('"')[3]), ...wf.integration.required_events]) assert.ok(events.has(m), `${want.skeleton}: ${m} is not a catalogue event`);
    // Structure only: no markets, no platform, no send window, nothing that names a real business.
    assert.deepEqual(wf.consent.by_market, [], want.skeleton);
    assert.equal(wf.trigger.availability, 'unknown');
    assert.equal(wf.send_window, undefined);
    assert.ok(!platformRe.test(text), `${want.skeleton} names a platform`);
    assert.deepEqual(deriveSequenceSummary(wf), { ok: true, summary: wf.sequence_summary }, want.skeleton);
    for (const s of wf.steps.filter((x) => x.type === 'wait')) {
      assert.ok(s.timing_source, `${want.skeleton}/${s.id} has a timing source`);
      if (s.timing_source.kind === 'vendor_recommendation') {
        const lib = library.scenarios.find((x) => x.id === want.scenario);
        assert.ok(lib.timing_evidence.includes(s.timing_source.evidence), `${want.skeleton}/${s.id}: ${s.timing_source.evidence} is the library's source`);
      } else assert.equal(s.timing_source.confirmed, false, `${want.skeleton}/${s.id}: an assumed timing starts unconfirmed`);
    }
  }
});

test('skeletons: filled in with markets and a plan, every one passes the semantic rules with no critical finding', () => {
  const docs = fs.readdirSync(SKELETONS).filter((f) => f.endsWith('.workflow.json')).map((f) => {
    const wf = readJson(path.join(SKELETONS, f));
    wf.consent.by_market = [{ market: 'US', basis: wf.legal_class === 'commercial' ? 'opt_out_regime' : 'not_required', evidence: 'LG-1' }];
    return { rel: `workflows/${wf.workflow_id}.workflow.json`, wf };
  });
  const plan = { markets: ['US'], workflows: {}, emails: {} };
  for (const { wf } of docs) {
    const emails = wf.steps.filter((s) => s.type === 'send_email').map((s) => s.email_id);
    plan.workflows[wf.workflow_id] = { scenario: wf.scenario, legal_class: wf.legal_class, trigger_event: wf.trigger.event, email_ids: emails, timings: [],
      consent_by_market: { US: { basis: wf.consent.by_market[0].basis, review_required: false } } };
    for (const e of emails) { assert.equal(plan.emails[e], undefined, `${e} is used by one skeleton only`); plan.emails[e] = { workflow_id: wf.workflow_id }; }
  }
  const findings = checkWorkflows({ docs, plan, profile: { markets: { value: ['US'] }, business_calendar: { timezone: 'UTC', working_days: ['mon', 'tue', 'wed', 'thu', 'fri'] } } });
  assert.deepEqual(findings.filter((f) => f.severity === 'critical').map((f) => `${f.check} ${f.artifact} ${f.message}`), []);
  // What is left are the things the generator must still settle: unconfirmed assumptions and unknown availability.
  assert.deepEqual([...new Set(findings.map((f) => f.check))].sort(), ['WF-14', 'WFX-10']);
});

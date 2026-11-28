// Plugin runtime target: render vectors, runtime-profile rules (RT-*), export-plugin, the headless build with signed
// approvals, PLAN-13 (blocked_on_runtime), the runtime placeholder subset (P-09), contract fixtures and the eval runner.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KIT, makeStore } from './helpers.mjs';
import { renderRuntimeTemplate, tagStoreLinks, formatMoney } from '../lib/runtime-render.mjs';
import { checkRuntimeCompatibility, loadRuntimeProfile, RUNTIME_PROFILE_FILE } from '../lib/runtime-profile.mjs';
import { checkBundleEnvelope, packageRevision } from '../lib/plugin-bundle.mjs';
import { runtimeSyntaxProblems } from '../lib/placeholders.mjs';
import { signApprovals, verifyApprovals } from '../lib/approvals.mjs';
import { checkPlan } from '../lib/rules/plan.mjs';
import { ADAPTATIONS } from '../scripts/build-runtime-fixtures.mjs';
import { loadCases, checkCase, prepareWorkspace, gradeCase } from '../scripts/run-evals.mjs';

const WORKSPACE = path.resolve(KIT, '..');
const CONTRACTS = path.resolve(WORKSPACE, '..', 'contracts');
const vectors = JSON.parse(fs.readFileSync(path.join(CONTRACTS, 'email', 'render-vectors.json'), 'utf8'));
const profile = loadRuntimeProfile();
const KEY = 'unit-test-approval-key-0123456789abcdef';

test('the reference renderer passes every render vector (≥25) and every link vector', () => {
  assert.ok(vectors.cases.length >= 25);
  for (const c of vectors.cases) {
    if (c.error) assert.throws(() => renderRuntimeTemplate(c.template, c.values, c.html), (e) => e.code === c.error && e.message.startsWith(c.error), c.id);
    else assert.equal(renderRuntimeTemplate(c.template, c.values, c.html), c.expected, c.id);
  }
  for (const c of vectors.link_cases) assert.equal(tagStoreLinks(c.body, { storeUrl: c.store_url, workflowId: c.workflow_id, stepId: c.step_id, messageId: c.message_id, html: c.html }), c.expected, c.id);
  const kinds = new Set(vectors.cases.map((c) => c.error ?? 'ok'));
  for (const k of ['ok', ...profile.templates.error_codes]) assert.ok(kinds.has(k), `vectors cover ${k}`);
});

test('money formatting uses integer arithmetic (no float drift)', () => {
  assert.equal(formatMoney('0.285', 'USD'), '$0.29');
  assert.equal(formatMoney('999999999999999.995', 'USD'), '$1,000,000,000,000,000.00');
  assert.equal(formatMoney('1.005', 'EUR'), '€1.01');
});

test('the runtime profile is loaded from the shared contract', () => {
  assert.equal(RUNTIME_PROFILE_FILE, path.join(CONTRACTS, 'email', 'runtime-profile.v2.json'));
  assert.equal(profile.profile, 'email/2');
  assert.equal(Object.keys(profile.triggers).length, 12);
  for (const t of ['fulfillment.shipped', 'customer.inactive', 'customer.unengaged', 'customer.birthday', 'inventory.back_in_stock', 'product.viewed']) assert.ok(profile.triggers[t], t);
});

const FOOTER = '<p>{{ store.postal_address }} <a href="{{ unsubscribe_url | url }}">Unsubscribe</a> <a href="{{ preferences_url | url }}">Preferences</a></p>';
const baseVars = [
  { path: 'customer.id', type: 'string', required: true },
  { path: 'customer.first_name', type: 'string', required: false, fallback: 'there' },
  { path: 'store.name', type: 'string', required: true },
  { path: 'store.postal_address', type: 'string', required: true },
  { path: 'unsubscribe_url', type: 'url', required: true },
  { path: 'preferences_url', type: 'url', required: true },
];
function wf(overrides = {}) {
  const scope = (overrides.trigger?.event ?? 'customer.subscribed').split('.')[0] === 'customer' ? 'customer' : (overrides.trigger?.event ?? '').split('.')[0];
  return {
    schema: 'urn:emailkit:workflow', schema_version: '1-0-0', workflow_id: 'wf_test', status: 'draft', legal_class: 'commercial',
    trigger: { event: 'customer.subscribed', subject: 'customer', availability: 'native' },
    entry: { dedupe_key: `${scope}.id`, reentry: { policy: 'once_per_subject', scope: 'subject' } },
    guard: { all: [{ fact: 'consent.marketing_email', op: 'eq', value: true }, { fact: 'recipient.suppressed', op: 'eq', value: false }] },
    suppression: { states: ['unsubscribed', 'bounced', 'complained'] },
    frequency: { respect_global_cap: true },
    start_at: 'wait_1',
    steps: [{ id: 'wait_1', type: 'wait', duration: 'PT1H', next: 'send_1' }, { id: 'send_1', type: 'send_email', email_id: 'em_test_1', next: 'end' }, { id: 'end', type: 'exit' }],
    variables: baseVars,
    error_handling: { missing_required_variable: 'skip_send_and_exit', send_failure: { retry: { max_attempts: 3, backoff: 'exponential', initial: 'PT1M' }, then: 'exit' }, late_wake: { max_lateness: 'PT6H', then: 'exit' }, idempotency_key: `{workflow_id}:{step_id}:{${scope}.id}` },
    ...overrides,
  };
}
const email = (html, subject = 'Hi {{ customer.first_name | default: "there" }}') => ({ em_test_1: { subject, html: `${html}${FOOTER}`, text: 'Hi', artifact: 'templates/em_test_1/en/email.html' } });
const rt = (w, e = email('<p>Hello</p>')) => checkRuntimeCompatibility({ workflows: [{ rel: 'workflows/wf_test.workflow.json', wf: w }], emails: e });
const checks = (findings, severity = 'critical') => findings.filter((f) => f.severity === severity).map((f) => f.check).sort();

test('RT rules: a runtime-compatible workflow passes, respect_global_cap true is allowed', () => {
  assert.deepEqual(checks(rt(wf())), []);
});

test('RT-12: a required variable that is not a runtime built-in is the silent send-time failure', () => {
  const f = rt(wf({ variables: [...baseVars, { path: 'store.collection_url', type: 'url', required: true }] }), email('<a href="{{ store.collection_url | url }}">Shop</a>'));
  const hit = f.find((x) => x.check === 'RT-12' && x.severity === 'critical');
  assert.ok(hit);
  assert.match(hit.message, /exits every send at send time/);
});

test('RT-01/02/03/05/09/11/13/14/15/16: unsupported semantics are reported', () => {
  assert.deepEqual(checks(rt(wf({ trigger: { event: 'price.dropped', subject: 'product', availability: 'unknown' } }))), ['RT-01']);
  assert.ok(checks(rt(wf({ send_window: { timezone: 'recipient' }, priority: 1 }))).includes('RT-02'));
  assert.ok(checks(rt(wf({ trigger: { event: 'customer.inactive', subject: 'customer', availability: 'derivable', derivation: { from: 'order.placed' } } }))).includes('RT-03'));
  assert.deepEqual(checks(rt(wf({ trigger: { event: 'customer.inactive', subject: 'customer', availability: 'derivable', derivation: { from: 'order.placed', inactive_days: 90 } } }))), []);
  assert.ok(checks(rt(wf({ trigger: { event: 'customer.inactive', subject: 'customer', availability: 'derivable', derivation: { from: 'order.placed', inactive_days: 10 } } }))).includes('RT-03'));
  assert.ok(checks(rt(wf({ trigger: { event: 'cart.abandoned', subject: 'cart', availability: 'derivable', derivation: { from: 'cart.created' } }, entry: { dedupe_key: 'cart.id' } }))).includes('RT-03'));
  assert.ok(checks(rt(wf({ exit_conditions: [{ id: 'x', when: { event_occurred: { event: 'customer.unsubscribed', since: 'run_start' } } }] }))).includes('RT-05'));
  const skip = wf();
  skip.error_handling.late_wake.then = 'skip_send';
  assert.ok(checks(rt(skip)).includes('RT-09'));
  assert.ok(checks(rt(wf({ steps: [{ id: 'wait_1', type: 'wait', duration: 'P45D', next: 'send_1' }, { id: 'send_1', type: 'send_email', email_id: 'em_test_1', next: 'end' }, { id: 'end', type: 'exit' }] }))).includes('RT-11'));
  const ship = wf({ trigger: { event: 'fulfillment.shipped', subject: 'fulfillment', availability: 'native' }, legal_class: 'transactional', guard: { all: [{ fact: 'recipient.suppressed', op: 'eq', value: false }] }, suppression: { states: ['bounced'] }, variables: [...baseVars, { path: 'fulfillment.id', type: 'string', required: true }, { path: 'fulfillment.tracking_url', type: 'url', required: true }] });
  delete ship.frequency;
  assert.ok(checks(rt(ship, email('<a href="{{ fulfillment.tracking_url | url }}">Track</a>'))).includes('RT-13'));
  ship.variables[ship.variables.length - 1].required = false;
  assert.ok(checks(rt(ship, email('<a href="{{ fulfillment.tracking_url | url }}">Track</a>'))).includes('RT-14'));
  assert.deepEqual(checks(rt(ship, email('<a href="{{ fulfillment.tracking_url | url | default: "https://example-store.test/account" }}">Track</a>'))), []);
  assert.ok(checks(rt(wf(), email('{% if customer.first_name %}Hi{% endif %}'))).includes('RT-15'));
  assert.ok(checks(rt(wf(), email('{{ customer.first_name | upcase }}'))).includes('RT-15'));
  assert.ok(checks(rt(wf(), { em_test_1: { subject: 'Hi', html: '<p>no footer</p>', text: 'x' } })).includes('RT-16'));
});

test('RT-14/19: loops need the runtime form; optional item fields need a default', () => {
  const cart = wf({ trigger: { event: 'cart.abandoned', subject: 'cart', availability: 'derivable' }, entry: { dedupe_key: 'cart.id' }, variables: [...baseVars, { path: 'cart.id', type: 'string', required: true }, { path: 'cart.line_items', type: 'array', required: true }] });
  assert.ok(checks(rt(cart, email('{% for item in cart.line_items limit: 3 %}<img src="{{ item.image_url | url }}">{% endfor %}'))).includes('RT-14'));
  assert.deepEqual(checks(rt(cart, email('{% for item in cart.line_items limit: 3 %}{{ item.title }} {{ item.price | money }}<img src="{{ item.image_url | url | default: "https://example-store.test/p.png" }}">{% endfor %}'))), []);
  assert.ok(checks(rt(cart, email('{% for item in cart.line_items limit: 20 %}{{ item.title }}{% endfor %}'))).includes('RT-15'));
  assert.ok(checks(rt(wf({ variables: [...baseVars, { path: 'customer.orders', type: 'array', required: false }] }))).includes('RT-19'));
  assert.ok(checks(rt(wf({ variables: [...baseVars, { path: 'customer.orders', type: 'array', required: false }] })), 'warning').includes('RT-12'));
});

test('P-09 runtime placeholder subset: default, url, money, date short|long and the single loop form', () => {
  assert.deepEqual(runtimeSyntaxProblems('{{ a | money }} {{ b | date: "short" }} {{ c | url | default: "https://x.test" }} {% for item in order.line_items limit: 5 %}{{ item.title }}{% endfor %}'), []);
  for (const bad of ['{{ a | upcase }}', '{{ a | truncate: 5 }}', '{{ a | date: "%Y" }}', '{% if a %}x{% endif %}', '{% for line in order.line_items limit: 2 %}{% endfor %}', '{% for item in order.line_items %}{% endfor %}', '{% for item in order.line_items limit: 13 %}{% endfor %}', '{{ item.title }}']) {
    assert.ok(runtimeSyntaxProblems(bad).length, bad);
  }
});

test('PLAN-13: with runtime_profile, scenarios the runtime cannot run must be blocked_on_runtime at Gate 2', () => {
  const plan = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'examples', 'northwind-b1', 'plan', 'email-plan.json'), 'utf8'));
  assert.deepEqual(checkPlan({ plan }).filter((f) => f.check === 'PLAN-13'), []);
  const runtimePlan = { ...plan, runtime_profile: 'email/2' };
  assert.deepEqual(checkPlan({ plan: runtimePlan }).filter((f) => f.check === 'PLAN-13' && f.severity === 'critical'), []);
  const blocked = structuredClone(runtimePlan);
  blocked.scenarios.price_drop = { decision: 'included', reason: 'test', workflow_ids: [] };
  blocked.scenarios.review_request = { decision: 'blocked_on_integration', reason: 'test' };
  const f = checkPlan({ plan: blocked }).filter((x) => x.check === 'PLAN-13' && x.severity === 'critical');
  assert.deepEqual(f.map((x) => x.location).sort(), ['/scenarios/price_drop/decision', '/scenarios/review_request/decision']);
  assert.match(f[0].recommended_fix, /blocked_on_runtime/);
  const fixed = structuredClone(blocked);
  fixed.scenarios.price_drop = { decision: 'blocked_on_runtime', reason: 'price.dropped is not executed by the plugin runtime.' };
  fixed.scenarios.review_request = { decision: 'blocked_on_runtime', reason: 'fulfillment.delivered is not executed by the plugin runtime.' };
  assert.deepEqual(checkPlan({ plan: fixed }).filter((x) => x.check === 'PLAN-13' && x.severity === 'critical'), []);
  fixed.scenarios.price_drop.workflow_ids = ['wf_price_drop'];
  assert.ok(checkPlan({ plan: fixed }).some((x) => x.check === 'PLAN-02' && /Runtime-blocked/.test(x.message)));
});

/** A copy of examples/northwind-b1 under a temporary outputs directory, optionally runtime-adapted. */
function exampleStore({ adapt = false } = {}) {
  const s = makeStore({ fixture: null, store: 'northwind-b1', init: false });
  fs.cpSync(path.join(WORKSPACE, 'examples', 'northwind-b1'), s.root, { recursive: true });
  if (adapt) {
    for (const [id, fn] of Object.entries(ADAPTATIONS)) { const w = s.readJson(`workflows/${id}.workflow.json`); fn(w); s.writeJson(`workflows/${id}.workflow.json`, w); }
    for (const id of ['em_abandoned_checkout_1', 'em_order_confirmation_1']) s.write(`templates/${id}/en/email.html`, s.read(`templates/${id}/en/email.html`).replaceAll('{{ item.image_url | url }}', '{{ item.image_url | url | default: "https://example-store.test/p.png" }}'));
  }
  return s;
}

test('export-plugin refuses the Klaviyo-authored example and writes nothing; --only-passing with none passing also refuses', () => {
  const s = exampleStore();
  try {
    const r = s.cli('export-plugin', '--store', s.store, '--json');
    assert.equal(r.code, 1);
    assert.equal(r.json.written, null);
    assert.ok(r.json.results.every((x) => !x.exported && x.critical.length));
    assert.equal(s.exists('export/agency-email-bundle.json'), false);
    assert.equal(s.cli('export-plugin', '--store', s.store, '--only-passing').code, 1);
  } finally { s.cleanup(); }
});

test('export-plugin writes agency-email-bundle/v1 with status validated and a verifiable meta.package_revision', () => {
  const s = exampleStore({ adapt: true });
  try {
    const r = s.cli('export-plugin', '--store', s.store, '--generated-at', '2026-11-28T00:00:00.000Z', '--tenant', 'northwind', '--json');
    assert.equal(r.code, 0, r.stdout);
    const bundle = s.readJson('export/agency-email-bundle.json');
    assert.equal(bundle.schema, 'agency-email-bundle/v1');
    assert.deepEqual(Object.keys(bundle.meta).sort(), ['agent', 'generated_at', 'package_revision', 'runtime_profile', 'tenant']);
    assert.equal(bundle.meta.tenant, 'northwind');
    assert.equal(bundle.meta.runtime_profile, 'email/2');
    assert.equal(bundle.meta.agent.name, 'email_agent');
    assert.equal(bundle.meta.package_revision, packageRevision(bundle));
    assert.ok(bundle.workflows.every((w) => w.status === 'validated' && w.priority === undefined));
    assert.deepEqual(Object.keys(bundle.emails).sort(), ['em_abandoned_checkout_1', 'em_abandoned_checkout_2', 'em_order_confirmation_1', 'em_welcome_series_1', 'em_welcome_series_2', 'em_welcome_series_3']);
    assert.deepEqual(checkBundleEnvelope(bundle, profile), []);
    assert.equal((fs.statSync(path.join(s.root, 'export/agency-email-bundle.json')).mode & 0o777), 0o600);
    // Deterministic: same inputs, same bytes.
    const first = s.read('export/agency-email-bundle.json');
    s.cli('export-plugin', '--store', s.store, '--generated-at', '2026-11-28T00:00:00.000Z', '--tenant', 'northwind');
    assert.equal(s.read('export/agency-email-bundle.json'), first);
    // Without meta.
    assert.equal(s.cli('export-plugin', '--store', s.store, '--no-meta', '--out', path.join(s.outputs, 'plain.json')).code, 0);
    const plain = JSON.parse(fs.readFileSync(path.join(s.outputs, 'plain.json'), 'utf8'));
    assert.equal(plain.meta, undefined);
    assert.equal(`sha256:${packageRevision(plain).slice(7)}`, bundle.meta.package_revision);
    // A tampered bundle fails the envelope check.
    bundle.workflows[0].steps[0].duration = 'PT2H';
    assert.ok(checkBundleEnvelope(bundle, profile).some((p) => /package_revision/.test(p)));
  } finally { s.cleanup(); }
});

test('approvals: sign/verify, wrong key, tampering and superseded artifacts are refused', () => {
  const doc = signApprovals({ schema: 'urn:emailkit:approvals', version: 1, store_id: 'acme', approvals: ['profile', 'plan', 'release'].map((gate) => ({ gate, approver: 'Jane', approved_at: '2026-11-28T10:00:00Z', covers_sha256: 'a'.repeat(64) })) }, KEY);
  const current = () => 'a'.repeat(64);
  assert.equal(verifyApprovals(doc, KEY, { store: 'acme', currentHash: current }).ok, true);
  assert.match(verifyApprovals(doc, `${KEY}x`, { store: 'acme', currentHash: current }).problems.join(), /signature/);
  assert.match(verifyApprovals({ ...doc, approvals: doc.approvals.map((a) => ({ ...a, approver: 'Mallory' })) }, KEY, { store: 'acme', currentHash: current }).problems.join(), /signature/);
  assert.match(verifyApprovals(doc, KEY, { store: 'other', currentHash: current }).problems.join(), /store_id/);
  assert.match(verifyApprovals(doc, KEY, { store: 'acme', currentHash: () => 'b'.repeat(64) }).problems.join(), /superseded/);
  const two = signApprovals({ ...doc, approvals: doc.approvals.slice(0, 2) }, KEY);
  assert.match(verifyApprovals(two, KEY, { store: 'acme', currentHash: current }).problems.join(), /gate release/);
});

test('headless build: signed approvals → validate → export-plugin; refusals without key, with a bad signature or a changed plan', () => {
  // Gates are signed on the package as reviewed; the runtime adaptation then touches only workflows and templates,
  // which no gate covers, so the approvals stay current (exactly as with `manifest approve`).
  const s = exampleStore();
  const approvals = path.join(s.outputs, 'approvals.json');
  const run = (env, ...args) => spawnSync(process.execPath, [path.join(KIT, 'cli.mjs'), ...args], { env: { ...s.env, ...env }, encoding: 'utf8' });
  try {
    const noKey = run({ EMAILKIT_APPROVAL_KEY: '' }, 'build', '--store', s.store, '--approvals', approvals);
    assert.equal(noKey.status, 2);
    for (const gate of ['profile', 'plan', 'release']) {
      const r = run({ EMAILKIT_APPROVAL_KEY: KEY }, 'build', 'sign', '--store', s.store, '--gate', gate, '--approver', 'Jane Reviewer', '--approvals', approvals, '--approved-at', '2026-11-28T10:00:00Z');
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
    const unadapted = run({ EMAILKIT_APPROVAL_KEY: KEY }, 'build', '--store', s.store, '--approvals', approvals);
    assert.equal(unadapted.status, 1);
    assert.match(unadapted.stdout, /Approvals verified/);
    for (const [id, fn] of Object.entries(ADAPTATIONS)) { const w = s.readJson(`workflows/${id}.workflow.json`); fn(w); s.writeJson(`workflows/${id}.workflow.json`, w); }
    for (const id of ['em_abandoned_checkout_1', 'em_order_confirmation_1']) s.write(`templates/${id}/en/email.html`, s.read(`templates/${id}/en/email.html`).replaceAll('{{ item.image_url | url }}', '{{ item.image_url | url | default: "https://example-store.test/p.png" }}'));
    const ok = run({ EMAILKIT_APPROVAL_KEY: KEY }, 'build', '--store', s.store, '--approvals', approvals, '--generated-at', '2026-11-28T11:00:00Z', '--json');
    assert.equal(ok.status, 0, ok.stdout);
    assert.equal(JSON.parse(ok.stdout).approvals.release, 'approved');
    assert.match(s.readJson('manifest.json').approvals.release.by, /Jane Reviewer \(signed approvals file\)/);
    assert.ok(s.exists('export/agency-email-bundle.json'));
    assert.equal(run({ EMAILKIT_APPROVAL_KEY: `${KEY}-other` }, 'build', '--store', s.store, '--approvals', approvals).status, 1);
    const plan = s.readJson('plan/email-plan.json');
    plan.open_questions = [...(plan.open_questions ?? []), 'changed after approval'];
    s.writeJson('plan/email-plan.json', plan);
    const superseded = run({ EMAILKIT_APPROVAL_KEY: KEY }, 'build', '--store', s.store, '--approvals', approvals);
    assert.equal(superseded.status, 1);
    assert.match(superseded.stdout, /gate plan: superseded/);
  } finally { s.cleanup(); }
});

test('contract fixtures: every bundle under agents/contracts/email/fixtures passes the envelope and runtime checks', () => {
  const dir = path.join(CONTRACTS, 'email', 'fixtures');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.bundle.json'));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const bundle = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepEqual(checkBundleEnvelope(bundle, profile), [], f);
    const emails = Object.fromEntries(Object.entries(bundle.emails).map(([k, v]) => [k, { ...v, artifact: `templates/${k}/en/email.html` }]));
    const found = checkRuntimeCompatibility({ workflows: bundle.workflows.map((wf) => ({ rel: `workflows/${wf.workflow_id}.workflow.json`, wf })), emails, bundleBytes: fs.statSync(path.join(dir, f)).size }).filter((x) => x.severity === 'critical');
    assert.deepEqual(found, [], f);
  }
});

test('contracts are vendored byte-identically into both boilerplates (sync --check)', () => {
  const r = spawnSync(process.execPath, [path.join(CONTRACTS, 'sync.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('skeletons follow the runtime error policy (late_wake.then exit)', () => {
  const dir = path.join(WORKSPACE, 'skills', 'email-workflow-generator', 'assets', 'skeletons');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.workflow.json'))) {
    const w = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.equal(w.error_handling.late_wake.then, 'exit', f);
    if (w.trigger.event === 'customer.inactive') assert.ok(Number.isInteger(w.trigger.derivation.inactive_days), f);
    if (w.trigger.event === 'customer.unengaged') assert.ok(Number.isInteger(w.trigger.derivation.unengaged_days), f);
  }
});

test('eval runner: every case is structurally valid; a prepared case grades deterministically without a model', () => {
  const cases = loadCases();
  assert.ok(cases.length >= 79);
  for (const c of cases) assert.deepEqual(checkCase(c), [], `${c.skill}/${c.id}`);
  const c = cases.find((x) => x.id === 'wg-1-plan-fixture-valid');
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'emailkit-evaltest-'));
  try {
    const { setup } = prepareWorkspace(c, ws);
    assert.ok(setup.every((x) => x.ok), JSON.stringify(setup));
    // Before the harness runs, the workflow files do not exist: deterministic assertions fail, none is skipped.
    const before = gradeCase(c, ws);
    assert.ok(before.some((r) => r.status === 'fail'));
    assert.ok(before.every((r) => r.status !== 'needs_model'));
    const withResponse = cases.find((x) => x.assertions.some((a) => a.type === 'response_mentions'));
    assert.ok(withResponse);
  } finally { fs.rmSync(ws, { recursive: true, force: true }); }
});

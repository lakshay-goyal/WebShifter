// Wave 0 contract tests: schemas, fixture, manifest plan/status/record/approve, staleness rules (PRD §17.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, approveFixture, FIXTURES, KIT } from './helpers.mjs';
import { validateFile } from '../lib/schema.mjs';
import { hashJson, hashFile, pointerGet } from '../lib/hash.mjs';
import { renderTheme } from '../lib/theme.mjs';
import { compileMjml, THEME_INCLUDE } from '../lib/mjml.mjs';

const pkg = path.join(FIXTURES, 'package');
const state = (plan, p) => plan.json.stages.flatMap((s) => s.artifacts).find((a) => a.path === p)?.state ?? 'current';

test('every fixture file validates against its declared schema', () => {
  const files = ['business-profile.json', 'site/site-snapshot.json', 'design/brand.tokens.json', 'design/email.tokens.json', 'plan/email-plan.json',
    ...fs.readdirSync(path.join(pkg, 'workflows')).map((f) => `workflows/${f}`), ...fs.readdirSync(path.join(pkg, 'content')).map((f) => `content/${f}`)];
  assert.equal(files.length, 10);
  for (const f of files) assert.deepEqual(validateFile(path.join(pkg, f)).errors, [], f);
});

test('schemas reject bad documents with a pointer', () => {
  const s = makeStore();
  const wf = s.readJson('workflows/wf_order_confirmation.workflow.json');
  wf.steps[0].type = 'send_sms'; wf.legal_class = 'marketing'; wf.extra = 1;
  s.writeJson('workflows/wf_order_confirmation.workflow.json', wf);
  const r = s.cli('validate', 'workflows', '--store', s.store, '--json');
  assert.equal(r.code, 1);
  const pointers = r.json.findings.map((f) => f.location);
  assert.ok(pointers.includes('/legal_class') && pointers.some((p) => p.startsWith('/steps/0')), JSON.stringify(pointers));
  const profile = s.readJson('business-profile.json');
  profile.facts[0].status = 'inferred'; // protected category may not be inferred
  profile.sender.from_address = { value: 'x@example.test', status: 'needs_confirmation' }; // needs_confirmation ⇒ null value
  s.writeJson('business-profile.json', profile);
  const p = s.cli('validate', 'profile', '--store', s.store, '--json');
  assert.equal(p.code, 1);
  assert.ok(p.json.findings.some((f) => f.location.startsWith('/facts/0')) && p.json.findings.some((f) => f.location.startsWith('/sender/from_address')));
  s.cleanup();
});

test('hashing is canonical for JSON and pointer-selectable', () => {
  assert.equal(hashJson({ a: 1, b: [2, 3] }), hashJson({ b: [2, 3], a: 1 }));
  assert.equal(pointerGet({ a: { 'b/c': [10, 20] } }, '/a/b~1c/1'), 20);
  const s = makeStore();
  const before = hashFile(path.join(s.root, 'plan/email-plan.json'));
  s.write('plan/email-plan.json', JSON.stringify(s.readJson('plan/email-plan.json'))); // reformat only
  assert.equal(hashFile(path.join(s.root, 'plan/email-plan.json')), before);
  s.cleanup();
});

test('theme is generated deterministically and compiles in strict mode through mj-include', async () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(pkg, 'design/email.tokens.json'), 'utf8'));
  assert.equal(renderTheme(tokens), fs.readFileSync(path.join(pkg, 'design/theme.mjml'), 'utf8'));
  const s = makeStore();
  const src = `<mjml lang="en"><mj-head><mj-title>T</mj-title>${THEME_INCLUDE}</mj-head><mj-body>
<mj-section mj-class="section-header"><mj-column><mj-image mj-class="logo" src="https://example-store.test/cdn/logo.png" alt="Northwind Coffee" /></mj-column></mj-section>
<mj-raw>{% if order.tracking_url %}</mj-raw>
<mj-section mj-class="section"><mj-column><mj-text mj-class="h1"><h1>Hello {{ customer.first_name | default: "there" }}</h1></mj-text>
<mj-button mj-class="btn-primary" href="{{ checkout.recovery_url | url }}">Return to checkout</mj-button></mj-column></mj-section>
<mj-raw>{% endif %}</mj-raw>
<mj-section mj-class="section-footer"><mj-column><mj-text mj-class="footer-text">{{ store.name }}</mj-text></mj-column></mj-section></mj-body></mjml>`;
  const file = path.join(s.root, 'templates/em_x/en/source.mjml');
  s.write('templates/em_x/en/source.mjml', src);
  const res = await compileMjml(src, { filePath: file, designDir: path.join(s.root, 'design') });
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  for (const needle of ['{{ customer.first_name | default: "there" }}', '{% if order.tracking_url %}', 'href="{{ checkout.recovery_url | url }}"', '#1e3a8a', 'ek-btn-primary', 'prefers-color-scheme: dark', 'data-ogsc', 'name="color-scheme"'])
    assert.ok(res.html.includes(needle), `compiled HTML should contain ${needle}`);
  const bad = await compileMjml('<mjml><mj-body><mj-section><mj-column><mj-text bogus="1">x</mj-text></mj-column></mj-section></mj-body></mjml>', { filePath: file });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0].message, /bogus/);
  s.cleanup();
});

test('init, record, gates and plan on the fixture', () => {
  const s = makeStore();
  assert.equal(s.cli('init', s.store, '--url', 'https://example-store.test/').code, 0); // idempotent
  assert.equal(s.cli('init', 'Bad_ID', '--url', 'https://x.test').code, 3);
  assert.equal(s.cli('manifest', 'plan', '--store', 'no-such-store', '--mode', 'full').code, 3);

  let plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.equal(plan.code, 0);
  assert.deepEqual(plan.json.stages.map((x) => x.id), ['site', 'discovery', 'design', 'plan', 'workflows', 'copy', 'templates', 'audit', 'workbook', 'handoff']);
  assert.equal(state(plan, 'business-profile.json'), 'unrecorded');
  assert.equal(state(plan, 'plan/email-plan.json'), 'blocked_on_approval');
  assert.equal(plan.json.up_to_date, false);

  // The plan stage cannot be recorded, nor its gate approved, before the profile gate.
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'plan').code, 1);
  assert.equal(s.cli('manifest', 'approve', '--store', s.store, '--gate', 'profile', '--by', 'op').code, 1);
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'site').code, 0);
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'discovery').code, 0);
  assert.equal(s.cli('manifest', 'approve', '--store', s.store, '--gate', 'profile', '--by', 'op').code, 0);
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'plan').code, 0);
  assert.equal(s.cli('manifest', 'approve', '--store', s.store, '--gate', 'plan', '--by', 'op').code, 0);
  const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'workflows', '--json');
  assert.equal(rec.code, 0);
  assert.equal(rec.json.status, 'complete');
  assert.equal(rec.json.recorded.length, 2);

  const st = s.cli('manifest', 'status', '--store', s.store, '--stage', 'workflows', '--json');
  assert.equal(st.json.status, 'complete');
  assert.equal(st.json.ready, true);
  const manifest = s.readJson('manifest.json');
  assert.deepEqual(validateFile(path.join(s.root, 'manifest.json')).errors, []);
  assert.equal(manifest.approvals.plan.status, 'approved');
  assert.ok(manifest.package_revision >= 3);

  plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'workflow-only', '--json');
  assert.deepEqual(plan.json.stages.filter((x) => x.status === 'complete').map((x) => x.id), ['site', 'discovery', 'plan', 'workflows']);
  // Recording again changes nothing (idempotent).
  const rev = s.readJson('manifest.json').package_revision;
  s.cli('manifest', 'record', '--store', s.store, '--stage', 'workflows');
  assert.equal(s.readJson('manifest.json').package_revision, rev);
  s.cleanup();
});

test('a stage with critical findings is recorded failed, never complete', () => {
  const s = makeStore();
  approveFixture(s, ['site', 'discovery', 'plan']);
  const wf = s.readJson('workflows/wf_order_confirmation.workflow.json');
  delete wf.objective;
  s.writeJson('workflows/wf_order_confirmation.workflow.json', wf);
  const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'workflows', '--json');
  assert.equal(rec.code, 1);
  assert.equal(rec.json.status, 'failed');
  assert.deepEqual(rec.json.refused.map((r) => r.path), ['workflows/wf_order_confirmation.workflow.json']);
  assert.deepEqual(rec.json.recorded, ['workflows/wf_abandoned_checkout.workflow.json']);
  assert.equal(s.cli('manifest', 'status', '--store', s.store, '--stage', 'workflows', '--json').json.status, 'failed');
  s.cleanup();
});

test('staleness: selected inputs only (PRD §17.4 worked examples)', () => {
  const s = makeStore();
  approveFixture(s);
  const before = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.equal(state(before, 'workflows/wf_abandoned_checkout.workflow.json'), 'current');

  // 1. Hand-edit a delay: the workflow is `modified`; the plan and the other workflow stay current.
  const wf = s.readJson('workflows/wf_abandoned_checkout.workflow.json');
  wf.steps[0].duration = 'PT4H';
  s.writeJson('workflows/wf_abandoned_checkout.workflow.json', wf);
  let plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.equal(state(plan, 'workflows/wf_abandoned_checkout.workflow.json'), 'modified');
  assert.equal(state(plan, 'workflows/wf_order_confirmation.workflow.json'), 'current');
  assert.equal(state(plan, 'plan/email-plan.json'), 'current');
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'workflows').code, 0); // valid as-is → re-recorded

  // 2. Change one email's plan entry: only that workflow becomes stale_authoring.
  const p = s.readJson('plan/email-plan.json');
  p.emails.em_order_confirmation_1.purpose += ' (edited)';
  s.writeJson('plan/email-plan.json', p);
  plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.equal(state(plan, 'plan/email-plan.json'), 'modified');
  assert.equal(plan.json.gates.plan, 'superseded');
  // The approval is superseded, so work that needs it is blocked rather than stale.
  assert.equal(state(plan, 'workflows/wf_order_confirmation.workflow.json'), 'blocked_on_approval');
  assert.equal(state(plan, 'workflows/wf_abandoned_checkout.workflow.json'), 'current');
  s.cli('manifest', 'record', '--store', s.store, '--stage', 'plan');
  s.cli('manifest', 'approve', '--store', s.store, '--gate', 'plan', '--by', 'op');
  plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.equal(state(plan, 'workflows/wf_order_confirmation.workflow.json'), 'stale_authoring');
  assert.equal(state(plan, 'workflows/wf_abandoned_checkout.workflow.json'), 'current');

  // 3. A profile field the plan does not select (voice) leaves the plan current but supersedes the profile approval.
  const prof = s.readJson('business-profile.json');
  prof.voice.value.traits.push('dry');
  s.writeJson('business-profile.json', prof);
  plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.equal(state(plan, 'plan/email-plan.json'), 'current');
  assert.equal(plan.json.gates.profile, 'superseded');
  s.cleanup();
});

test('toolkit has no model-provider dependency', () => {
  const deps = Object.keys(JSON.parse(fs.readFileSync(path.join(KIT, 'package.json'), 'utf8')).dependencies);
  assert.equal(deps.filter((d) => /anthropic|openai|langchain|google-genai|generative-ai|cohere|mistral|ollama|llamaindex/i.test(d)).length, 0);
});

test('full fixture store: every Wave 1 stage completes through the real commands', async () => {
  const { makeFullStore, cleanReport } = await import('./helpers.mjs');
  const s = makeFullStore({ report: true, release: true });
  const plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json');
  assert.deepEqual(plan.json.stages.filter((x) => x.status === 'complete').map((x) => x.id), ['site', 'discovery', 'design', 'plan', 'workflows', 'copy', 'templates']);
  assert.equal(plan.json.gates.release, 'approved');
  assert.deepEqual(validateFile(path.join(s.root, 'reports/validation-report.json')).errors, []);
  assert.equal(Object.keys(cleanReport(s).covers).length, 17); // profile, plan, tokens, 2 workflows, 3 content, 3 × (source, html, txt)
  s.cleanup();
});

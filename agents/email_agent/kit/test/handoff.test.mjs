// `handoff check | build`, `validate handoff` and recording of the handoff stage (blueprint IH-1, IH-4, IH-7;
// IH-6 is the static scan in adapter.test.mjs plus `network_calls: 0` here). Tests in a describe block share one
// store and run in order; the destructive ones come last.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFullStore, reportCovers } from './helpers.mjs';
import { hashDir, hashJson, hashPath } from '../lib/hash.mjs';
import { checkSyntax } from '../lib/transpile-check.mjs';

const build = (s, target) => s.cli('handoff', 'build', '--store', s.store, '--target', target, '--json');
const validate = (s) => s.cli('validate', 'handoff', '--store', s.store, '--json');
const checks = (r, severity) => r.json.findings.filter((f) => f.severity === severity).map((f) => f.check);
const approveRelease = (s) => {
  const m = s.readJson('manifest.json');
  const covers = ['reports/validation-report.json'];
  m.approvals.release = { status: 'approved', by: 'test', at: '2026-11-11T12:00:00.000Z', covers, covers_sha256: hashJson(covers.map((p) => [p, hashPath(path.join(s.root, p))])) };
  s.writeJson('manifest.json', m);
};
const EMAILS = ['em_abandoned_checkout_1', 'em_abandoned_checkout_2', 'em_order_confirmation_1'];

describe('handoff on the approved fixture package', () => {
  let s;
  before(() => { s = makeFullStore({ report: true, release: true }); });
  after(() => s.cleanup());

  test('handoff check prints the gaps per workflow and writes nothing', () => {
    const r = s.cli('handoff', 'check', '--store', s.store, '--target', 'klaviyo', '--json');
    assert.equal(r.code, 0, r.stderr);
    assert.equal(s.exists('handoff'), false);
    assert.equal(r.json.network_calls, 0);
    assert.equal(r.json.preflight.ok, true);
    const gaps = Object.fromEntries(r.json.workflows.map((w) => [w.workflow_id, w.gaps.map((g) => g.feature)]));
    // The store's commerce platform is Shopify, whose native integration supplies Klaviyo with both triggers [V][KL-9].
    assert.deepEqual(gaps, { wf_abandoned_checkout: ['exit_condition', 'exit_condition'], wf_order_confirmation: [] });
    const text = s.cli('handoff', 'check', '--store', s.store, '--target', 'klaviyo').stdout;
    assert.match(text, /wf_abandoned_checkout: 2 gaps/);
    assert.match(text, /Nothing written/);
    assert.equal(s.cli('handoff', 'check', '--store', s.store).code, 3);
    assert.equal(s.cli('handoff', 'push', '--store', s.store, '--target', 'klaviyo').code, 3, 'there is no push command');
  });

  test('IH-1: Klaviyo package — Django-style templates, draft payload envelopes, mappings, guide skeletons', () => {
    const r = build(s, 'klaviyo');
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(r.json.network_calls, 0);
    assert.equal(r.json.adapter, 'klaviyo');
    assert.equal(r.json.capabilities.verified_on, '2026-11-11');
    const d = 'handoff/klaviyo';
    for (const id of EMAILS) {
      const html = s.read(`${d}/templates/${id}/en/email.html`);
      const txt = s.read(`${d}/templates/${id}/en/email.txt`);
      assert.equal(checkSyntax(html, 'klaviyo-django').ok, true);
      assert.equal(checkSyntax(txt, 'klaviyo-django').ok, true);
      assert.match(html, /\{\{ first_name\|default:'there' \}\}/);
      assert.doesNotMatch(html, /\| *default: *"/, 'no neutral filter syntax remains');
      const p = s.readJson(`${d}/payloads/templates/${id}.en.json`);
      assert.deepEqual(Object.keys(p), ['payload_shape', 'status', 'endpoint', 'unresolved', 'not_expressed', 'body']);
      assert.equal(p.status, 'draft [U]');
      assert.match(p.payload_shape, /unverified \[U\]/);
      assert.deepEqual([p.endpoint.method, p.endpoint.path, p.endpoint.evidence], ['POST', '/api/templates', '[V][KL-7]']);
      assert.equal(p.body.html, html);
      assert.equal(p.body.text, txt);
    }
    assert.match(s.read(`${d}/templates/em_abandoned_checkout_1/en/email.html`), /\{% for item in checkout\.line_items\|slice:':\d+' %\}/);
    for (const wf of ['wf_abandoned_checkout', 'wf_order_confirmation']) {
      const p = s.readJson(`${d}/payloads/flows/${wf}.json`);
      assert.deepEqual(Object.keys(p), ['payload_shape', 'status', 'endpoint', 'unresolved', 'not_expressed', 'body']);
      assert.equal(p.status, 'draft [U]');
      assert.match(p.payload_shape, /unverified \[U\]/);
      assert.deepEqual([p.endpoint.method, p.endpoint.path, p.endpoint.evidence], ['POST', '/api/flows', '[V][KL-5]']);
      assert.ok(Array.isArray(p.unresolved) && p.unresolved.some((u) => /body shape/.test(u)) && p.unresolved.some((u) => /metric name/.test(u)));
      assert.ok(Array.isArray(p.not_expressed));
      const canonical = s.readJson(`workflows/${wf}.workflow.json`);
      assert.equal(p.body.status, 'draft');
      assert.deepEqual(p.body.exit_conditions, canonical.exit_conditions);
      assert.deepEqual(p.body.steps.map((x) => x.id), canonical.steps.map((x) => x.id));
    }
    const em = s.readJson(`${d}/event-mapping.json`);
    assert.equal(em.workflows.wf_order_confirmation.events.find((e) => e.roles.includes('trigger')).platform_name, 'unmapped — integrator to supply');
    const vm = s.readJson(`${d}/variable-mapping.json`);
    assert.equal(vm.template_syntax, 'klaviyo-django');
    assert.deepEqual(vm.sending_code_must_escape, [], 'the Django-style engine escapes by default');
    assert.equal(vm.workflows.wf_order_confirmation.find((v) => v.canonical === 'customer.first_name').target_name, 'first_name');
    assert.deepEqual(Object.keys(vm.emails).sort(), EMAILS);

    const guide = s.read(`${d}/build-guide.md`);
    const wf = s.readJson('workflows/wf_abandoned_checkout.workflow.json');
    const content = s.readJson('content/em_abandoned_checkout_1.en.content.json');
    for (const value of [
      '## wf_abandoned_checkout', '`checkout.abandoned` — A checkout is abandoned', JSON.stringify(wf.entry.filter), JSON.stringify(wf.guard),
      JSON.stringify(wf.exit_conditions[0].when), JSON.stringify(wf.entry.reentry), '`checkout.id`', 'wait `PT1H`, calendar elapsed', 'wait `P1D`, calendar elapsed',
      'templates/em_abandoned_checkout_1/en/email.html', content.subject, content.preview_text, 'basis `opt_out_regime`', 'payloads/flows/wf_abandoned_checkout.json',
    ]) assert.ok(guide.includes(value), `build-guide.md carries ${value}`);
    const headers = s.read(`${d}/headers.md`);
    assert.match(headers, /## em_abandoned_checkout_1\n\n- Workflow: `wf_abandoned_checkout`\n- Legal class: commercial\n- One-click unsubscribe headers: apply — commercial email/);
    assert.match(headers, /## em_order_confirmation_1\n\n[^#]*- Legal class: transactional\n- One-click unsubscribe headers: apply — transactional email; the workflow's consent\.unsubscribe is required/);
    const checklist = s.read(`${d}/go-live-checklist.md`);
    assert.match(checklist, /# Go-live checklist — klaviyo/);
    assert.equal(checklist.split('\n').filter((l) => l.startsWith('- [ ] ')).length, 9);
    assert.match(checklist, /adversarial-data test send/);
    const readme = s.read(`${d}/README.md`);
    assert.match(readme, /Adapter: klaviyo/);
    assert.match(readme, /verified on: 2026-11-11/);
    for (const f of ['README.md', 'build-guide.md', 'capability-gaps.md', 'headers.md', 'go-live-checklist.md']) {
      const text = s.read(`${d}/${f}`);
      assert.match(text, /^<!-- emailkit:generated sha256=[0-9a-f]{64} -->\n/);
      assert.ok(text.split('\n').some((l) => l.startsWith('[[TO-COMPLETE]] ')), `${f} marks what the skill completes`);
      assert.doesNotMatch(text, /20\d\d-\d\d-\d\dT\d\d:/, 'no timestamp');
    }

    const v = validate(s);
    assert.equal(v.code, 0);
    assert.deepEqual(checks(v, 'critical'), []);
    assert.deepEqual([...new Set(checks(v, 'warning'))], ['HO-08']);
  });

  test('determinism: the same inputs and target give a byte-identical tree', () => {
    const dir = path.join(s.root, 'handoff', 'klaviyo');
    const first = hashDir(dir);
    assert.equal(build(s, 'klaviyo').code, 0);
    assert.equal(hashDir(dir), first, 'rebuild in place');
    fs.rmSync(dir, { recursive: true });
    assert.equal(build(s, 'klaviyo').code, 0);
    assert.equal(hashDir(dir), first, 'build from scratch');
  });

  test('IH-7: an unknown target gets the generic package and says so', () => {
    const r = build(s, 'acme-mail');
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(r.json.adapter, 'generic');
    assert.equal(r.json.fallback, true);
    assert.equal(r.json.network_calls, 0);
    const d = 'handoff/acme-mail';
    assert.match(s.read(`${d}/README.md`), /No adapter exists for target "acme-mail"/);
    assert.match(s.read(`${d}/README.md`), /generic package/);
    assert.equal(s.exists(`${d}/payloads`), false);
    const tpl = s.read(`${d}/templates/em_abandoned_checkout_1/en/email.liquid`);
    assert.equal(tpl, s.read('templates/em_abandoned_checkout_1/en/email.html'), 'neutral templates are unchanged');
    const vm = s.readJson(`${d}/variable-mapping.json`);
    assert.equal(vm.escapes_by_default, false);
    assert.ok(vm.sending_code_must_escape.some((x) => x.variable === 'customer.first_name'));
    assert.ok(vm.sending_code_must_escape.every((x) => x.variable !== 'checkout.recovery_url'));
    assert.ok(vm.workflows.wf_abandoned_checkout.every((x) => x.status === 'unmapped — integrator to supply'));
    assert.match(s.read(`${d}/go-live-checklist.md`), /acme-mail/);
    assert.deepEqual(checks(validate(s), 'critical'), []);
    assert.equal(s.cli('handoff', 'build', '--store', s.store, '--target', '../x').code, 3);
  });

  test('a guide the skill has edited survives a rebuild; untouched guides are regenerated', () => {
    const file = 'handoff/klaviyo/build-guide.md';
    const edited = s.read(file).replace(/^\[\[TO-COMPLETE\]\] .*wf_order_confirmation.*$/m, '1. In Klaviyo, create the flow by hand (manual).');
    assert.notEqual(edited, s.read(file));
    s.write(file, edited);
    fs.rmSync(path.join(s.root, 'handoff/klaviyo/headers.md'));
    const r = build(s, 'klaviyo');
    assert.equal(r.code, 0);
    assert.equal(r.json.guides['build-guide.md'], 'kept');
    assert.equal(r.json.guides['headers.md'], 'written');
    assert.equal(r.json.guides['README.md'], 'unchanged');
    assert.equal(s.read(file), edited);
    // A guide written by the skill before the build (no generated marker) is kept as well.
    s.write('handoff/klaviyo/capability-gaps.md', '# Capability gaps\n\nWritten by the skill.\n');
    assert.equal(build(s, 'klaviyo').json.guides['capability-gaps.md'], 'kept');
    assert.ok(checks(validate(s), 'critical').includes('HO-04'), 'gaps without a section are reported');
    fs.rmSync(path.join(s.root, 'handoff/klaviyo/capability-gaps.md'));
    assert.equal(build(s, 'klaviyo').json.guides['capability-gaps.md'], 'written');
    assert.deepEqual(checks(validate(s), 'critical'), []);
  });

  test('validate handoff: secrets, missing checklist, missing guide section, broken template, unstated gap', () => {
    const d = 'handoff/acme-mail';
    const keep = Object.fromEntries(['README.md', 'go-live-checklist.md', 'build-guide.md', 'capability-gaps.json', 'templates/em_order_confirmation_1/en/email.liquid'].map((f) => [f, s.read(`${d}/${f}`)]));
    s.write(`${d}/README.md`, `${keep['README.md']}\napi_key = "${'sk_live_' + 'a1B2c3D4e5F6g7H8i9J0'}"\n`);
    fs.rmSync(path.join(s.root, d, 'go-live-checklist.md'));
    s.write(`${d}/build-guide.md`, keep['build-guide.md'].replace('## wf_order_confirmation', '## order confirmation'));
    s.write(`${d}/templates/em_order_confirmation_1/en/email.liquid`, `${keep['templates/em_order_confirmation_1/en/email.liquid']}{% if order.id %}`);
    fs.rmSync(path.join(s.root, d, 'templates/em_abandoned_checkout_2/en/email.txt'));
    const gaps = JSON.parse(keep['capability-gaps.json']);
    Object.assign(gaps.gaps[0], { workaround: null, status: 'open' });
    s.writeJson(`${d}/capability-gaps.json`, gaps);
    const v = validate(s);
    assert.equal(v.code, 1);
    const critical = v.json.findings.filter((f) => f.severity === 'critical');
    assert.deepEqual([...new Set(critical.map((f) => f.check))].sort(), ['HO-01', 'HO-03', 'HO-04', 'HO-06', 'HO-07']);
    assert.ok(critical.every((f) => f.artifact === 'handoff/acme-mail/'));
    assert.equal(critical.filter((f) => f.check === 'HO-03').length, 2);
    assert.ok(!JSON.stringify(v.json.findings).includes('a1B2c3D4e5F6g7H8i9J0'), 'the secret is not echoed');
    const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'handoff', '--target', 'acme-mail', '--json');
    assert.notEqual(rec.code, 0, 'a package with critical findings is not recorded as complete');
    fs.rmSync(path.join(s.root, d), { recursive: true });
    const m = s.readJson('manifest.json');
    m.handoff_targets = [];
    delete m.stages.handoff;
    s.writeJson('manifest.json', m);
  });

  test('manifest record --stage handoff records the directory; a workflow edit makes it stale and blocks a rebuild', () => {
    const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'handoff', '--target', 'klaviyo', '--json');
    assert.equal(rec.code, 0, rec.stdout + rec.stderr);
    const m = s.readJson('manifest.json');
    assert.ok(m.artifacts['handoff/klaviyo/'], 'the package directory is recorded');
    assert.deepEqual(m.handoff_targets, ['klaviyo']);
    const stage = () => s.cli('manifest', 'status', '--store', s.store, '--json').json.stages.find((x) => x.id === 'handoff').status;
    assert.equal(stage(), 'complete');

    const wf = s.readJson('workflows/wf_abandoned_checkout.workflow.json');
    wf.steps.find((x) => x.id === 'wait_1').duration = 'PT2H';
    s.writeJson('workflows/wf_abandoned_checkout.workflow.json', wf);
    assert.notEqual(stage(), 'complete');
    const tree = hashDir(path.join(s.root, 'handoff', 'klaviyo'));
    const r = build(s, 'klaviyo');
    assert.equal(r.code, 1);
    assert.equal(r.json.refused, 'preflight');
    assert.match(r.json.reasons.join(' '), /stale.*workflows\/wf_abandoned_checkout\.workflow\.json/);
    assert.equal(hashDir(path.join(s.root, 'handoff', 'klaviyo')), tree, 'a refused build writes nothing');
  });
});

describe('handoff preflight and exclusions', () => {
  let s;
  before(() => { s = makeFullStore({ report: true }); });
  after(() => s.cleanup());

  test('build is refused without release approval, and without a report', () => {
    const r = build(s, 'klaviyo');
    assert.equal(r.code, 1);
    assert.match(r.json.reasons.join(' '), /release gate is pending/);
    assert.equal(r.json.network_calls, 0);
    assert.equal(s.exists('handoff'), false);
    const report = s.read('reports/validation-report.json');
    fs.rmSync(path.join(s.root, 'reports/validation-report.json'));
    assert.match(build(s, 'klaviyo').json.reasons.join(' '), /validation-report\.json is missing/);
    s.write('reports/validation-report.json', report);
    assert.equal(s.cli('handoff', 'check', '--store', s.store, '--target', 'klaviyo', '--json').json.preflight.ok, false);
  });

  test('IH-4: a blocked email and its workflow are absent from the package and listed as excluded', () => {
    const report = s.readJson('reports/validation-report.json');
    report.readiness.emails.em_abandoned_checkout_2 = 'blocked';
    Object.assign(report.summary, { critical: 1, deployment_ready: false, ready_artifacts: report.summary.ready_artifacts - 1, blocked_artifacts: 1 });
    s.writeJson('reports/validation-report.json', report);
    assert.deepEqual(report.covers, reportCovers(s.root));
    approveRelease(s);
    for (const target of ['klaviyo', 'generic']) {
      const r = build(s, target);
      assert.equal(r.code, 0, r.stdout + r.stderr);
      assert.deepEqual(r.json.workflows.map((w) => w.workflow_id), ['wf_order_confirmation']);
      assert.deepEqual(r.json.excluded.map((x) => `${x.kind}:${x.id}`).sort(), ['email:em_abandoned_checkout_1', 'email:em_abandoned_checkout_2', 'workflow:wf_abandoned_checkout']);
      assert.match(r.json.excluded.find((x) => x.kind === 'workflow').reason, /contains blocked email em_abandoned_checkout_2/);
      const d = `handoff/${target}`;
      assert.deepEqual(fs.readdirSync(path.join(s.root, d, 'templates')), ['em_order_confirmation_1']);
      assert.ok(r.json.files.every((f) => !/abandoned_checkout/.test(f)));
      assert.deepEqual(Object.keys(s.readJson(`${d}/event-mapping.json`).workflows), ['wf_order_confirmation']);
      assert.equal(s.readJson(`${d}/capability-gaps.json`).excluded.length, 3);
      for (const f of ['README.md', 'build-guide.md', 'capability-gaps.md']) assert.match(s.read(`${d}/${f}`), /workflow `wf_abandoned_checkout` — contains blocked email em_abandoned_checkout_2/);
      assert.doesNotMatch(s.read(`${d}/build-guide.md`), /^## wf_abandoned_checkout/m);
      assert.doesNotMatch(s.read(`${d}/headers.md`), /em_abandoned_checkout/);
    }
    assert.deepEqual(checks(validate(s), 'critical'), []);
    // A blocked artifact copied into the package by hand is caught.
    fs.cpSync(path.join(s.root, 'templates/em_abandoned_checkout_2/en/email.txt'), path.join(s.root, 'handoff/generic/templates/em_abandoned_checkout_2/en/email.txt'), { recursive: true });
    const v = validate(s);
    assert.ok(v.json.findings.some((f) => f.check === 'HO-05' && f.severity === 'critical' && f.artifact === 'handoff/generic/' && /em_abandoned_checkout_2/.test(f.message)));
  });
});

// Track D — audit, audit review and `validate report` (blueprint §3.8 acceptance tests QA-1 … QA-6).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeStore, makeFullStore, reportCovers } from './helpers.mjs';
import { walk } from '../lib/paths.mjs';
import { simulateFrequency, checkProtectedFacts, checkCompleteness, scanSecrets } from '../lib/audit-checks.mjs';
import { loadEntities, attribute, computeReadiness } from '../lib/audit.mjs';

const REPORT = 'reports/validation-report.json';
const REPORT_MD = 'reports/validation-report.md';
const TX = 'em_order_confirmation_1';

const hashAll = (root) => Object.fromEntries(walk(root).map((rel) => [rel, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex')]));
const has = (report, check, artifactPart) => report.findings.some((f) => f.check === check && (!artifactPart || f.artifact.includes(artifactPart)));
const edit = (s, rel, fn) => { const before = s.read(rel); const after = fn(before); assert.notEqual(after, before, `edit of ${rel} changed nothing`); s.write(rel, after); };
const editJson = (s, rel, fn) => { const doc = s.readJson(rel); fn(doc); s.writeJson(rel, doc); };

test('QA-1, QA-3, QA-5, QA-6: clean package — no critical finding, only the reports change, skipped checks listed, deterministic', (t) => {
  const s = makeFullStore();
  t.after(s.cleanup);
  const before = hashAll(s.root);
  const r = s.cli('audit', '--store', s.store, '--json');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const report = s.readJson(REPORT);

  // QA-1
  assert.equal(report.summary.critical, 0);
  assert.equal(report.summary.deployment_ready, true);
  assert.equal(report.summary.blocked_artifacts, 0);
  assert.deepEqual(Object.keys(report.readiness.emails), ['em_abandoned_checkout_1', 'em_abandoned_checkout_2', TX]);
  assert.deepEqual(Object.keys(report.readiness.workflows), ['wf_abandoned_checkout', 'wf_order_confirmation']);
  assert.deepEqual(report.covers, reportCovers(s.root));
  assert.ok(!JSON.stringify(report).match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/), 'the report contains no timestamp');
  for (const f of report.findings) for (const k of ['id', 'check', 'severity', 'artifact', 'message', 'owner_skill']) assert.ok(f[k], `finding ${f.id} has ${k}`);
  assert.equal(new Set(report.findings.map((f) => f.id)).size, report.findings.length, 'finding IDs are unique');

  // QA-3: nothing but the two report files changed; the manifest is untouched.
  const after = hashAll(s.root);
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]).sort();
  assert.deepEqual(changed, [REPORT, REPORT_MD]);
  assert.equal(r.json.integrity.unchanged, true);
  assert.match(r.json.summary.join('\n'), /Integrity: \d+ file\(s\) hashed before and after/);

  // QA-5: link and image checks are skipped with a reason, and no artifact relying on them is plain "ready".
  for (const name of ['links', 'images']) {
    const c = report.checks.find((x) => x.check === name);
    assert.equal(c.status, 'skipped');
    assert.ok(c.reason.length > 10);
    assert.ok(report.findings.some((f) => f.check === 'AUD-04' && f.location === name && f.severity === 'warning'));
  }
  for (const [id, state] of Object.entries(report.readiness.emails)) assert.equal(state, 'ready_with_warnings', id);
  for (const c of report.checks) if (c.status === 'skipped') assert.ok(c.reason, `skipped check ${c.check} has a reason`);
  assert.ok(report.checks.find((c) => c.check === 'templates').status === 'run');
  assert.ok(has(report, 'AUD-03'), 'the frequency simulation reports its estimate');

  // QA-6: a second run is byte-identical.
  const json1 = s.read(REPORT); const md1 = s.read(REPORT_MD);
  assert.equal(s.cli('audit', '--store', s.store).code, 0);
  assert.equal(s.read(REPORT), json1);
  assert.equal(s.read(REPORT_MD), md1);

  // The report validates and the audit stage can be recorded.
  assert.equal(s.cli('validate', 'report', '--store', s.store).code, 0);
  const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'audit', '--json');
  assert.equal(rec.code, 0, rec.stdout);
  assert.equal(rec.json.status, 'complete');

  // A reviewed-clean package with nothing skipped but the network checks stays "ready with warnings", never "ready".
  for (const id of Object.keys(report.readiness.emails)) assert.equal(s.cli('audit', 'review', '--store', s.store, '--email', id, '--answered', '5').code, 0);
  const reviewed = s.readJson(REPORT);
  assert.equal(reviewed.review.status, 'complete');
  assert.equal(reviewed.checks.find((c) => c.check === 'review').status, 'run');
  assert.ok(!reviewed.findings.some((f) => f.location === 'review'));
  assert.equal(reviewed.readiness.emails[TX], 'ready_with_warnings');
});

test('QA-2: seeded defects are each found with the expected check ID and the artifact is blocked', (t) => {
  const s = makeFullStore();
  t.after(s.cleanup);
  // missing alt text
  edit(s, 'templates/em_abandoned_checkout_1/en/source.mjml', (m) => m.replace(' alt="" width="64"', ' width="64"'));
  s.cli('template', 'build', '--store', s.store, '--email', 'em_abandoned_checkout_1');
  // oversize HTML
  const filler = `<mj-section mj-class="section"><mj-column>${'<mj-text mj-class="text"><p>Filler paragraph to push the compiled size over the clipping limit.</p></mj-text>'.repeat(400)}</mj-column></mj-section>`;
  edit(s, `templates/${TX}/en/source.mjml`, (m) => m.replace('</mj-body>', `${filler}</mj-body>`));
  s.cli('template', 'build', '--store', s.store, '--email', TX);
  // undeclared placeholder and uncited claim
  editJson(s, 'content/em_abandoned_checkout_2.en.content.json', (c) => {
    c.blocks.splice(2, 0, { type: 'paragraph', text: 'Thanks, {{ customer.nickname }}.' }, { type: 'paragraph', text: 'Free shipping on orders over $50.' });
  });
  // missing exit condition
  editJson(s, 'workflows/wf_abandoned_checkout.workflow.json', (w) => { w.exit_conditions = []; });

  const r = s.cli('audit', '--store', s.store);
  assert.equal(r.code, 1, 'critical findings give exit code 1');
  const report = s.readJson(REPORT);
  assert.ok(has(report, 'I-03', 'templates/em_abandoned_checkout_1/'), 'missing alt text → I-03');
  assert.ok(has(report, 'S-01', `templates/${TX}/`), 'oversize HTML → S-01');
  assert.ok(report.findings.some((f) => f.check === 'S-01' && f.severity === 'critical'));
  assert.ok(has(report, 'P-01', 'content/em_abandoned_checkout_2.'), 'undeclared placeholder → P-01');
  assert.ok(has(report, 'CNT-04', 'content/em_abandoned_checkout_2.'), 'uncited claim → CNT-04');
  assert.ok(has(report, 'WF-07', 'workflows/wf_abandoned_checkout.'), 'missing exit condition → WF-07');
  assert.deepEqual(report.readiness.emails, { em_abandoned_checkout_1: 'blocked', em_abandoned_checkout_2: 'blocked', [TX]: 'blocked' });
  assert.deepEqual(report.readiness.workflows, { wf_abandoned_checkout: 'blocked', wf_order_confirmation: 'blocked' });
  assert.equal(report.summary.deployment_ready, false);
  assert.equal(report.summary.blocked_artifacts, 5);
  assert.equal(report.summary.critical, report.findings.filter((f) => f.severity === 'critical').length);
  assert.ok(report.findings.filter((f) => f.severity === 'critical').every((f) => f.blocks_deployment));
  assert.equal(s.cli('validate', 'report', '--store', s.store).code, 0, 'a report with critical findings is still a consistent report');
  assert.match(s.read(REPORT_MD), /Blocked: wf_abandoned_checkout/);
});

test('QA-4 and review records: a critical review finding blocks the email and its workflow; it survives a re-run only while the content is unchanged', (t) => {
  const s = makeFullStore();
  t.after(s.cleanup);
  const review = (...extra) => s.cli('audit', 'review', '--store', s.store, ...extra);

  assert.equal(review('--email', TX).code, 1, 'refused without a report');
  assert.equal(s.cli('audit', '--store', s.store).code, 0);
  const manifestBefore = s.read('manifest.json');

  // Usage errors never change the report.
  const untouched = s.read(REPORT);
  assert.equal(review('--email', TX, '--finding', 'REV-02|critical|only three parts').code, 3);
  assert.equal(review('--email', TX, '--finding', 'XYZ-1|critical|/subject|m|f|email-copywriter').code, 3);
  assert.equal(review('--email', TX, '--finding', 'REV-02|fatal|/subject|m|f|email-copywriter').code, 3);
  assert.equal(review('--email', TX, '--finding', 'REV-02|critical|/subject|m|f|someone-else').code, 3);
  assert.equal(review('--email', 'em_not_there_1').code, 3);
  assert.equal(s.read(REPORT), untouched);

  const r = review('--email', TX, '--lang', 'en', '--answered', '5',
    '--finding', 'REV-02|critical|/blocks/3|A promotional sentence ("20% off your next order") appears in a transactional email.|Remove the sentence, or have the planner reclassify the email.|email-copywriter',
    '--finding', 'REV-06|warning|previews/390|The order table touches the right edge at 390 px.|Reduce the cell padding.|email-template-builder');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  let report = s.readJson(REPORT);
  const rev = report.findings.filter((f) => f.source === 'review');
  assert.equal(rev.length, 2);
  assert.equal(rev.find((f) => f.check === 'REV-02').artifact, `content/${TX}.en.content.json`);
  assert.equal(rev.find((f) => f.check === 'REV-06').artifact, `templates/${TX}/en/email.html`);
  assert.equal(report.readiness.emails[TX], 'blocked');
  assert.equal(report.readiness.workflows.wf_order_confirmation, 'blocked');
  assert.equal(report.readiness.workflows.wf_abandoned_checkout, 'ready_with_warnings');
  assert.equal(report.summary.deployment_ready, false);
  assert.equal(report.summary.critical, 1);
  assert.equal(report.review.status, 'partial');
  assert.equal(report.review.emails[TX].questions_answered, 5);
  assert.match(report.review.emails[TX].content_sha256, /^[0-9a-f]{64}$/);
  assert.equal(s.read('manifest.json'), manifestBefore, 'audit review does not touch the manifest');
  assert.equal(s.cli('validate', 'report', '--store', s.store).code, 0);

  // Re-running the deterministic audit keeps the review while the content hash is unchanged.
  assert.equal(s.cli('audit', '--store', s.store).code, 1);
  report = s.readJson(REPORT);
  assert.equal(report.findings.filter((f) => f.source === 'review').length, 2);
  assert.ok(report.review.emails[TX]);

  // Reviewing again replaces the email's review findings (here: reviewed clean).
  assert.equal(review('--email', TX).code, 0);
  report = s.readJson(REPORT);
  assert.equal(report.findings.filter((f) => f.source === 'review').length, 0);
  assert.equal(report.summary.deployment_ready, true);

  // Change the content: the report is stale, the review cannot be recorded, and a re-run drops the record.
  assert.equal(review('--email', TX, '--finding', 'REV-05|warning|/subject|Reads as a promise.|Rephrase.|email-copywriter').code, 0);
  editJson(s, `content/${TX}.en.content.json`, (c) => { c.subject = `${c.subject} (updated)`; });
  const stale = s.cli('validate', 'report', '--store', s.store, '--json');
  assert.equal(stale.code, 1);
  assert.ok(stale.json.findings.some((f) => f.check === 'RPT-05'), 'a stale report fails validate report');
  const rec = s.cli('manifest', 'record', '--store', s.store, '--stage', 'audit', '--json');
  assert.equal(rec.code, 1, 'the audit stage cannot be recorded against changed files');
  assert.equal(rec.json.recorded.length, 0);
  assert.equal(review('--email', TX).code, 1, 'refused: stale report');
  s.cli('audit', '--store', s.store);
  report = s.readJson(REPORT);
  assert.equal(report.findings.filter((f) => f.source === 'review').length, 0, 'review findings for changed content are dropped');
  assert.equal(report.review.emails?.[TX], undefined);
  assert.equal(report.review.status, 'not_run');
  assert.ok(report.findings.some((f) => f.check === 'AUD-04' && f.location === 'review' && f.artifact.includes(TX)));
});

test('partial packages: missing artifacts are findings; a scoped audit cannot be recorded', (t) => {
  const s = makeStore(); // profile, plan, workflows and content only: no templates, nothing recorded
  t.after(s.cleanup);
  let r = s.cli('audit', '--store', s.store);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  let report = s.readJson(REPORT);
  assert.ok(report.findings.some((f) => f.check === 'AUD-01' && f.artifact === 'templates' && f.severity === 'warning'), 'a stage that produced nothing is one warning');
  assert.equal(report.checks.find((c) => c.check === 'templates').status, 'skipped');
  assert.equal(report.checks.find((c) => c.check === 'links').status, 'skipped');
  assert.ok(!report.findings.some((f) => f.check === 'AUD-04' && f.location === 'links'), 'no link warning when there is nothing to link-check');

  fs.rmSync(path.join(s.root, 'workflows/wf_order_confirmation.workflow.json'));
  fs.rmSync(path.join(s.root, 'content/em_abandoned_checkout_2.en.content.json'));
  r = s.cli('audit', '--store', s.store);
  assert.equal(r.code, 1);
  report = s.readJson(REPORT);
  assert.ok(report.findings.some((f) => f.check === 'AUD-01' && f.severity === 'critical' && f.artifact === 'workflows/wf_order_confirmation.workflow.json'));
  assert.ok(report.findings.some((f) => f.check === 'AUD-01' && f.severity === 'critical' && f.artifact === 'content/em_abandoned_checkout_2.en.content.json'));
  assert.equal(report.readiness.workflows.wf_order_confirmation, 'blocked');
  assert.equal(report.readiness.emails.em_abandoned_checkout_2, 'blocked');
  assert.equal(report.readiness.workflows.wf_abandoned_checkout, 'blocked', 'a workflow containing a blocked email is blocked');

  r = s.cli('audit', '--store', s.store, '--only', 'em_abandoned_checkout_1');
  report = s.readJson(REPORT);
  assert.deepEqual(Object.keys(report.readiness.emails), ['em_abandoned_checkout_1']);
  assert.equal(report.summary.deployment_ready, false);
  assert.equal(report.checks.find((c) => c.check === 'scope').status, 'skipped');
  const v = s.cli('validate', 'report', '--store', s.store, '--json');
  assert.equal(v.code, 1);
  assert.ok(v.json.findings.some((f) => f.check === 'RPT-05'));
  assert.equal(s.cli('audit', '--store', s.store, '--only', 'wf_nothing_here').code, 3);
});

test('validate report: inconsistent counts, readiness and skipped checks without reasons are rejected', (t) => {
  const s = makeStore();
  t.after(s.cleanup);
  s.cli('audit', '--store', s.store);
  assert.equal(s.cli('validate', 'report', '--store', s.store).code, 0);
  const good = s.readJson(REPORT);
  const broken = (fn) => { const doc = structuredClone(good); fn(doc); s.writeJson(REPORT, doc); return s.cli('validate', 'report', '--store', s.store, '--json').json.findings.map((f) => f.check); };
  assert.ok(broken((d) => { d.summary.warning += 1; }).includes('RPT-01'));
  assert.ok(broken((d) => { d.readiness.emails.em_abandoned_checkout_1 = 'ready'; }).includes('RPT-02'));
  assert.ok(broken((d) => { d.findings[0].severity = 'critical'; }).includes('RPT-03'));
  assert.ok(broken((d) => { delete d.checks.find((c) => c.status === 'skipped').reason; }).includes('RPT-04'));
  assert.ok(broken((d) => { d.covers['business-profile.json'] = '0'.repeat(64); }).includes('RPT-05'));
  assert.ok(broken((d) => { d.findings.push({ ...d.findings[0] }); }).includes('RPT-03'));
});

test('package-level checks: protected footer facts, key-like strings, frequency simulation, attribution', (t) => {
  const s = makeStore();
  t.after(s.cleanup);
  // SEC-5 / AUD-02: the postal address is still needs_confirmation.
  editJson(s, 'business-profile.json', (p) => { p.sender.postal_address = { value: null, status: 'needs_confirmation' }; });
  const ent = loadEntities(s.root);
  const pf = checkProtectedFacts(s.root, ent);
  assert.ok(pf.some((f) => f.check === 'SEC-5' && f.severity === 'critical' && f.artifact.includes('em_abandoned_checkout_1')), 'commercial email → SEC-5');
  assert.ok(pf.some((f) => f.check === 'AUD-02' && f.severity === 'critical' && f.artifact.includes(TX)), 'transactional email → AUD-02');
  assert.equal(computeReadiness(pf, ent).emails.em_abandoned_checkout_1, 'blocked');

  // SEC-2: key-like strings anywhere under the store; the value is not printed in full.
  const secret = `sk_live_${'4eC39HqLyjWDarjtT1zdp7dc'}`;
  s.write('site/pages/notes.txt', `support\napi key: ${secret}\n`);
  const sec = scanSecrets(s.root);
  assert.equal(sec.length, 1);
  assert.deepEqual([sec[0].check, sec[0].severity, sec[0].artifact, sec[0].location], ['SEC-2', 'critical', 'site/pages/notes.txt', 'line 2']);
  assert.ok(!sec[0].message.includes(secret));
  const r = s.cli('audit', '--store', s.store);
  assert.equal(r.code, 1);
  assert.ok(!r.stdout.includes(secret) && !s.read(REPORT).includes(secret) && !s.read(REPORT_MD).includes(secret));
  assert.ok(has(s.readJson(REPORT), 'SEC-2', 'site/pages/notes.txt') && has(s.readJson(REPORT), 'SEC-5'));

  // Completeness on a plan whose workflow file is missing.
  fs.rmSync(path.join(s.root, 'workflows/wf_order_confirmation.workflow.json'));
  assert.ok(checkCompleteness(s.root, loadEntities(s.root)).some((f) => f.check === 'AUD-01' && f.artifact === 'workflows/wf_order_confirmation.workflow.json'));

  // Frequency: three commercial workflows sending within the same day against a 16-hour minimum gap.
  const wf = (id, wait, extra = {}) => ({ workflow_id: id, legal_class: 'commercial', start_at: 'w', frequency: { respect_global_cap: true, min_gap_between_marketing_emails: 'PT16H' },
    steps: [{ id: 'w', type: 'wait', duration: wait, next: 's' }, { id: 's', type: 'send_email', email_id: `em_${id}_1`, next: 'x' }, { id: 'x', type: 'exit', outcome: 'completed' }], ...extra });
  const sim = simulateFrequency([wf('wf_aaa', 'PT1H'), wf('wf_bbb', 'PT2H'), wf('wf_ccc', 'PT3H'), { ...wf('wf_ttt', 'PT1M'), legal_class: 'transactional' }]);
  assert.equal(sim.max_per_day, 4);
  assert.equal(sim.max_commercial_per_day, 3);
  assert.equal(sim.implied_commercial_cap, 2);
  const excl = simulateFrequency([wf('wf_aaa', 'PT1H', { mutually_exclusive_with: ['wf_bbb'] }), wf('wf_bbb', 'PT2H'), wf('wf_ccc', 'P3D')]);
  assert.equal(excl.max_commercial_per_day, 1, 'mutually exclusive workflows are not added; a send three days later is another window');

  // Attribution: by path, by directory, and by plan location.
  const e = { emails: ['em_one_1', 'em_two_1'], workflows: ['wf_one'], workflowOf: { em_one_1: 'wf_one', em_two_1: 'wf_one' } };
  assert.deepEqual(attribute({ artifact: 'templates/em_one_1/en/email.html' }, e), { emails: ['em_one_1'], workflows: [] });
  assert.deepEqual(attribute({ artifact: 'templates' }, e).emails, ['em_one_1', 'em_two_1']);
  assert.deepEqual(attribute({ artifact: 'plan/email-plan.json', location: '/emails/em_two_1/presentation_tier' }, e).emails, ['em_two_1']);
  assert.deepEqual(attribute({ artifact: 'design/email.tokens.json' }, e), { emails: [], workflows: [] });
});

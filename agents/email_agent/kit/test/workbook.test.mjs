// Review workbook (PRD §19, blueprint §3.9): acceptance tests XL-1, XL-2, XL-3, XL-5, the stage validator and the reader.
// XL-4 (import-review) belongs to the next slice; XL-6 (opening in Excel, LibreOffice, Google Sheets) is a manual check.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KIT, makeFullStore, makeStore, cleanReport } from './helpers.mjs';
import { sha256 } from '../lib/hash.mjs';
import { findPython } from '../lib/env.mjs';
import { orderSteps, longestPath, VISIBLE_SHEETS } from '../lib/workbook-model.mjs';
import { humanDuration, humanAmount, renderCondition, timingBasis } from '../lib/workbook-text.mjs';

const MODEL = 'reports/workbook-model.json';
const python = findPython();
const needsPython = { skip: python ? false : 'Python with XlsxWriter is not installed (node kit/cli.mjs setup)' };

let s;
let xlsx;
const must = (...args) => {
  const r = s.cli(...args);
  assert.equal(r.code, 0, `${args.join(' ')} failed (${r.code}):\n${r.stdout}${r.stderr}`);
  return r;
};
const fileHash = (rel) => sha256(fs.readFileSync(path.join(s.root, rel)));
const audit = () => { must('audit', '--store', s.store); must('manifest', 'record', '--store', s.store, '--stage', 'audit'); };
const sheetOf = (model, name) => model.sheets.find((x) => x.name === name);

/** Every differing cell of two models as "Sheet!row.key", plus "meta.<key>". */
function modelDiff(a, b) {
  const out = [];
  for (const key of new Set([...Object.keys(a.meta), ...Object.keys(b.meta)])) if (JSON.stringify(a.meta[key]) !== JSON.stringify(b.meta[key])) out.push(`meta.${key}`);
  assert.deepEqual(a.sheets.map((x) => x.name), b.sheets.map((x) => x.name));
  for (const [i, sa] of a.sheets.entries()) {
    const sb = b.sheets[i];
    assert.deepEqual(sa.columns, sb.columns, `columns of ${sa.name}`);
    assert.equal(sa.rows.length, sb.rows.length, `row count of ${sa.name}`);
    for (const [r, row] of sa.rows.entries()) for (const c of sa.columns) if (JSON.stringify(row[c.key]) !== JSON.stringify(sb.rows[r][c.key])) out.push(`${sa.name}!${r}.${c.key}`);
  }
  return out;
}

before(() => {
  s = makeFullStore();
  xlsx = `reports/${s.store}-email-automation.xlsx`;
  audit();
});
after(() => s?.cleanup());

test('XL-1: nine visible sheets plus _meta, row counts equal entity counts', needsPython, () => {
  const r = must('workbook', 'build', '--store', s.store, '--json');
  const model = s.readJson(MODEL);
  assert.deepEqual(model.sheets.filter((x) => !x.hidden).map((x) => x.name), VISIBLE_SHEETS);
  assert.equal(model.sheets.length, 10);
  assert.deepEqual(model.sheets.at(-1).name, '_meta');
  assert.equal(model.sheets.at(-1).hidden, true);
  assert.equal(r.json.consistency.ok, true);

  const plan = s.readJson('plan/email-plan.json');
  const workflows = Object.keys(plan.workflows).map((id) => s.readJson(`workflows/${id}.workflow.json`));
  const rows = (name) => sheetOf(model, name).rows.length;
  assert.equal(rows('Automation Overview'), workflows.length);
  assert.equal(rows('Sequence Timeline'), workflows.reduce((n, wf) => n + wf.steps.length, 0));
  assert.equal(rows('Email Inventory'), Object.values(plan.emails).reduce((n, e) => n + e.languages.length, 0));
  assert.equal(rows('Personalization Variables'), workflows.reduce((n, wf) => n + wf.variables.length, 0));
  assert.equal(rows('Validation Results'), s.readJson('reports/validation-report.json').findings.length);
  assert.ok(rows('Brand Design Tokens') > 20 && rows('Integration Requirements') > 0 && rows('Triggers and Conditions') > 0);

  // Derived values and defaults (PRD §19.2, §19.4).
  const overview = sheetOf(model, 'Automation Overview').rows.find((x) => x.workflow_id.text === 'wf_abandoned_checkout');
  assert.equal(overview.trigger, 'A checkout is abandoned');
  assert.equal(overview.total_duration, '1 day 1 hour');
  assert.equal(overview.legal_class, 'Commercial');
  assert.equal(overview.platform_support, 'native');
  assert.equal(overview.readiness, 'Ready with warnings');
  assert.equal(overview.review_status, 'Not reviewed');
  assert.deepEqual(overview.workflow_id, { text: 'wf_abandoned_checkout', sheet: 'Sequence Timeline', cell: 'A2' });
  const timeline = sheetOf(model, 'Sequence Timeline').rows.filter((x) => x.workflow_id === 'wf_abandoned_checkout');
  assert.deepEqual(timeline.map((x) => x.order), ['1', '2', '3', '4', '5']);
  assert.deepEqual(timeline.map((x) => x.cumulative), ['1 hour', '1 hour', '1 day 1 hour', '1 day 1 hour', '1 day 1 hour']);
  assert.equal(timeline[0].timing_basis, 'Vendor recommendation (KL-2)');
  assert.equal(timeline[1].subject, s.readJson('content/em_abandoned_checkout_1.en.content.json').subject);
  const inventory = sheetOf(model, 'Email Inventory').rows[0];
  assert.match(inventory.validation, /^(Pass|Warnings \(\d+\)|Critical \(\d+\))$/);
  assert.deepEqual(inventory.html_file, { text: 'email.html', path: '../templates/em_abandoned_checkout_1/en/email.html' });
  assert.ok(inventory.html_size_kb > 0);
  assert.ok(sheetOf(model, 'Personalization Variables').rows.every((x) => x.target_platform_name === ''), 'blank until handoff runs');
  assert.ok(sheetOf(model, 'Validation Results').rows.every((x) => x.resolution_status === 'Open'));
  assert.ok(sheetOf(model, 'Integration Requirements').rows.every((x) => x.status === 'Not started'));
  assert.match(model.meta.generated_date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(model.meta.generated_date, s.readJson('manifest.json').stages.audit.recorded_at.slice(0, 10));
  assert.ok(s.exists(xlsx));
});

test('XL-2: two builds give identical workbook bytes', needsPython, () => {
  const first = fileHash(xlsx);
  const firstModel = fileHash(MODEL);
  must('workbook', 'build', '--store', s.store);
  assert.equal(fileHash(MODEL), firstModel);
  assert.equal(fileHash(xlsx), first);
});

test('read_workbook.py reads every sheet back; _meta holds the model hash', needsPython, () => {
  const r = spawnSync(python.python, [path.join(KIT, 'workbook', 'read_workbook.py'), path.join(s.root, xlsx)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  const read = JSON.parse(r.stdout);
  const model = s.readJson(MODEL);
  assert.deepEqual(read.sheets.map((x) => [x.name, x.hidden]), model.sheets.map((x) => [x.name, x.hidden]));
  for (const [i, sheet] of model.sheets.entries()) {
    assert.deepEqual(read.sheets[i].rows[0], sheet.columns.map((c) => c.header), `header row of ${sheet.name}`);
    assert.equal(read.sheets[i].rows.length, sheet.rows.length + 1, `rows of ${sheet.name}`);
  }
  const overview = read.sheets[1].rows[1];
  assert.equal(overview[0], 'wf_abandoned_checkout');
  assert.equal(overview[6], 2, 'numbers come back as numbers');
  const meta = Object.fromEntries(read.sheets.at(-1).rows.slice(1));
  assert.equal(meta.model_sha256, fileHash(MODEL));
  assert.equal(meta.package_revision, model.meta.package_revision);
});

test('validate workbook passes on a fresh build; the stage records and the release gate can be approved', needsPython, () => {
  const v = must('validate', 'workbook', '--store', s.store, '--json');
  assert.deepEqual(v.json.findings, []);
  const rec = must('manifest', 'record', '--store', s.store, '--stage', 'workbook', '--json');
  assert.equal(rec.json.status, 'complete');
  assert.deepEqual([...rec.json.recorded].sort(), [xlsx, MODEL].sort());
  must('manifest', 'approve', '--store', s.store, '--gate', 'release', '--by', 'test');
  // Recording and approving do not change the model: the validator still passes.
  must('validate', 'workbook', '--store', s.store);
});

test('XL-3: changing one subject line changes exactly the affected cells', needsPython, () => {
  const before = s.readJson(MODEL);
  const rel = 'content/em_abandoned_checkout_1.en.content.json';
  const content = s.readJson(rel);
  const subject = content.subject.replace(/.$/, (ch) => (ch === 'x' ? 'y' : 'x')); // same length: the HTML size stays the same
  assert.notEqual(subject, content.subject);
  s.writeJson(rel, { ...content, subject });
  // The template source carries the subject in <mj-title>: the template builder updates it with the content.
  const source = 'templates/em_abandoned_checkout_1/en/source.mjml';
  assert.ok(s.read(source).includes(content.subject));
  s.write(source, s.read(source).replaceAll(content.subject, subject));
  must('manifest', 'record', '--store', s.store, '--stage', 'copy');
  must('template', 'build', '--store', s.store, '--all');
  must('manifest', 'record', '--store', s.store, '--stage', 'templates');
  audit();
  must('workbook', 'build', '--store', s.store);
  const now = s.readJson(MODEL);

  const timelineRow = sheetOf(now, 'Sequence Timeline').rows.findIndex((x) => x.email_id?.text === 'em_abandoned_checkout_1');
  const inventoryRow = sheetOf(now, 'Email Inventory').rows.findIndex((x) => x.email_id === 'em_abandoned_checkout_1');
  const affected = [`Sequence Timeline!${timelineRow}.subject`, `Email Inventory!${inventoryRow}.subject`];
  // The package revision moves with every recorded change; the date only if the audit is re-recorded on another day.
  const cover = (item) => `Cover!${sheetOf(now, 'Cover').rows.findIndex((x) => x.item === item)}.value`;
  const metaRow = (key) => `_meta!${sheetOf(now, '_meta').rows.findIndex((x) => x.key === key)}.value`;
  const bookkeeping = ['meta.package_revision', cover('Package revision'), metaRow('package_revision'), 'meta.generated_date', cover('Generated'), metaRow('generated_date')];

  const diff = modelDiff(before, now);
  assert.deepEqual(diff.filter((d) => !bookkeeping.includes(d)).sort(), [...affected].sort());
  assert.equal(sheetOf(now, 'Email Inventory').rows[inventoryRow].subject, subject);
  assert.equal(sheetOf(now, 'Sequence Timeline').rows[timelineRow].subject, subject);
  must('validate', 'workbook', '--store', s.store);
});

test('validate workbook fails after the model is edited, and when the workbook was built from another model', needsPython, () => {
  const original = s.read(MODEL);
  const model = JSON.parse(original);
  sheetOf(model, 'Automation Overview').rows[0].readiness = 'Ready';
  s.writeJson(MODEL, model);
  const edited = s.cli('validate', 'workbook', '--store', s.store, '--json');
  assert.equal(edited.code, 1);
  const checks = edited.json.findings.map((f) => f.check);
  assert.ok(checks.includes('WB-04'), 'model differs from a rebuild');
  assert.ok(checks.includes('WB-06'), '_meta hash no longer matches the model file');

  sheetOf(model, 'Automation Overview').rows.pop();
  s.writeJson(MODEL, model);
  assert.ok(s.cli('validate', 'workbook', '--store', s.store, '--json').json.findings.some((f) => f.check === 'WB-03'));

  s.write(MODEL, original);
  must('validate', 'workbook', '--store', s.store);
});

test('XL-5: a stale or missing validation report is refused with the reason', () => {
  const rel = 'content/em_abandoned_checkout_2.en.content.json';
  const original = s.read(rel);
  const modelBefore = s.exists(MODEL) ? fileHash(MODEL) : null;
  s.writeJson(rel, { ...JSON.parse(original), preview_text: 'Changed after the audit.' });
  const stale = s.cli('workbook', 'build', '--store', s.store);
  assert.equal(stale.code, 1);
  assert.match(stale.stdout, /refused: the validation report is stale/);
  assert.match(stale.stdout, /changed: content\/em_abandoned_checkout_2\.en\.content\.json/);
  assert.equal(s.exists(MODEL) ? fileHash(MODEL) : null, modelBefore, 'a refused build writes nothing');
  s.write(rel, original);

  const report = s.read('reports/validation-report.json');
  fs.rmSync(path.join(s.root, 'reports/validation-report.json'));
  const missing = s.cli('workbook', 'build', '--store', s.store);
  assert.equal(missing.code, 1);
  assert.match(missing.stdout, /refused: reports\/validation-report\.json is missing/);
  s.write('reports/validation-report.json', report);
});

test('import-review with a missing workbook file is a usage error', () => {
  const r = s.cli('workbook', 'import-review', 'x.xlsx', '--store', s.store);
  assert.equal(r.code, 3);
  assert.match(r.stdout + r.stderr, /not found/i);
});

test('a workflow-only package (no content, no templates) still builds, with blanks', () => {
  const w = makeStore();
  try {
    fs.rmSync(path.join(w.root, 'content'), { recursive: true, force: true });
    w.writeJson('reports/validation-report.json', cleanReport(w));
    const r = w.cli('workbook', 'build', '--store', w.store, '--json');
    assert.ok(python ? r.code === 0 : r.code === 2, `${r.stdout}${r.stderr}`);
    const model = w.readJson(MODEL);
    assert.equal(model.meta.generated_date, 'not recorded');
    const inventory = sheetOf(model, 'Email Inventory').rows;
    assert.equal(inventory.length, 3);
    for (const row of inventory) {
      assert.deepEqual([row.subject, row.preview_text, row.html_file, row.text_file, row.html_size_kb, row.validation], ['', '', '', '', '', '']);
      assert.ok(row.purpose && row.legal_class);
    }
    assert.ok(sheetOf(model, 'Sequence Timeline').rows.every((x) => x.subject === ''));
    assert.equal(sheetOf(model, 'Validation Results').rows.length, 0);
    assert.equal(sheetOf(model, 'Automation Overview').rows[0].readiness, 'Ready');
    if (python) assert.ok(w.exists(`reports/${w.store}-email-automation.xlsx`), 'an empty sheet is still written');
  } finally { w.cleanup(); }
});

test('plain language: durations, conditions, timing basis, branch order', () => {
  assert.equal(humanDuration('PT1H'), '1 hour');
  assert.equal(humanDuration('P2D', 'business_days'), '2 business days');
  assert.equal(humanDuration('P1DT30M'), '1 day 30 minutes');
  assert.equal(humanAmount({ sec: 0, bdays: 0 }), 'Immediately');
  assert.equal(timingBasis({ kind: 'assumption' }), 'Assumption — confirm');
  assert.equal(timingBasis({ kind: 'operator' }), 'Set by operator');
  assert.equal(renderCondition({ all: [{ fact: 'checkout.total_price', op: 'gt', value: 0 }, { any: [{ fact: 'customer.tags', op: 'contains', value: 'vip' }, { not: { fact: 'order.id', op: 'exists' } }] }] }),
    'checkout total price is greater than 0 and (customer tags contains vip or not (order id is present))');
  assert.equal(renderCondition({ event_occurred: { event: 'order.placed', since: 'trigger_time' } }, { 'order.placed': { label: 'An order is placed' } }),
    '"An order is placed" happened since the trigger');

  const wf = {
    start_at: 'wait_1',
    steps: [
      { id: 'wait_1', type: 'wait', duration: 'PT1H', next: 'check' },
      { id: 'check', type: 'branch', cases: [{ when: { fact: 'customer.orders_count', op: 'gt', value: 0 }, next: 'send_a' }], default: 'wait_b' },
      { id: 'send_a', type: 'send_email', email_id: 'em_x_1', next: 'end' },
      { id: 'wait_b', type: 'wait', duration: 'P2D', calendar: 'business_days', next: 'send_b' },
      { id: 'send_b', type: 'send_email', email_id: 'em_x_2', next: 'end' },
      { id: 'end', type: 'exit', outcome: 'completed' },
      { id: 'orphan', type: 'exit', outcome: 'never' },
    ],
  };
  const ordered = orderSteps(wf);
  assert.deepEqual(ordered.map((x) => `${x.order}:${x.step.id}`), ['1:wait_1', '2:check', '3a:send_a', '3b:wait_b', '4b:send_b', '5:end', '–:orphan']);
  assert.equal(ordered[2].condition, 'If customer orders count is greater than 0');
  assert.equal(ordered[3].condition, 'Otherwise');
  assert.equal(humanAmount(ordered[4].elapsed), '1 hour + 2 business days');
  assert.equal(humanAmount(longestPath(wf)), '1 hour + 2 business days');
});

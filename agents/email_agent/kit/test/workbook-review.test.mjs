// workbook import-review (PRD §19.5, rule XL-4): reviewer decisions come back as data in reports/review-log.json.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { makeFullStore, FIXTURES } from './helpers.mjs';
import { findPython } from '../lib/env.mjs';

const EDIT = path.join(FIXTURES, 'track-d', 'edit_workbook.py');
const python = findPython()?.python ?? null;
const skip = python ? false : 'Python with XlsxWriter is not installed';

let s, xlsx;

/** Hash every file of the store except the review log. */
function snapshot(root) {
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else out[path.relative(root, abs)] = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    }
  };
  walk(root);
  delete out[path.join('reports', 'review-log.json')];
  return out;
}

/** Copy the built workbook with the given cell edits applied. */
function edited(name, edits) {
  const out = path.join(s.outputs, name);
  const r = spawnSync(python, [EDIT, xlsx, out, JSON.stringify(edits)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return out;
}

const importReview = (file) => s.cli('workbook', 'import-review', '--store', s.store, file, '--json');
const ids = (key) => Object.keys(s.readJson('plan/email-plan.json')[key]).sort();

before(() => {
  if (skip) return;
  s = makeFullStore();
  for (const args of [['audit', '--store', s.store], ['manifest', 'record', '--store', s.store, '--stage', 'audit'], ['workbook', 'build', '--store', s.store]]) {
    const r = s.cli(...args);
    assert.equal(r.code, 0, `${args.join(' ')}\n${r.stdout}${r.stderr}`);
  }
  xlsx = path.join(s.root, 'reports', `${s.store}-email-automation.xlsx`);
});
after(() => s?.cleanup());

test('XL-4: change requests are logged with IDs and notes, and the release gate is refused', { skip }, () => {
  const wf = ids('workflows')[0];
  const em = ids('emails')[0];
  const file = edited('changes.xlsx', [
    { sheet: 'Automation Overview', row_id: wf, column_header: 'Review status', value: 'Changes requested' },
    { sheet: 'Automation Overview', row_id: wf, column_header: 'Reviewer notes', value: 'Wait two hours, not one.' },
    { sheet: 'Email Inventory', row_id: em, column_header: 'Review status', value: 'Changes requested' },
    { sheet: 'Email Inventory', row_id: em, column_header: 'Reviewer notes', value: 'Subject is too long.' },
  ]);
  const before = snapshot(s.root);
  const r = importReview(file);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(snapshot(s.root), before, 'no file other than the review log changes');
  const log = s.readJson('reports/review-log.json');
  assert.equal(log.schema, 'urn:emailkit:review-log');
  assert.equal(log.model_hash_matches, true);
  assert.deepEqual(log.items, [
    { id: wf, kind: 'workflow', sheet: 'Automation Overview', review_status: 'Changes requested', notes: 'Wait two hours, not one.' },
    { id: em, kind: 'email', sheet: 'Email Inventory', review_status: 'Changes requested', notes: 'Subject is too long.' },
  ]);
  assert.deepEqual(log.ignored_edits, []);
  assert.deepEqual(r.json.changes_requested, [wf, em]);

  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'workbook').code, 0);
  const gate = s.cli('manifest', 'approve', '--store', s.store, '--gate', 'release', '--by', 'test');
  assert.equal(gate.code, 1, gate.stdout);
  assert.match(gate.stdout, new RegExp(`${wf}.*${em}`));
});

test('an approved-only workbook lets the release gate be approved', { skip }, () => {
  const edits = [
    ...ids('workflows').map((id) => ({ sheet: 'Automation Overview', row_id: id, column_header: 'Review status', value: 'Approved' })),
    ...ids('emails').map((id) => ({ sheet: 'Email Inventory', row_id: id, column_header: 'Review status', value: 'Approved' })),
  ];
  const r = importReview(edited('approved.xlsx', edits));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.approved, [...ids('workflows'), ...ids('emails')]);
  assert.deepEqual(r.json.changes_requested, []);
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'workbook').code, 0);
  const gate = s.cli('manifest', 'approve', '--store', s.store, '--gate', 'release', '--by', 'test');
  assert.equal(gate.code, 0, gate.stdout);
});

test('an edit to a locked column is ignored and reported; a value outside the list is a warning', { skip }, () => {
  const em = ids('emails')[0];
  const original = s.readJson('reports/workbook-model.json').sheets.find((x) => x.name === 'Email Inventory').rows.find((x) => x.email_id === em).subject;
  const r = importReview(edited('locked.xlsx', [
    { sheet: 'Email Inventory', row_id: em, column_header: 'Subject', value: 'A better subject' },
    { sheet: 'Email Inventory', row_id: em, column_header: 'Review status', value: 'Looks fine' },
  ]));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const log = s.readJson('reports/review-log.json');
  assert.deepEqual(log.ignored_edits, [{ sheet: 'Email Inventory', row_id: em, column: 'Subject', found: 'A better subject', expected: original }]);
  assert.deepEqual(log.items, []);
  assert.ok(log.warnings.some((w) => w.includes('"Looks fine" is not an allowed value')), log.warnings.join('\n'));
  assert.match(r.stdout, /ignored: Email Inventory/);
});

test('a workbook from an older package revision imports with a warning', { skip }, () => {
  const wf = ids('workflows')[1];
  const r = importReview(edited('old.xlsx', [
    { sheet: '_meta', row_id: 'package_revision', column_header: 'Value', value: '1' },
    { sheet: '_meta', row_id: 'model_sha256', column_header: 'Value', value: '0'.repeat(64) },
    { sheet: 'Automation Overview', row_id: wf, column_header: 'Review status', value: 'Rejected' },
  ]));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const log = s.readJson('reports/review-log.json');
  assert.equal(log.package_revision, 1);
  assert.ok(log.current_package_revision > 1);
  assert.equal(log.model_hash_matches, false);
  assert.ok(log.warnings.some((w) => w.includes('package revision 1')), log.warnings.join('\n'));
  assert.ok(log.warnings.some((w) => w.includes('model hash')), log.warnings.join('\n'));
  assert.deepEqual(log.items.map((i) => [i.id, i.review_status]), [[wf, 'Rejected']]);
});

test('import-review refuses a workbook that was not built by the toolkit, and needs a file', { skip }, () => {
  assert.equal(s.cli('workbook', 'import-review', '--store', s.store).code, 3);
  const bogus = path.join(s.outputs, 'bogus.xlsx');
  fs.writeFileSync(bogus, 'not a zip');
  assert.equal(importReview(bogus).code, 1);
});

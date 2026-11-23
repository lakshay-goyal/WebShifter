// Semantic rules for `validate workbook` (blueprint §3.9 validation checklist; PRD §19). The workbook stage validator.
// `families.workbook` in pipeline.json is empty, so the model is schema-validated here. Pure: reads only. The .xlsx is
// read back with kit/workbook/read_workbook.py (Python standard library); without Python, WB-06 and WB-07 become one warning.
//
// | ID    | Severity | Rule                                                                                                   |
// |-------|----------|--------------------------------------------------------------------------------------------------------|
// | WB-01 | critical | reports/workbook-model.json exists and is valid against urn:emailkit:workbook-model                   |
// | WB-02 | critical | Nine visible sheets plus hidden `_meta`, in the specified order                                        |
// | WB-03 | critical | Row counts equal entity counts: workflows, steps, emails × languages, variables, tokens,               |
// |       |          | requirements, findings                                                                                 |
// | WB-04 | critical | The model equals a fresh rebuild from the canonical files (a stale or edited model fails)              |
// | WB-05 | critical | reports/<store_id>-email-automation.xlsx exists                                                        |
// | WB-06 | critical | The hash on the workbook's `_meta` sheet equals the SHA-256 of workbook-model.json                     |
// |       | warning  | … when no Python interpreter is available to read the workbook back (the check did not run)            |
// | WB-07 | critical | The workbook's sheets, their order and their header rows equal the model's                             |
import fs from 'node:fs';
import { finding } from '../findings.mjs';
import { hashJson } from '../hash.mjs';
import { validateDoc } from '../schema.mjs';
import { MODEL_REL, xlsxRel, VISIBLE_SHEETS, META_SHEET, buildModel, loadContext, entityCounts, consistency } from '../workbook-model.mjs';
import { modelPath, xlsxPath, bytesHash, readWorkbook, storedModelHash } from '../workbook.mjs';

const OWNER = 'excel-report-builder';
const REBUILD = (store) => `Rebuild the workbook: node kit/cli.mjs workbook build --store ${store}`;

export async function check({ store }) {
  const out = [];
  const add = (id, artifact, message, extra = {}) => out.push(finding({
    check: id, severity: 'critical', area: 'workbook', artifact, message, recommended_fix: REBUILD(store), owner_skill: OWNER, ...extra,
  }));

  const file = modelPath(store);
  if (!fs.existsSync(file)) {
    add('WB-01', MODEL_REL, 'The workbook model has not been built.');
    return out;
  }
  let model = null;
  try { model = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { add('WB-01', MODEL_REL, `The workbook model is not valid JSON: ${err.message}`); }
  if (!model) return out;
  const schema = validateDoc(model, 'workbook-model');
  for (const e of schema.errors) add('WB-01', MODEL_REL, e.message, { location: e.pointer });
  if (!schema.ok) return out;

  const names = model.sheets.map((s) => `${s.name}${s.hidden ? ' (hidden)' : ''}`);
  const expected = [...VISIBLE_SHEETS, `${META_SHEET} (hidden)`];
  if (names.join('|') !== expected.join('|')) {
    add('WB-02', MODEL_REL, `Sheets are ${names.join(', ') || 'none'}; expected ${expected.join(', ')}.`, { location: '/sheets' });
  }

  const counted = consistency(model, entityCounts(loadContext(store)));
  for (const c of counted.checks.filter((x) => x.rows !== x.expected)) {
    add('WB-03', MODEL_REL, `Sheet "${c.sheet}" has ${c.rows ?? 'no'} row(s) but the package has ${c.expected} ${c.entity.replace('_', ' ')}.`, { location: c.sheet });
  }

  const fresh = buildModel(store);
  if (hashJson(model) !== hashJson(fresh)) {
    const differing = fresh.sheets.filter((s) => hashJson(s) !== hashJson(model.sheets.find((m) => m.name === s.name) ?? null)).map((s) => s.name);
    if (hashJson(model.meta) !== hashJson(fresh.meta)) differing.unshift('meta');
    add('WB-04', MODEL_REL, `The workbook model differs from a rebuild from the canonical files (${differing.join(', ') || 'structure'}): it is stale or was edited.`);
  }

  const xlsx = xlsxRel(store);
  if (!fs.existsSync(xlsxPath(store))) {
    add('WB-05', xlsx, 'The workbook file has not been built.', { recommended_fix: `${REBUILD(store)} (needs Python with XlsxWriter: node kit/cli.mjs setup)` });
    return out;
  }
  const read = readWorkbook(xlsxPath(store));
  if (read.unavailable) {
    out.push(finding({
      check: 'WB-06', severity: 'warning', area: 'workbook', artifact: xlsx, owner_skill: OWNER,
      message: 'No Python interpreter was found, so the workbook could not be read back: its `_meta` hash and headers were not checked.',
      recommended_fix: 'Install Python 3 (node kit/cli.mjs setup), then run: node kit/cli.mjs validate workbook --store ' + store,
    }));
    return out;
  }
  if (read.error) {
    add('WB-06', xlsx, `The workbook could not be read back: ${read.error}`);
    return out;
  }
  const stored = storedModelHash(read);
  const current = bytesHash(file);
  if (stored !== current) {
    add('WB-06', xlsx, `The workbook was built from another model: its _meta hash is ${stored ? `${stored.slice(0, 12)}…` : 'missing'}, workbook-model.json is ${current.slice(0, 12)}….`, { location: '_meta' });
  }
  const sheetNames = read.sheets.map((s) => `${s.name}${s.hidden ? ' (hidden)' : ''}`);
  if (sheetNames.join('|') !== names.join('|')) {
    add('WB-07', xlsx, `The workbook's sheets are ${sheetNames.join(', ')}; the model has ${names.join(', ')}.`);
  } else {
    for (const [i, s] of model.sheets.entries()) {
      const headers = s.columns.map((c) => c.header);
      if (JSON.stringify(read.sheets[i].rows[0] ?? []) !== JSON.stringify(headers)) add('WB-07', xlsx, `The header row of sheet "${s.name}" differs from the model's columns.`, { location: s.name });
    }
  }
  return out;
}

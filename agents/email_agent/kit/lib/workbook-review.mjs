// workbook import-review: a reviewed .xlsx → reports/review-log.json (PRD §19.5, rule XL-4).
// The workbook is compared cell by cell with the current reports/workbook-model.json. Values in editable columns that
// differ from the model are review data; differences anywhere else are ignored edits to locked columns (reported, never
// applied). No canonical file is ever changed: the only file written is the review log.
import fs from 'node:fs';
import path from 'node:path';
import { storeDir, readJson, writeJson } from './paths.mjs';
import { META_SHEET } from './workbook-model.mjs';
import { modelPath, bytesHash, storedModelHash } from './workbook.mjs';

export const REVIEW_LOG_REL = 'reports/review-log.json';

/** Sheets whose rows are review items, and the kind of item each row is. */
export const ITEM_KINDS = {
  'Automation Overview': 'workflow',
  'Email Inventory': 'email',
  'Validation Results': 'finding',
  'Integration Requirements': 'integration',
  'Brand Design Tokens': 'token',
};
const STATUS_KEYS = ['review_status', 'resolution_status', 'status'];
const NOTES_KEY = 'reviewer_notes';

/** A model or workbook cell as comparable text: links compare by their text, empty cells as ''. */
export function cellText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return v.text === undefined || v.text === null ? '' : String(v.text);
  return String(v);
}

/** Row keys: the first column's value, or `<value>#<n>` when the first column repeats within the sheet. */
function rowKeys(firstValues, unique) {
  const seen = new Map();
  return firstValues.map((v) => {
    if (unique) return v;
    const n = (seen.get(v) ?? 0) + 1;
    seen.set(v, n);
    return `${v}#${n}`;
  });
}

const metaValue = (read, key) => {
  const meta = (read?.sheets ?? []).find((s) => s.name === META_SHEET);
  const row = (meta?.rows ?? []).find((r) => r[0] === key);
  return row ? row[1] : undefined;
};

/** Allowed values for an editable column in a given model row (validation_by narrows the list, e.g. for critical findings). */
function allowedValues(col, modelRow) {
  if (!Array.isArray(col.validation)) return null;
  const by = col.validation_by;
  if (by && modelRow) {
    const narrowed = by.values?.[cellText(modelRow[by.key])];
    if (Array.isArray(narrowed)) return narrowed;
  }
  return col.validation;
}

/**
 * Compare a workbook read with readWorkbook() against the current model and build the review log.
 * @returns {{log:object, refused?:string}}
 */
export function compareWorkbook(store, read, model, { manifestRevision, modelHash }) {
  const warnings = [];
  const ignored = [];
  const items = [];
  const changedRows = [];
  const storeId = metaValue(read, 'store_id');
  if (storeId !== undefined && storeId !== store) return { refused: `the workbook belongs to store "${storeId}", not "${store}".` };
  const wbRevision = metaValue(read, 'package_revision');
  const packageRevision = Number.isInteger(wbRevision) ? wbRevision : Number.parseInt(wbRevision, 10);
  if (!Number.isInteger(packageRevision)) return { refused: `the _meta sheet has no package revision.` };
  const storedHash = storedModelHash(read);
  const hashMatches = Boolean(storedHash) && storedHash === modelHash;

  const readSheets = new Map((read.sheets ?? []).map((s) => [s.name, s]));
  model.sheets.forEach((sheet, sheetIndex) => {
    if (sheet.name === META_SHEET) return;
    const wb = readSheets.get(sheet.name);
    if (!wb) { warnings.push(`Sheet "${sheet.name}" is missing from the workbook; nothing was read from it.`); return; }
    const header = (wb.rows[0] ?? []).map(cellText);
    const colIndex = new Map();
    for (const col of sheet.columns) {
      const i = header.indexOf(col.header);
      if (i < 0) warnings.push(`Sheet "${sheet.name}": column "${col.header}" is missing from the workbook; it was not read.`);
      else colIndex.set(col.key, i);
    }
    const extra = header.filter((h) => h && !sheet.columns.some((c) => c.header === h));
    if (extra.length) warnings.push(`Sheet "${sheet.name}": column(s) added in the workbook were ignored: ${extra.join(', ')}.`);

    const first = sheet.columns[0];
    const modelFirst = sheet.rows.map((r) => cellText(r[first.key]));
    const unique = new Set(modelFirst).size === modelFirst.length;
    const modelKeys = rowKeys(modelFirst, unique);
    const modelByKey = new Map(modelKeys.map((k, i) => [k, sheet.rows[i]]));
    const fi = colIndex.get(first.key) ?? 0;
    const wbRows = wb.rows.slice(1).filter((r) => (r ?? []).some((c) => cellText(c) !== ''));
    const wbKeys = rowKeys(wbRows.map((r) => cellText(r[fi])), unique);
    const wbKeySet = new Set(wbKeys);
    const missing = modelKeys.filter((k) => !wbKeySet.has(k));
    if (missing.length) warnings.push(`Sheet "${sheet.name}": ${missing.length} row(s) of the current package are not in the workbook: ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ' …' : ''}.`);

    const kind = ITEM_KINDS[sheet.name];
    const statusCol = sheet.columns.find((c) => c.editable && STATUS_KEYS.includes(c.key));
    const notesCol = sheet.columns.find((c) => c.editable && c.key === NOTES_KEY);
    wbRows.forEach((row, ri) => {
      const key = wbKeys[ri];
      const id = cellText(row[fi]);
      const modelRow = modelByKey.get(key);
      if (!modelRow) warnings.push(`Sheet "${sheet.name}": row "${id}" is not in the current package; its review data was ${kind ? 'recorded but may be stale' : 'ignored'}.`);
      let rowChanged = false;
      const review = {};
      for (const col of sheet.columns) {
        if (!colIndex.has(col.key)) continue;
        const found = cellText(row[colIndex.get(col.key)]);
        const expected = modelRow ? cellText(modelRow[col.key]) : '';
        if (!col.editable) {
          if (col.kind === 'swatch') continue; // written as a cell fill, not text: nothing to compare
          if (modelRow && found !== expected) {
            ignored.push({ sheet: sheet.name, row_id: id, column: col.header, found, expected });
            rowChanged = true;
          }
          continue;
        }
        const value = found.trim();
        const fallback = expected || (allowedValues(col, modelRow)?.[0] ?? '');
        if (value === '' || value === fallback) continue;
        const allowed = allowedValues(col, modelRow);
        if (allowed && !allowed.includes(value)) {
          warnings.push(`Sheet "${sheet.name}", row "${id}", column "${col.header}": "${value}" is not an allowed value (${allowed.join(', ')}); it was not applied.`);
          continue;
        }
        review[col.key] = value;
      }
      if (!kind || !Object.keys(review).length) return;
      const item = {
        id, kind, sheet: sheet.name,
        review_status: statusCol ? (review[statusCol.key] ?? null) : null,
        notes: notesCol ? (review[notesCol.key] ?? '') : '',
      };
      for (const [k, v] of Object.entries(review)) if (k !== statusCol?.key && k !== notesCol?.key) item[k] = v;
      item._order = [sheetIndex, id];
      items.push(item);
      if (rowChanged) changedRows.push(id);
    });
  });

  items.sort((a, b) => a._order[0] - b._order[0] || (a._order[1] < b._order[1] ? -1 : a._order[1] > b._order[1] ? 1 : 0));
  for (const i of items) delete i._order;

  if (packageRevision < manifestRevision) {
    warnings.unshift(`The workbook was built for package revision ${packageRevision}; the package is now at revision ${manifestRevision}. Review statuses may refer to content that has since changed — rebuild the workbook and confirm them.`);
  }
  if (!hashMatches) {
    warnings.unshift(`The workbook's model hash ${storedHash ? 'differs from' : 'is missing; it cannot be matched to'} the current ${'reports/workbook-model.json'}.`
      + (changedRows.length ? ` Reviewed rows that differ from the current package: ${changedRows.join(', ')}.` : ' No reviewed row differs from the current package.'));
  }

  return {
    log: {
      schema: 'urn:emailkit:review-log', schema_version: '1-0-0', store_id: store,
      package_revision: packageRevision, current_package_revision: manifestRevision,
      model_hash_matches: hashMatches, items, ignored_edits: ignored, warnings,
    },
    changedRows,
  };
}

/** Load the current model and its hash, or null when it has not been built. */
export function loadModel(store) {
  const file = modelPath(store);
  if (!fs.existsSync(file)) return null;
  return { model: readJson(file), hash: bytesHash(file) };
}

export function writeReviewLog(store, log) {
  const file = path.join(storeDir(store), REVIEW_LOG_REL);
  writeJson(file, log);
  return file;
}

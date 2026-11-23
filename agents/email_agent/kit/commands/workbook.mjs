// workbook build --store <id>          — canonical JSON → reports/workbook-model.json → reports/<store_id>-email-automation.xlsx
// workbook import-review --store <id> <file.xlsx> — reviewed workbook → reports/review-log.json (data only; XL-4)
//
// The build refuses (exit 1) when the validation report is missing or does not cover the current files (XL-5): a
// workbook must never show readiness that was computed for other content. The model is written before the script runs,
// so when Python or XlsxWriter is missing (exit 2) reports/workbook-model.json is still there and reviewable.
import { EXIT, UsageError, EnvError, need } from '../lib/cli.mjs';
import { storeDir } from '../lib/paths.mjs';
import { requirePython } from '../lib/env.mjs';
import { loadReport, coverDifferences, REPORT_JSON } from '../lib/audit.mjs';
import { MODEL_REL, xlsxRel, loadContext, entityCounts, consistency, sheetCounts } from '../lib/workbook-model.mjs';
import { writeModel, runBuildScript, xlsxPath, bytesHash, readWorkbook } from '../lib/workbook.mjs';
import { compareWorkbook, loadModel, writeReviewLog, REVIEW_LOG_REL } from '../lib/workbook-review.mjs';
import { loadManifest } from '../lib/manifest.mjs';
import { validateDoc } from '../lib/schema.mjs';
import fs from 'node:fs';
import path from 'node:path';

export const meta = {
  summary: 'Build the Excel review workbook from canonical files',
  usage: ['workbook build --store <id>', 'workbook import-review --store <id> <file.xlsx>'],
};

const refusal = (store, reason, lines = []) => ({
  code: EXIT.FINDINGS,
  summary: [`workbook build refused: ${reason}`, ...lines, `Run the audit first: node kit/cli.mjs audit --store ${store}`],
  data: { store, refused: true, reason },
});

function build(store) {
  const root = storeDir(store);
  const report = loadReport(store);
  if (!report) return refusal(store, `${REPORT_JSON} is missing or unreadable.`);
  const stale = coverDifferences(root, report.covers);
  if (stale.length) {
    return refusal(store, `the validation report is stale — ${stale.length} file(s) differ from what it covers.`,
      [...stale.slice(0, 10).map((d) => `  ${d.state}: ${d.path}`), ...(stale.length > 10 ? [`  … ${stale.length - 10} more`] : [])]);
  }

  const { model, file, sha256 } = writeModel(store);
  const sheets = sheetCounts(model);
  const check = consistency(model, entityCounts(loadContext(store)));
  const visible = sheets.filter((s) => !s.hidden);
  const lines = [
    `Sheets: ${visible.length} visible + ${sheets.filter((s) => s.hidden).map((s) => s.name).join(', ')}`,
    ...sheets.map((s) => `  ${s.name}: ${s.rows} row(s)`),
    `Consistency check (row counts equal entity counts): ${check.ok ? 'passed' : 'FAILED'} — ${check.checks.map((c) => `${c.entity} ${c.rows}/${c.expected}`).join(', ')}`,
    `Wrote ${MODEL_REL} (package revision ${model.meta.package_revision}, sha256 ${sha256.slice(0, 12)}…)`,
  ];
  const data = { store, model: MODEL_REL, model_sha256: sha256, sheets, consistency: check, package_revision: model.meta.package_revision };

  let python;
  try {
    python = requirePython().python;
  } catch (err) {
    if (!(err instanceof EnvError)) throw err;
    throw new EnvError(`${err.message} ${MODEL_REL} was written and can be reviewed as it is; the .xlsx was not built.`, err.fix);
  }
  const rel = xlsxRel(store);
  const result = runBuildScript(python, file, xlsxPath(store));
  if (!result.ok && result.missing) {
    throw new EnvError(`XlsxWriter could not be used (${result.message}). ${MODEL_REL} was written; the .xlsx was not built.`, 'node kit/cli.mjs setup');
  }
  if (!result.ok) return { code: EXIT.FINDINGS, summary: [...lines, `The workbook script failed: ${result.message}`], data: { ...data, xlsx: null } };
  const xlsxHash = bytesHash(xlsxPath(store));
  lines.push(`Wrote ${rel} (sha256 ${xlsxHash.slice(0, 12)}…)`,
    'Editable columns: Review status, Reviewer notes, Owner, Status, Resolution status. Everything else is locked.');
  return { code: check.ok ? EXIT.OK : EXIT.FINDINGS, summary: lines, data: { ...data, xlsx: rel, xlsx_sha256: xlsxHash } };
}

const importRefusal = (store, reason) => ({
  code: EXIT.FINDINGS,
  summary: [`workbook import-review refused: ${reason}`],
  data: { store, refused: true, reason },
});

function importReview(store, fileArg) {
  if (!fileArg) throw new UsageError(`Name the reviewed workbook. Usage: ${meta.usage[1]}`);
  const file = path.resolve(fileArg);
  if (!fs.existsSync(file)) throw new UsageError(`Workbook not found: ${fileArg}`);
  const current = loadModel(store);
  if (!current) return importRefusal(store, `${MODEL_REL} is missing — build the workbook first: node kit/cli.mjs workbook build --store ${store}`);
  const read = readWorkbook(file);
  if (read.unavailable) throw new EnvError('Python 3 was not found; it is needed to read the workbook.', 'node kit/cli.mjs setup');
  if (read.error) return importRefusal(store, `the workbook could not be read: ${read.error}`);
  if (!(read.sheets ?? []).some((s) => s.name === '_meta')) return importRefusal(store, 'the workbook has no _meta sheet, so it was not built by this toolkit.');

  const manifestRevision = loadManifest(store)?.package_revision ?? 0;
  const res = compareWorkbook(store, read, current.model, { manifestRevision, modelHash: current.hash });
  if (res.refused) return importRefusal(store, res.refused);
  const { log } = res;
  const valid = validateDoc(log, 'review-log');
  if (!valid.ok) return importRefusal(store, `the review log does not match its schema: ${valid.errors.slice(0, 3).map((e) => `${e.pointer} ${e.message}`).join('; ')}`);
  writeReviewLog(store, log);

  const by = (status) => log.items.filter((i) => i.review_status === status).map((i) => i.id);
  const approved = by('Approved'), changes = by('Changes requested'), rejected = by('Rejected');
  const list = (ids) => (ids.length ? ids.join(', ') : '—');
  const lines = [
    `Read ${path.basename(file)} (package revision ${log.package_revision}; package now at ${log.current_package_revision}; model hash ${log.model_hash_matches ? 'matches' : 'DIFFERS'})`,
    `Approved (${approved.length}): ${list(approved)}`,
    `Changes requested (${changes.length}): ${list(changes)}`,
    `Rejected (${rejected.length}): ${list(rejected)}`,
    `Review items recorded: ${log.items.length} · ignored edits to locked columns: ${log.ignored_edits.length}`,
    ...log.ignored_edits.slice(0, 10).map((e) => `  ignored: ${e.sheet} / ${e.row_id} / ${e.column}`),
    ...log.warnings.slice(0, 15).map((w) => `  warning: ${w}`),
    `Wrote ${REVIEW_LOG_REL}. No canonical file was changed.`,
  ];
  return {
    code: EXIT.OK, summary: lines,
    data: { store, review_log: REVIEW_LOG_REL, approved, changes_requested: changes, rejected, items: log.items.length, ignored_edits: log.ignored_edits.length, warnings: log.warnings, model_hash_matches: log.model_hash_matches },
  };
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'build') return build(need(args, 'store'));
  if (sub === 'import-review') return importReview(need(args, 'store'), args._[1]);
  throw new UsageError(`Unknown workbook subcommand "${sub ?? ''}". Usage: ${meta.usage[0]}`);
}

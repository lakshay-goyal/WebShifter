// Workbook files and the two Python scripts in kit/workbook/: the writer (XlsxWriter) and the standard-library reader.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KIT_DIR, storeDir, writeJson } from './paths.mjs';
import { sha256 } from './hash.mjs';
import { findPython } from './env.mjs';
import { MODEL_REL, xlsxRel, buildModel } from './workbook-model.mjs';

export const BUILD_SCRIPT = path.join(KIT_DIR, 'workbook', 'build_workbook.py');
export const READ_SCRIPT = path.join(KIT_DIR, 'workbook', 'read_workbook.py');

export const modelPath = (store) => path.join(storeDir(store), MODEL_REL);
export const xlsxPath = (store) => path.join(storeDir(store), xlsxRel(store));

/** SHA-256 of a file's bytes: the hash the `_meta` sheet stores for workbook-model.json. */
export const bytesHash = (file) => sha256(fs.readFileSync(file));

/** Build the model from canonical files and write reports/workbook-model.json. */
export function writeModel(store) {
  const model = buildModel(store);
  const file = modelPath(store);
  writeJson(file, model);
  return { model, file, sha256: bytesHash(file) };
}

/** Run build_workbook.py. @returns {{ok:boolean, missing?:boolean, message?:string}} missing: XlsxWriter cannot be imported */
export function runBuildScript(python, modelFile, outFile) {
  const r = spawnSync(python, [BUILD_SCRIPT, modelFile, outFile], { encoding: 'utf8' });
  if (r.status === 0) return { ok: true };
  const message = (r.error?.message ?? r.stderr ?? '').trim().split('\n').slice(-3).join(' ').slice(0, 400);
  return { ok: false, missing: Boolean(r.error) || r.status === 2, message };
}

/** A Python 3 interpreter for the reader, which needs the standard library only. */
function anyPython() {
  const found = findPython();
  if (found) return found.python;
  for (const c of ['python3', 'python']) {
    const r = spawnSync(c, ['-c', 'import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)'], { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  return null;
}

/**
 * Read an .xlsx back with read_workbook.py.
 * @returns {{sheets:{name:string, hidden:boolean, rows:any[][]}[]} | {unavailable:true} | {error:string}}
 */
export function readWorkbook(file) {
  const python = anyPython();
  if (!python) return { unavailable: true };
  const r = spawnSync(python, [READ_SCRIPT, file], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.error?.message ?? r.stderr ?? '').trim().slice(0, 300) || `exit code ${r.status}` };
  try { return JSON.parse(r.stdout); } catch (err) { return { error: `reader output is not JSON: ${err.message}` }; }
}

/** The model hash stored on the `_meta` sheet of a workbook read with readWorkbook(), or null. */
export function storedModelHash(read) {
  const meta = (read?.sheets ?? []).find((s) => s.name === '_meta');
  const row = (meta?.rows ?? []).find((r) => r[0] === 'model_sha256');
  return typeof row?.[1] === 'string' ? row[1] : null;
}

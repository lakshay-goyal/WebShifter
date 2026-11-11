// JSON Schema 2020-12 validation with a pinned Ajv and format assertion (PRD §18.1, §18.3).
// Schemas live at kit/schemas/<name>/<version>.schema.json with $id urn:emailkit:<name>:<version>.
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { KIT_DIR, readJson } from './paths.mjs';

const SCHEMAS_DIR = path.join(KIT_DIR, 'schemas');
let ajv;

function getAjv() {
  if (ajv) return ajv;
  ajv = new Ajv2020({ allErrors: true, strict: false, allowUnionTypes: true, discriminator: true });
  addFormats(ajv);
  for (const name of fs.readdirSync(SCHEMAS_DIR).sort()) {
    const dir = path.join(SCHEMAS_DIR, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.schema.json')).sort()) ajv.addSchema(readJson(path.join(dir, f)));
  }
  return ajv;
}

/** Schema name and version a document declares. Token files declare them under $extensions["dev.emailkit"]. */
export function declaredSchema(doc) {
  const ext = doc?.$extensions?.['dev.emailkit'];
  const urn = doc?.schema ?? ext?.schema;
  const version = doc?.schema_version ?? ext?.schema_version;
  const m = /^urn:emailkit:([a-z-]+)$/.exec(urn || '');
  return { name: m ? m[1] : null, version: version ?? null };
}

export function listSchemas() {
  return fs.readdirSync(SCHEMAS_DIR).filter((n) => fs.statSync(path.join(SCHEMAS_DIR, n)).isDirectory()).sort()
    .map((name) => ({ name, versions: fs.readdirSync(path.join(SCHEMAS_DIR, name)).filter((f) => f.endsWith('.schema.json')).map((f) => f.replace('.schema.json', '')).sort() }));
}

/**
 * Validate a parsed document against the schema version it declares.
 * @param {object} doc
 * @param {string} [expectName] schema name the caller expects (e.g. 'workflow')
 * @returns {{ok:boolean, name:string|null, version:string|null, errors:{pointer:string, message:string}[]}}
 */
export function validateDoc(doc, expectName) {
  const { name, version } = declaredSchema(doc);
  if (!name || !version) return { ok: false, name, version, errors: [{ pointer: '', message: 'Document does not declare "schema" and "schema_version".' }] };
  if (expectName && name !== expectName) return { ok: false, name, version, errors: [{ pointer: '/schema', message: `Expected schema urn:emailkit:${expectName}, found urn:emailkit:${name}.` }] };
  const validate = getAjv().getSchema(`urn:emailkit:${name}:${version}`);
  if (!validate) return { ok: false, name, version, errors: [{ pointer: '/schema_version', message: `No schema ${name} version ${version} in kit/schemas. Run "node kit/cli.mjs migrate" if this file is from an older toolkit.` }] };
  if (validate(doc)) return { ok: true, name, version, errors: [] };
  return { ok: false, name, version, errors: compactErrors(validate.errors) };
}

/** Collapse Ajv's oneOf/anyOf noise: keep the deepest, most specific messages, de-duplicated. */
function compactErrors(errors) {
  const seen = new Set();
  const out = [];
  const sorted = [...errors].sort((a, b) => b.instancePath.length - a.instancePath.length);
  const maxDepth = sorted[0]?.instancePath.split('/').length ?? 0;
  for (const e of sorted) {
    if (['oneOf', 'anyOf', 'if'].includes(e.keyword) && sorted.length > 1) continue;
    if (out.length >= 12) break;
    const extra = e.params?.additionalProperty ? ` ("${e.params.additionalProperty}")` : e.params?.allowedValues ? ` (${e.params.allowedValues.join(', ')})` : '';
    const key = `${e.instancePath}|${e.message}${extra}`;
    if (seen.has(key)) continue;
    // Prefer errors near the deepest failing location; shallow union-branch noise is dropped when deep ones exist.
    if (out.length >= 4 && e.instancePath.split('/').length < maxDepth - 1) continue;
    seen.add(key);
    out.push({ pointer: e.instancePath || '/', message: `${e.message}${extra}` });
  }
  return out;
}

export function validateFile(file, expectName) {
  let doc;
  try { doc = readJson(file); } catch (err) { return { ok: false, name: null, version: null, errors: [{ pointer: '', message: `Not valid JSON: ${err.message}` }] }; }
  return validateDoc(doc, expectName);
}

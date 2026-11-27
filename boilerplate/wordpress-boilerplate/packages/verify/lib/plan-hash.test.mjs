// Cross-language check (no browser): the runners' plan hash must equal quality.plan_hash()
// (design_record.section_hash), so signed observations bind the plan the gate validates.
//   node --test packages/verify/lib/plan-hash.test.mjs
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { canonical, loadPlan, packageDir, parsePythonJson, pythonFloat } from './common.mjs';

const harness = path.resolve(packageDir, '..', '..', '.agents', 'harness');
const python = process.env.PYTHON || 'python3';

function pythonSectionHash(root) {
  const script = `
import importlib.util, sys
spec = importlib.util.spec_from_file_location('dr', sys.argv[1]); dr = importlib.util.module_from_spec(spec); spec.loader.exec_module(dr)
print(dr.section_hash(sys.argv[2], 'quality_plan'))`;
  return execFileSync(python, ['-c', script, path.join(harness, 'design_record.py'), root], { encoding: 'utf8' }).trim();
}

function repo(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'agency-plan-hash-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  return root;
}

// Floats that JavaScript and Python spell differently, unicode, astral keys and nesting.
const TRICKY = `{"schema_version": 1, "client_id": "pilot", "design": {}, "readiness": {},
  "quality_plan": {"preflight": {"line_height": 1.0, "weight": 400, "tiny": 1e-05, "small": 0.0001, "big": 1e16,
    "bigger": 1.5e+21, "neg": -0.0, "exp_int": 1E2, "frac": 0.30000000000000004, "huge_int": 12345678901234567890,
    "text": "Caf\\u00e9 \\u2014 \\"quoted\\" \\u0001 tab\\t \\ud83d\\ude00", "\\ud83d\\ude00key": true, "\\uffffkey": null},
    "viewports": [{"width": 390, "height": 844}, {"width": 1440, "height": 900}], "pages": []}}`;

test('design-record quality_plan hash matches design_record.section_hash', () => {
  const root = repo({ 'context/design/design-record.json': TRICKY });
  try {
    const { plan, planSha, source } = loadPlan(root);
    assert.equal(source, 'context/design/design-record.json');
    assert.equal(plan.client_id, 'pilot');
    assert.deepEqual(plan.viewports.map((v) => v.width), [390, 1440]);
    assert.equal(planSha, pythonSectionHash(root));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('legacy quality-plan.json is only a fallback and hashes by file bytes', () => {
  const root = repo({ 'context/design/quality-plan.json': '{"schema_version": 1, "client_id": "pilot", "pages": [], "line_height": 1.0}\n' });
  try {
    const { planSha, source } = loadPlan(root);
    assert.equal(source, 'context/design/quality-plan.json');
    assert.equal(planSha, pythonSectionHash(root));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the design record wins over a stray legacy file', () => {
  const root = repo({ 'context/design/design-record.json': TRICKY, 'context/design/quality-plan.json': '{"pages": ["stale"]}' });
  try { assert.equal(loadPlan(root).planSha, pythonSectionHash(root)); } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Python float repr rules', () => {
  const cases = [[1, '1.0'], [100, '100.0'], [1.5, '1.5'], [1e-5, '1e-05'], [0.0001, '0.0001'], [1e16, '1e+16'], [123456789012345.6, '123456789012345.6'], [-0, '-0.0'], [2.5e-7, '2.5e-07']];
  for (const [value, expected] of cases) assert.equal(pythonFloat(value), expected);
  assert.equal(canonical(parsePythonJson('{"b": 1.0, "a": [2, 3.25]}')), '{"a":[2,3.25],"b":1.0}');
  assert.throws(() => pythonFloat(Infinity));
});

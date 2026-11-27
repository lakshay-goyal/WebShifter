// Exemplar lookup and budget (no browser, no API):
//   node --test packages/verify/lib/exemplars.test.mjs
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { EXEMPLAR_FILES, EXEMPLARS_DIR, findExemplars, imageSize, selectExemplars, sha256 } from './common.mjs';

/** Minimal PNG header (signature + IHDR width/height); enough for imageSize(). */
function png(width, height, pad = 0) {
  const data = Buffer.alloc(33 + pad);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(data, 0);
  data.writeUInt32BE(13, 8); data.write('IHDR', 12, 'latin1'); data.writeUInt32BE(width, 16); data.writeUInt32BE(height, 20);
  return data;
}
/** Minimal JPEG: SOI, an APP0 segment, then SOF0 with height/width. */
function jpeg(width, height) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
  const sof = Buffer.alloc(19); sof.writeUInt16BE(0xffc0, 0); sof.writeUInt16BE(17, 2); sof[4] = 8; sof.writeUInt16BE(height, 5); sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

function sandbox(t) {
  const base = mkdtempSync(path.join(os.tmpdir(), 'agency-exemplars-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'shopify-boilerplate'); mkdirSync(path.join(root, '.agents/harness'), { recursive: true });
  return { base, root };
}

test('imageSize reads PNG and JPEG headers', () => {
  assert.deepEqual(imageSize(png(720, 1280)), { width: 720, height: 1280 });
  assert.deepEqual(imageSize(jpeg(1000, 2500)), { width: 1000, height: 2500 });
  assert.equal(imageSize(Buffer.from('not an image')), null);
});

test('client .agents/harness/exemplars/ wins over the monorepo fallback', (t) => {
  const { base, root } = sandbox(t);
  writeFileSync(path.join(base, EXEMPLAR_FILES[0]), jpeg(10, 10)); // monorepo boilerplate/ folder
  assert.equal(findExemplars({ root }).source, 'monorepo');
  assert.equal(findExemplars({ root }).dir, base);
  const client = path.join(root, EXEMPLARS_DIR); mkdirSync(client, { recursive: true });
  const data = png(720, 1280); writeFileSync(path.join(client, 'videoframe_7767.png'), data);
  const found = findExemplars({ root });
  assert.equal(found.source, 'client');
  assert.deepEqual(found.files.map((f) => [f.id, f.sha256, f.media_type, f.width]), [['videoframe_7767', sha256(data), 'image/png', 720]]);
});

test('manifest names the files and brands; --exemplars overrides; none found is empty', (t) => {
  const { base, root } = sandbox(t);
  assert.deepEqual(findExemplars({ root }), { dir: null, source: null, files: [] });
  writeFileSync(path.join(root, '.agents/harness/exemplars.json'), JSON.stringify({ schema_version: 1, exemplars: [{ id: 'a', file: 'a.jpg', brand: 'Brand A' }] }));
  const other = path.join(base, 'elsewhere'); mkdirSync(other); writeFileSync(path.join(other, 'a.jpg'), jpeg(5, 5));
  const found = findExemplars({ root, dir: other });
  assert.equal(found.source, 'override');
  assert.deepEqual(found.files.map((f) => [f.id, f.brand]), [['a', 'Brand A']]);
  assert.throws(() => findExemplars({ root, dir: path.join(base, 'missing') }), /holds none/);
  writeFileSync(path.join(root, '.agents/harness/exemplars.json'), JSON.stringify({ exemplars: [{ file: '../escape.jpg' }] }));
  assert.throws(() => findExemplars({ root }), /invalid file name/);
});

test('selectExemplars keeps its own budget and records skips', async (t) => {
  const { root } = sandbox(t);
  const client = path.join(root, EXEMPLARS_DIR); mkdirSync(client, { recursive: true });
  writeFileSync(path.join(client, EXEMPLAR_FILES[0]), jpeg(1000, 2500)); // too tall for the 2000px limit
  writeFileSync(path.join(client, EXEMPLAR_FILES[1]), jpeg(736, 1472));
  writeFileSync(path.join(client, EXEMPLAR_FILES[11]), png(720, 1280, 400));
  const found = findExemplars({ root });
  const noBrowser = async () => { throw new Error('playwright is not installed'); };
  const result = await selectExemplars(found, { images: 12, bytes: 300, maxSide: 2000 }, { browserFactory: noBrowser });
  assert.deepEqual(result.chosen.map((c) => c.label), [`EXEMPLAR | ${path.parse(EXEMPLAR_FILES[1]).name}`]);
  assert.equal(result.chosen[0].record.sha256, found.files.find((f) => f.file === EXEMPLAR_FILES[1]).sha256);
  assert.deepEqual(result.skipped.map((s) => s.reason.split(' (')[0]), ['larger than 2000px and cannot be downscaled', 'exemplar byte budget reached']);
  assert.ok(result.bytes <= 300);
  const capped = await selectExemplars(found, { images: 1, bytes: 1e6, maxSide: 4000 }, { browserFactory: noBrowser });
  assert.equal(capped.chosen.length, 1);
  assert.equal(capped.skipped.filter((s) => s.reason === 'exemplar image limit reached').length, 2);
});

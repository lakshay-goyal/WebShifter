#!/usr/bin/env node
// Toolchain self-test that needs no storefront or credentials (runs on every PR):
// real Chromium screenshots at 390/768/1440 -> stdlib PNG decode + blank/size checks in quality.py,
// browser_observer.js + axe in the page, menu/focus state recipes, perceptual hashes, and a
// JS-signed record verified by quality.py (proves the JS/Python canonical-JSON HMAC match), and the
// visual judge's exemplar downscale (an image over 2000px re-encoded through Chromium).
// The plan-hash parity with quality.plan_hash() needs no browser: node --test packages/verify/lib/plan-hash.test.mjs
// Optional --lighthouse runs Lighthouse CI with lighthouserc.json against the fixture page.
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_VIEWPORTS, axeBuilder, imageSize, launchBrowser, loadTool, main, packageDir, parseArgs, repoRoot, runnerKey, selectExemplars, sha256, sign, toolsDir } from './lib/common.mjs';
import { SECTION_SEQUENCE, applyState, observerSource, settle } from './lib/browser.mjs';
import { decodePng, encodePng, hashSimilarity, perceptualHashes } from './lib/png.mjs';

main(async () => {
  const args = parseArgs(); const root = repoRoot(); const failures = [];
  // Ephemeral key for this process only. The env key is honoured only with CI=true (as in CI itself).
  if (!process.env.AGENCY_RUNNER_KEY) { process.env.AGENCY_RUNNER_KEY = randomBytes(32).toString('hex'); process.env.CI = 'true'; }
  const html = readFileSync(path.join(packageDir, 'fixtures/self-test.html'));
  const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'agency-verify-'));
  const browser = await launchBrowser(); const AxeBuilder = await axeBuilder(); const shots = []; const hashes = [];
  try {
    for (const viewport of DEFAULT_VIEWPORTS) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const page = await context.newPage(); await page.goto(base, { waitUntil: 'networkidle' }); await settle(page);
      const file = path.join(tmp, `self-test-${viewport.width}.png`); await page.screenshot({ path: file, fullPage: true });
      shots.push({ file, width: viewport.width });
      const dom = await page.evaluate(observerSource(root));
      if (dom.viewport.width !== viewport.width || dom.document_width > viewport.width + 1) failures.push(`observer geometry wrong at ${viewport.width}: ${JSON.stringify(dom.viewport)}`);
      const sections = await page.evaluate(SECTION_SEQUENCE);
      if (!sections.includes('section:hero')) failures.push('section sequence missed the hero: ' + JSON.stringify(sections));
      if (AxeBuilder) { const result = await new AxeBuilder({ page }).analyze(); if (result.violations.some((v) => v.impact === 'critical')) failures.push('axe critical violations on fixture: ' + result.violations.map((v) => v.id)); }
      else if (!args['allow-missing-axe']) failures.push('@axe-core/playwright not installed');
      const focus = await applyState(page, base, 'focus');
      if (!focus.ok) failures.push('focus recipe: ' + focus.observed);
      const menu = await applyState(page, base, 'menu_open');
      if (!menu.ok) failures.push('menu recipe: ' + menu.observed);
      hashes.push(perceptualHashes(decodePng(readFileSync(file)), viewport.height));
      await context.close();
    }
  } finally { await browser.close(); }
  if (hashSimilarity(hashes[0].ahash, hashes[0].ahash) !== 1) failures.push('hash self-similarity is not 1');

  // Exemplar downscale (visual-judge.mjs): an image over 2000px is re-encoded to fit the API limit.
  const tall = { width: 400, height: 2600, rgba: new Uint8Array(400 * 2600 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7) % 251)) };
  const tallFile = path.join(tmp, 'tall.png'); const tallData = encodePng(tall); writeFileSync(tallFile, tallData);
  const picked = await selectExemplars({ files: [{ id: 'tall', file: 'tall.png', brand: null, path: tallFile, sha256: sha256(tallData), bytes: tallData.length, media_type: 'image/png', ...imageSize(tallData) }] });
  const sent = picked.chosen[0];
  const sentSize = sent && imageSize(sent.data);
  if (!sent || !sent.record.downscaled || !sentSize || Math.max(sentSize.width, sentSize.height) > 2000) failures.push('exemplar downscale failed: ' + JSON.stringify(picked.skipped));

  // Python gate: decode the real Chromium PNGs and verify a JS-signed record.
  const key = runnerKey(root);
  const record = sign({ schema_version: 1, recorded_at: new Date().toISOString(), note: 'self-test ✓ ünïcode', entries: shots.map((s) => ({ width: s.width, ratio: 0.125, path: s.file })) }, key, 'capture');
  const recordFile = path.join(tmp, 'signed.json'); writeFileSync(recordFile, JSON.stringify(record, null, 2));
  const script = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('q', sys.argv[1]); q = importlib.util.module_from_spec(spec); spec.loader.exec_module(q)
record = q.read(sys.argv[2]); q.verify_signature(sys.argv[3], record, {'capture'}, 'self-test record')
out = []
for e in record['entries']:
    info = q.image_info(open(e['path'], 'rb').read())
    q.need(info['width'] == e['width'] and info['height'] >= q.MIN_CAPTURE[1], 'size check failed')
    q.need(info['dominant_share'] < 0.98 and info['colors'] >= 8, 'blank check failed on a real page')
    out.append(info)
print(json.dumps(out))`;
  try {
    const out = execFileSync(process.env.PYTHON || 'python3', ['-c', script, path.join(root, '.agents/harness/quality.py'), recordFile, root], { encoding: 'utf8' });
    console.log(JSON.stringify({ python_decode: JSON.parse(out) }));
  } catch (error) { failures.push('python gate rejected real captures or the JS signature: ' + (error.stderr || error.message)); }

  if (args.lighthouse) {
    const playwright = await loadTool('playwright');
    const chromePath = process.env.CHROME_PATH || (playwright.chromium ?? playwright.default.chromium).executablePath();
    try {
      execFileSync(path.join(toolsDir(), 'node_modules/.bin/lhci'), ['autorun', `--config=${path.join(packageDir, 'lighthouserc.json')}`, `--collect.url=${base}`, `--upload.outputDir=${path.join(tmp, 'lighthouse')}`],
        { stdio: 'inherit', env: { ...process.env, CHROME_PATH: chromePath } });
    } catch { failures.push('Lighthouse budgets failed on the fixture page'); }
  }
  server.close();
  console.log(JSON.stringify({ outcome: failures.length ? 'failed' : 'passed', captures: shots.map((s) => s.file), failures }, null, 2));
  if (failures.length) process.exitCode = 1;
});

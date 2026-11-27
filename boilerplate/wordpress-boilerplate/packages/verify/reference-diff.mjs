#!/usr/bin/env node
// Capture the client's reference URLs at the same widths as the build and assemble side-by-side
// contact sheets per page type (HTML + cropped PNG panels) for review and for the visual judge.
//
//   node packages/verify/reference-diff.mjs [--max-slices 3]
//
// Inputs: signed context/evidence/quality/observations.json (+ key-states.json), the quality plan,
// context/assets/moodboard/references/urls.json and moodboard images. Output:
// context/evidence/quality/contact-sheets/<page-kind>.html and contact-sheets.json.
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  CONTACT_SHEETS, DEFAULT_VIEWPORTS, KEY_STATES, OBSERVATIONS, PLAN, launchBrowser, main, now, parseArgs, readJson, ref, rel,
  repoRoot, runnerKey, sha256, slug, verify, writeJson,
} from './lib/common.mjs';
import { settle } from './lib/browser.mjs';
import { crop, decodePng, encodePng } from './lib/png.mjs';

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

main(async () => {
  const args = parseArgs(); const root = repoRoot(); const key = runnerKey(root);
  const maxSlices = Number(args['max-slices'] || 3);
  const observations = readJson(path.join(root, OBSERVATIONS));
  if (!verify(observations, key, ['capture'])) throw new Error('observations.json is not signed by the capture runner; run capture.mjs first');
  const keyStates = existsSync(path.join(root, KEY_STATES)) ? readJson(path.join(root, KEY_STATES)) : { entries: [] };
  if (keyStates.entries.length && !verify(keyStates, key, ['capture'])) throw new Error('key-states.json signature mismatch');
  const plan = readJson(path.join(root, PLAN));
  const kinds = new Map((plan.pages || []).map((p) => [p.path, p.kind]));
  const viewports = plan.viewports?.length ? plan.viewports : DEFAULT_VIEWPORTS;
  const sheetDir = path.join(root, 'context/evidence/quality/contact-sheets'); const panelDir = path.join(sheetDir, 'panels');
  mkdirSync(panelDir, { recursive: true });

  // Viewport-height slices: a vision model downsamples huge full-page images into illegibility.
  function slices(file, viewport, label) {
    const image = decodePng(readFileSync(file)); const out = [];
    for (let i = 0; i < maxSlices && i * viewport.height < image.height; i += 1) {
      const name = `${label}-${viewport.width}-${i}.png`;
      writeFileSync(path.join(panelDir, name), encodePng(crop(image, i * viewport.height, viewport.height)));
      out.push(ref(root, rel(root, path.join(panelDir, name))));
    }
    return out;
  }

  // 1. Build panels per page kind (default state) plus key commerce states.
  const groups = new Map();
  const add = (kind, column, viewport, panels, caption) => {
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push({ column, width: viewport.width, panels, caption });
  };
  for (const e of observations.entries.filter((x) => x.state === 'default')) {
    const viewport = viewports.find((v) => v.width === e.width) || { width: e.width, height: 900 };
    add(kinds.get(e.page) || 'custom', 'build', viewport, slices(path.join(root, e.screenshot.path), viewport, 'build-' + slug(e.page)), e.page);
  }
  for (const e of keyStates.entries) {
    const viewport = DEFAULT_VIEWPORTS.find((v) => v.width === e.width) || viewports.find((v) => v.width === e.width) || { width: e.width, height: 900 };
    add('key-states', 'build', viewport, slices(path.join(root, e.screenshot.path), viewport, 'state-' + e.state), e.state);
  }

  // 2. Reference URLs at the same widths, and supplied moodboard images.
  const urlsFile = path.join(root, 'context/assets/moodboard/references/urls.json');
  const references = existsSync(urlsFile) ? readJson(urlsFile).references || [] : [];
  if (references.length) {
    const browser = await launchBrowser();
    for (const reference of references) {
      for (const viewport of viewports) {
        const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        const page = await context.newPage();
        try {
          await page.goto(reference.url, { waitUntil: 'networkidle', timeout: 60000 }); await settle(page);
          const file = path.join(root, 'context/evidence/quality/references', `${slug(reference.id)}-${viewport.width}.png`);
          mkdirSync(path.dirname(file), { recursive: true });
          await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
          const kind = reference.page_kind || 'home';
          add(kind, 'reference', viewport, slices(file, viewport, 'ref-' + slug(reference.id)), `${reference.id} (${reference.priority || 'reference'}) ${reference.url}`);
        } catch (error) {
          add(reference.page_kind || 'home', 'reference', viewport, [], `${reference.id}: capture failed (${error.message.split('\n')[0]})`);
        }
        await context.close();
      }
    }
    await browser.close();
  }
  const moodboard = path.join(root, 'context/assets/moodboard');
  const images = existsSync(moodboard) ? readdirSync(moodboard, { recursive: true }).map(String).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort().map((f) => ref(root, rel(root, path.join(moodboard, f)))) : [];

  // 3. One HTML contact sheet per page kind: build column beside reference column, per width.
  const sheets = [];
  for (const [kind, rows] of groups) {
    const widths = [...new Set(rows.map((r) => r.width))].sort((a, b) => a - b);
    const cell = (items) => items.map((r) => `<figure><figcaption>${escapeHtml(r.caption)}</figcaption>${r.panels.map((p) => `<img src="${escapeHtml(path.relative(sheetDir, path.join(root, p.path)).split(path.sep).join('/'))}" alt="">`).join('')}</figure>`).join('') || '<p class="none">none captured</p>';
    const body = widths.map((w) => `<section><h2>${w}px</h2><div class="pair"><div><h3>Build</h3>${cell(rows.filter((r) => r.width === w && r.column === 'build'))}</div><div><h3>References</h3>${cell(rows.filter((r) => r.width === w && r.column === 'reference'))}</div></div></section>`).join('');
    const mood = images.length ? `<section><h2>Moodboard</h2><div class="mood">${images.map((i) => `<img src="${escapeHtml(path.relative(sheetDir, path.join(root, i.path)).split(path.sep).join('/'))}" alt="">`).join('')}</div></section>` : '';
    const html = `<!doctype html><meta charset="utf-8"><title>${escapeHtml(kind)} contact sheet</title><style>body{font:14px system-ui;margin:24px;background:#111;color:#eee}.pair{display:grid;grid-template-columns:1fr 1fr;gap:24px}img{display:block;max-width:100%;border:1px solid #333;margin-bottom:4px}figure{margin:0 0 16px}.mood{display:flex;flex-wrap:wrap;gap:8px}.mood img{max-height:220px;width:auto}.none{opacity:.6}</style><h1>${escapeHtml(kind)}: build vs references</h1>${body}${mood}`;
    const file = path.join(sheetDir, `${slug(kind)}.html`); writeFileSync(file, html);
    sheets.push({ kind, sheet: ref(root, rel(root, file)), build: rows.filter((r) => r.column === 'build').map(({ width, caption, panels }) => ({ width, caption, panels })), references: rows.filter((r) => r.column === 'reference').map(({ width, caption, panels }) => ({ width, caption, panels })) });
  }
  writeJson(path.join(root, CONTACT_SHEETS), { recorded_at: now(), observations_sha256: sha256(readFileSync(path.join(root, OBSERVATIONS))), moodboard: images, sheets });
  console.log(JSON.stringify({ outcome: 'built', sheets: sheets.map((s) => s.sheet.path), references: references.length, moodboard: images.length }, null, 2));
});

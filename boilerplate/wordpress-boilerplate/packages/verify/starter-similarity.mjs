#!/usr/bin/env node
// Fail builds that still look like the unmodified boilerplate.
//
// Baseline (run once per boilerplate release, from a CLEAN checkout with the starter running):
//   node packages/verify/starter-similarity.mjs --capture-baseline [--base-url URL]
//   -> packages/verify/baselines/<platform>/baseline.json (perceptual hashes + DOM section sequences)
//   and pins its sha256 as starter_baseline_sha256 in .agents/harness/version.json. Maintainers only:
//   it refuses to run outside the boilerplate (client_id "*-template"). The review gate fails while
//   the pin is null, and refuses a baseline whose hash differs from the pin.
//
// Compare (in a client build, after capture.mjs):
//   node packages/verify/starter-similarity.mjs [--visual-max 0.88] [--structure-max 0.9]
//   -> runner-signed context/evidence/quality/starter-similarity.json; exit 2 when too similar.
//
// Visual similarity: mean of 256-bit average-hash and difference-hash agreement on the
// above-the-fold region. Structure similarity: Dice/LCS ratio of the top-level DOM section
// sequence. Either at or above its threshold fails. quality.py caps thresholds at 0.90 / 0.92.
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_VIEWPORTS, OBSERVATIONS, loadPlan, SIMILARITY, defaultBaseUrl, harnessFingerprints, launchBrowser, main, now, packageDir,
  parseArgs, projectInfo, readJson, ref, rel, repoRoot, round3, runnerKey, sha256, sign, verify, writeJson,
} from './lib/common.mjs';
import { SECTION_SEQUENCE, settle } from './lib/browser.mjs';

const VERSION = '.agents/harness/version.json';
import { decodePng, hashSimilarity, perceptualHashes, sequenceSimilarity } from './lib/png.mjs';

// Starter routes per page kind. Override with --routes file.json ({"home":"/", ...}).
const STARTER_ROUTES = {
  shopify: { home: '/', listing: '/collections/all', product: null, cart: '/cart', article: '/blogs/news', form: '/pages/contact', custom: '/pages/about' },
  wordpress: { home: '/', listing: '/shop/', product: null, cart: '/cart/', article: '/blog/', form: '/contact/', custom: '/about/' },
};

async function captureBaseline(args, root, platform) {
  const base = String(args['base-url'] || defaultBaseUrl(platform)).replace(/\/$/, '') + '/';
  const routes = { ...STARTER_ROUTES[platform], ...(args.routes ? readJson(path.resolve(String(args.routes))) : {}) };
  const browser = await launchBrowser(); const pages = []; const skipped = [];
  for (const [kind, route] of Object.entries(routes)) {
    if (!route) { skipped.push(kind + ': no route (pass --routes to add one)'); continue; }
    for (const viewport of DEFAULT_VIEWPORTS) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const response = await page.goto(new URL(route, base).href, { waitUntil: 'networkidle', timeout: 60000 });
      if (!response || response.status() >= 400) { skipped.push(`${kind} ${route}: HTTP ${response?.status()}`); await context.close(); continue; }
      await settle(page);
      const image = decodePng(await page.screenshot({ fullPage: true, animations: 'disabled' }));
      pages.push({ kind, route, width: viewport.width, ...perceptualHashes(image, viewport.height), sections: await page.evaluate(SECTION_SEQUENCE) });
      await context.close();
    }
  }
  await browser.close();
  const file = path.join(packageDir, 'baselines', platform, 'baseline.json');
  writeJson(file, { schema_version: 1, platform, captured_at: now(), base_url: base, note: 'Captured from the unmodified boilerplate. Recapture when the starter UI changes.', pages, skipped });
  const pin = sha256(readFileSync(file)); const version = readJson(path.join(root, VERSION));
  writeJson(path.join(root, VERSION), { ...version, starter_baseline_sha256: pin });
  console.log(JSON.stringify({ outcome: 'baseline_captured', path: rel(root, file), pages: pages.length, skipped, starter_baseline_sha256: pin, note: `pinned in ${VERSION}; commit both files` }, null, 2));
}

async function compare(args, root, platform) {
  const key = runnerKey(root);
  const baselineRel = String(args.baseline || `packages/verify/baselines/${platform}/baseline.json`);
  const baselineFile = path.join(root, baselineRel);
  if (!path.resolve(baselineFile).startsWith(path.join(root, 'packages/verify/baselines') + path.sep)) throw new Error('the starter baseline must live inside packages/verify/baselines/');
  const pinned = readJson(path.join(root, VERSION)).starter_baseline_sha256;
  if (!pinned) throw new Error(`starter baseline is not pinned (${VERSION} starter_baseline_sha256 is null); a maintainer must capture the starter baseline with --capture-baseline in the boilerplate`);
  if (!existsSync(baselineFile)) throw new Error(`${baselineRel} missing; capture it from a clean boilerplate checkout with --capture-baseline`);
  if (sha256(readFileSync(baselineFile)) !== pinned) throw new Error(`${baselineRel} does not match starter_baseline_sha256 pinned in ${VERSION}`);
  const baseline = readJson(baselineFile);
  if (!baseline.pages?.length) throw new Error(`${baselineRel} has no pages; recapture it with --capture-baseline`);
  const observations = readJson(path.join(root, OBSERVATIONS));
  if (!verify(observations, key, ['capture'])) throw new Error('observations.json is not signed by the capture runner');
  const { plan } = loadPlan(root);
  const thresholds = { visual_max: Number(args['visual-max'] || 0.88), structure_max: Number(args['structure-max'] || 0.9) };
  const comparisons = [];
  for (const p of plan.pages) {
    for (const viewport of plan.viewports) {
      const entry = observations.entries.find((e) => e.page === p.path && e.width === viewport.width && e.state === 'default')
        || observations.entries.find((e) => e.page === p.path && e.width === viewport.width);
      if (!entry) throw new Error(`no capture for ${p.path} @${viewport.width}`);
      const hashes = perceptualHashes(decodePng(readFileSync(path.join(root, entry.screenshot.path))), viewport.height);
      const sections = readJson(path.join(root, entry.dom.path)).section_sequence || [];
      const nearest = (rows) => rows.sort((a, b) => Math.abs(a.width - viewport.width) - Math.abs(b.width - viewport.width))[0];
      const candidates = baseline.pages.filter((b) => b.kind === p.kind);
      const match = nearest(candidates.length ? candidates : baseline.pages.filter((b) => b.kind === 'home'));
      if (!match) throw new Error('baseline has no page of kind ' + p.kind + ' or home');
      const visual = (hashSimilarity(hashes.ahash, match.ahash) + hashSimilarity(hashes.dhash, match.dhash)) / 2;
      comparisons.push({ page: p.path, width: viewport.width, baseline_page: match.route, baseline_width: match.width, visual_similarity: round3(visual), structure_similarity: round3(sequenceSimilarity(sections, match.sections || [])) });
    }
  }
  const tooSimilar = comparisons.filter((c) => c.visual_similarity >= thresholds.visual_max || c.structure_similarity >= thresholds.structure_max);
  const { clientId } = projectInfo(root); const fingerprints = harnessFingerprints(root);
  const record = {
    schema_version: 1, client_id: clientId, recorded_at: now(), runner: 'packages/verify/starter-similarity.mjs',
    observations_sha256: sha256(readFileSync(path.join(root, OBSERVATIONS))), source_fingerprint: fingerprints.source_fingerprint, input_fingerprint: fingerprints.input_fingerprint,
    baseline: ref(root, baselineRel), thresholds, comparisons, outcome: tooSimilar.length ? 'failed' : 'passed',
  };
  writeJson(path.join(root, SIMILARITY), sign(record, key, 'starter-similarity'));
  console.log(JSON.stringify({ outcome: record.outcome, too_similar: tooSimilar, comparisons: comparisons.length }, null, 2));
  if (tooSimilar.length) process.exitCode = 2;
}

main(async () => {
  const args = parseArgs(); const root = repoRoot(); const { platform } = projectInfo(root);
  if (!STARTER_ROUTES[platform]) throw new Error('unknown platform ' + platform);
  if (args['capture-baseline']) {
    if (!String(projectInfo(root).clientId || '').endsWith('-template')) throw new Error('--capture-baseline is for boilerplate maintainers only (client_id must end in -template)');
    await captureBaseline(args, root, platform);
  }
  else await compare(args, root, platform);
});

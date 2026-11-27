#!/usr/bin/env node
// Drive the REAL storefront with Playwright for every planned page x viewport x state, run
// .agents/harness/browser_observer.js in the page, write screenshots, DOM, interaction and axe JSON,
// and sign the observation record with the runner key (quality.py rejects unsigned observations).
//
//   node packages/verify/capture.mjs [--base-url URL] [--recipes context/design/capture-recipes.json]
//
// SYNC: packages/verify is identical in shopify-boilerplate and wordpress-boilerplate.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_VIEWPORTS, KEY_STATES, OBSERVATIONS, PLAN, axeBuilder, defaultBaseUrl, harnessFingerprints, launchBrowser, main,
  now, parseArgs, projectInfo, readJson, ref, rel, repoRoot, runId, runnerKey, sha256, sign, slug, writeJson,
} from './lib/common.mjs';
import { SECTION_SEQUENCE, applyState, observerSource, settle } from './lib/browser.mjs';

const KEY_STATE_NAMES = ['cart_empty', 'cart_filled', 'menu_open'];

main(async () => {
  const args = parseArgs(); const root = repoRoot();
  const { clientId, platform } = projectInfo(root);
  const planFile = path.join(root, PLAN);
  if (!existsSync(planFile)) throw new Error('context/design/quality-plan.json is required (see .agents/harness/QUALITY.md)');
  const plan = readJson(planFile); const planSha = sha256(readFileSync(planFile));
  const base = String(args['base-url'] || defaultBaseUrl(platform)).replace(/\/$/, '') + '/';
  const recipesFile = path.join(root, args.recipes || 'context/design/capture-recipes.json');
  const recipes = existsSync(recipesFile) ? readJson(recipesFile) : {};
  const key = runnerKey(root); // fail before spending browser time
  const fingerprints = harnessFingerprints(root);
  const outDir = path.join(root, 'context/evidence/quality/captures', runId()); mkdirSync(outDir, { recursive: true });
  const observer = observerSource(root); const AxeBuilder = await axeBuilder();
  const browser = await launchBrowser(); const browserVersion = browser.version();
  const failures = [];

  async function shoot(pageCfg, viewport, state, recipe) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: plan.preflight?.locale });
    const page = await context.newPage();
    const target = new URL(recipe.url || pageCfg.url, base).href;
    const response = await page.goto(target, { waitUntil: 'networkidle', timeout: 60000 });
    await settle(page);
    const interaction = await applyState(page, base, state, recipe);
    if (response && response.status() >= 400) { interaction.ok = false; interaction.observed = `HTTP ${response.status()} for ${target}; ` + interaction.observed; }
    const name = `${slug(pageCfg.path)}-${viewport.width}-${state}`;
    const png = path.join(outDir, name + '.png');
    await page.screenshot({ path: png, fullPage: true, animations: 'disabled' });
    const dom = await page.evaluate(observer);
    dom.section_sequence = await page.evaluate(SECTION_SEQUENCE);
    dom.source_fingerprint = fingerprints.source_fingerprint;
    dom.captured_by = 'packages/verify/capture.mjs';
    writeJson(path.join(outDir, name + '.json'), dom);
    writeJson(path.join(outDir, name + '-interaction.json'), {
      recorded_at: now(), state, action: interaction.action, observed: interaction.observed,
      outcome: interaction.ok ? 'passed' : 'failed', runner: 'packages/verify/capture.mjs',
    });
    let axe = null;
    if (AxeBuilder && (state === 'default' || state === 'menu_open')) {
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      writeJson(path.join(outDir, name + '-axe.json'), { url: result.url, violations: result.violations, passes: result.passes.length, incomplete: result.incomplete.length });
      axe = ref(root, rel(root, path.join(outDir, name + '-axe.json')));
      const serious = result.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      if (serious.length) failures.push(`${name}: ${serious.length} serious/critical axe violations (${serious.map((v) => v.id).join(', ')})`);
    }
    if (!interaction.ok) failures.push(`${name}: ${interaction.observed}`);
    await context.close();
    const entry = (suffix) => ref(root, rel(root, path.join(outDir, name + suffix)));
    return { page: pageCfg.path, width: viewport.width, state, url: dom.url, dom: entry('.json'), screenshot: entry('.png'), interaction: entry('-interaction.json'), ...(axe ? { axe } : {}) };
  }

  const pageRecipes = recipes.pages || {};
  const urlFor = (p) => pageRecipes[p.path]?.url || (p.path.includes(':') || p.path.includes('*') ? null : p.path);
  const entries = [];
  for (const p of plan.pages || []) {
    const url = urlFor(p);
    if (!url) throw new Error(`page ${p.path} is a route template; give it a concrete url in ${rel(root, recipesFile)} (pages["${p.path}"].url)`);
    for (const viewport of plan.viewports) {
      for (const state of p.states) entries.push(await shoot({ path: p.path, url }, viewport, state, pageRecipes[p.path]?.states?.[state] || {}));
    }
  }

  // Key commerce states (empty cart, filled cart, menu open) at 390/768/1440 for the judge and contact sheets.
  const keyEntries = [];
  const cartUrl = recipes.cart_url || (platform === 'wordpress' ? '/cart/' : '/cart');
  const productUrl = recipes.product_url || (plan.pages || []).filter((p) => p.kind === 'product').map(urlFor).find(Boolean);
  const viewports = [...new Map([...DEFAULT_VIEWPORTS, ...plan.viewports].map((v) => [v.width, v])).values()].sort((a, b) => a.width - b.width);
  for (const state of args['skip-key-states'] ? [] : KEY_STATE_NAMES) {
    const recipe = recipes.key_states?.[state] || {};
    const url = recipe.url || (state === 'cart_empty' ? cartUrl : state === 'cart_filled' ? productUrl : '/');
    if (!url) { failures.push(`${state}: no product page url; set product_url in ${rel(root, recipesFile)}`); continue; }
    for (const viewport of viewports) {
      if (state === 'menu_open' && viewport.width >= 1024 && !recipe.steps) continue; // desktop navigation is usually always visible
      keyEntries.push(await shoot({ path: '/key-state/' + state, url }, viewport, state, { cart_url: cartUrl, ...recipe }));
    }
  }
  await browser.close();

  const runner = { name: 'packages/verify/capture.mjs', browser: 'chromium ' + browserVersion, base_url: base };
  const record = { schema_version: 1, client_id: clientId, recorded_at: now(), runner, plan_sha256: planSha, source_fingerprint: fingerprints.source_fingerprint, input_fingerprint: fingerprints.input_fingerprint, entries };
  writeJson(path.join(root, OBSERVATIONS), sign(record, key, 'capture'));
  writeJson(path.join(root, KEY_STATES), sign({ ...record, entries: keyEntries, observations_sha256: sha256(readFileSync(path.join(root, OBSERVATIONS))) }, key, 'capture'));
  writeFileSync(path.join(outDir, 'failures.txt'), failures.join('\n') + '\n');
  console.log(JSON.stringify({ outcome: failures.length ? 'captured_with_failures' : 'captured', entries: entries.length, key_states: keyEntries.length, directory: rel(root, outDir), failures }, null, 2));
  if (failures.length) process.exitCode = 2;
});

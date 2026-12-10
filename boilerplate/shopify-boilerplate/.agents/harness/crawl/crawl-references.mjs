#!/usr/bin/env node
// Reference/competitor crawler: sitemap + navigation breadth-first, same-origin,
// robots.txt-aware and rate limited. Captures every visited page at 390 and 1440 px
// (full-page PNG, rendered HTML, computed fonts/colours) and writes
// context/design/reference-research/crawl-manifest.json for reference_research.py.
//
//   bun run crawl:references                      # all storefront references + competitors
//   bun run crawl:references -- --only geeken --max-pages 60
//   bun run crawl:references -- --headed          # real Chrome, persistent profile
//
// Requires Playwright (not a template dependency):
//   bun add -d playwright && bunx playwright install chromium
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  CrawlQueue, PROBE_PATHS, USER_AGENT_TOKEN, VIEWPORTS, backoffMs, classifyUrl, collectSites,
  isBlocked, mergeManifest, normalizeUrl, parseArgs, parseRobots, parseSitemap, siteOutcome, slugForUrl,
} from './lib.mjs';

const TOOL = '.agents/harness/crawl/crawl-references.mjs@1';
const HELP = `Usage: crawl-references [--source all|references|competitors] [--only id[,id]]
  [--max-pages 40] [--delay-ms 1500] [--retries 3] [--timeout-ms 45000]
  [--headed] [--no-headed-fallback] [--profile-dir DIR] [--challenge-wait-ms 0]
  [--root DIR] [--dry-run]

Reads context/assets/moodboard/references/urls.json (storefront entries) and
context/research/competitors.json. On HTTP 401/403/429/503 it retries with backoff,
then relaunches the site in headed real Chrome (channel "chrome") with a persistent
profile so an operator can pass a human check. --headed starts in that mode.
--challenge-wait-ms keeps a headed window open that long for an operator to clear a
challenge. Outcomes (captured/partial/blocked) are recorded per site; a blocked site
fails ecom-design unless the owner approves a waiver (context/research/waivers.json, then research_waivers.<site_id>: true in approvals.json).`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const now = () => new Date().toISOString();

async function readJson(file, fallback = null) {
  if (!existsSync(file)) return fallback;
  return JSON.parse(await readFile(file, 'utf8'));
}

async function writeAtomic(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = file + '.tmp-' + process.pid;
  await writeFile(temp, data);
  await rename(temp, file);
}

async function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
    try { return await import(name); } catch { /* try next */ }
  }
  console.error('Playwright is not installed. Install it in this repository, then rerun:\n'
    + '  bun add -d playwright && bunx playwright install chromium\n'
    + 'For the headed real-Chrome fallback also install Google Chrome (channel "chrome").\n'
    + 'Interactive alternative: the Playwright MCP server in .mcp.json (@playwright/mcp).');
  process.exit(2);
}

async function fetchText(url, timeoutMs) {
  try {
    const response = await fetch(url, { headers: { 'user-agent': USER_AGENT_TOKEN + '/1.0 (design research; obeys robots.txt)' }, signal: AbortSignal.timeout(timeoutMs) });
    return { status: response.status, text: response.ok ? await response.text() : '' };
  } catch (error) {
    return { status: 0, text: '', error: String(error?.message || error) };
  }
}

async function sitemapUrls(origin, robots, timeoutMs) {
  const queue = [...new Set([...(robots.sitemaps || []), new URL('/sitemap.xml', origin).toString()])];
  const urls = [];
  const fetched = new Set();
  while (queue.length && fetched.size < 8 && urls.length < 2000) {
    const next = queue.shift();
    if (fetched.has(next)) continue;
    fetched.add(next);
    const { text } = await fetchText(next, timeoutMs);
    const parsed = parseSitemap(text);
    // Product/collection sitemaps first: they reveal page types navigation can hide.
    queue.push(...parsed.sitemaps.sort((a, b) => Number(/product|collection|categor/i.test(b)) - Number(/product|collection|categor/i.test(a))));
    urls.push(...parsed.urls);
  }
  return { urls, sitemaps: [...fetched] };
}

const COLLECT = () => {
  const pick = (el) => {
    const s = getComputedStyle(el);
    return { font_family: s.fontFamily, font_size: s.fontSize, font_weight: s.fontWeight, line_height: s.lineHeight, letter_spacing: s.letterSpacing, text_transform: s.textTransform, color: s.color, background: s.backgroundColor };
  };
  const roles = {};
  for (const [role, selector] of Object.entries({ body: 'body', h1: 'h1', h2: 'h2', h3: 'h3', paragraph: 'main p, p', link: 'main a, a', button: 'button, [role=button], .button, .btn', nav: 'header nav a, nav a', price: '[class*=price]', footer: 'footer' })) {
    const el = document.querySelector(selector);
    if (el) roles[role] = pick(el);
  }
  const colors = {};
  const families = {};
  const all = [...document.querySelectorAll('body *')].slice(0, 2500);
  for (const el of all) {
    const s = getComputedStyle(el);
    for (const value of [s.color, s.backgroundColor, s.borderTopColor]) {
      if (value && !/rgba\(0, 0, 0, 0\)|transparent/.test(value)) colors[value] = (colors[value] || 0) + 1;
    }
    families[s.fontFamily] = (families[s.fontFamily] || 0) + 1;
  }
  const rank = (map, n) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([value, count]) => ({ value, count }));
  const vars = {};
  const rootStyle = getComputedStyle(document.documentElement);
  for (const sheet of [...document.styleSheets]) {
    let rules = [];
    try { rules = [...sheet.cssRules]; } catch { continue; }
    for (const rule of rules) {
      if (rule.selectorText === ':root' && rule.style) {
        for (const name of rule.style) if (name.startsWith('--') && Object.keys(vars).length < 200) vars[name] = rootStyle.getPropertyValue(name).trim();
      }
    }
  }
  const jsonLdTypes = [];
  for (const node of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v['@type']) jsonLdTypes.push(...[].concat(v['@type'])); if (v['@graph']) walk(v['@graph']); } };
      walk(JSON.parse(node.textContent));
    } catch { /* ignore malformed JSON-LD */ }
  }
  const images = [...document.images].filter((img) => img.currentSrc && img.naturalWidth >= 300)
    .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight).slice(0, 12)
    .map((img) => ({ url: img.currentSrc, role: img.closest('header, [class*=hero], [class*=banner], [class*=slideshow]') ? 'hero' : img.closest('[class*=product], [class*=card]') ? 'product' : 'content', alt: img.alt || '' }));
  const navLinks = [...document.querySelectorAll('header a[href], nav a[href], [role=navigation] a[href], footer a[href]')].map((a) => a.href);
  const links = [...document.querySelectorAll('a[href]')].map((a) => a.href);
  return {
    title: document.title,
    og_type: document.querySelector('meta[property="og:type"]')?.content || '',
    json_ld_types: jsonLdTypes,
    product_cards: document.querySelectorAll('[class*=product-card], [class*=productCard], [class*=product-item], li.product, [data-product-id]').length,
    has_add_to_cart: !!document.querySelector('[name=add], [class*=add-to-cart], [id*=AddToCart], button[class*=cart], form[action*="/cart/add"], .single_add_to_cart_button'),
    fonts_loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight} ${f.style}`).filter((v, i, a) => a.indexOf(v) === i),
    roles, top_colors: rank(colors, 24), top_font_families: rank(families, 8), css_variables: vars,
    stylesheet_urls: [...document.querySelectorAll('link[rel=stylesheet][href]')].map((l) => l.href),
    image_sources: images, nav_links: navLinks, links,
  };
};

async function autoScroll(page) {
  await page.evaluate(async () => {
    const step = Math.max(400, Math.floor(window.innerHeight * 0.8));
    for (let i = 0; i < 20 && window.scrollY + window.innerHeight < document.body.scrollHeight; i += 1) {
      window.scrollBy(0, step);
      await new Promise((r) => setTimeout(r, 150));
    }
    window.scrollTo(0, 0);
  }).catch(() => {});
}

class Blocked extends Error {
  constructor(status, url) { super('HTTP ' + status + ' at ' + url); this.status = status; }
}

class Missing extends Error {
  constructor(status, url) { super('HTTP ' + status + ' at ' + url); this.status = status; }
}

async function visit(page, url, options, log) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: options.timeoutMs }).catch((error) => ({ error }));
    if (response?.error) throw response.error;
    const status = response ? response.status() : 0;
    if (status >= 400 && !isBlocked(status)) throw new Missing(status, url);
    if (!isBlocked(status)) return { status, response };
    if (attempt >= options.retries) {
      if (options.headedMode && options.challengeWaitMs > 0) {
        log(`  ${status} in headed Chrome: waiting ${options.challengeWaitMs} ms for an operator to clear the check`);
        await sleep(options.challengeWaitMs);
        const retry = await page.reload({ waitUntil: 'domcontentloaded', timeout: options.timeoutMs }).catch(() => null);
        const retryStatus = retry ? retry.status() : 0;
        if (!isBlocked(retryStatus)) return { status: retryStatus, response: retry };
      }
      throw new Blocked(status, url);
    }
    const wait = backoffMs(attempt, { retryAfter: response?.headers()['retry-after'] });
    log(`  ${status} for ${url}; retry ${attempt + 1}/${options.retries} in ${wait} ms`);
    await sleep(wait);
  }
}

async function capture(page, item, site, options, outDir, root, log) {
  const pages = [];
  let hints = null;
  let finalType = item.type;
  for (const { viewport, width, height } of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    const { status } = await visit(page, item.url, options, log);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await autoScroll(page);
    const data = await page.evaluate(COLLECT);
    if (!hints) {
      hints = data;
      finalType = classifyUrl(page.url(), { ogType: data.og_type, jsonLdTypes: data.json_ld_types, productCards: data.product_cards, hasAddToCart: data.has_add_to_cart });
    }
    const stem = path.join(outDir, `${finalType}-${slugForUrl(item.url)}-${width}`);
    const png = await page.screenshot({ fullPage: true, timeout: options.timeoutMs }).catch(() => page.screenshot({ timeout: options.timeoutMs }));
    const html = Buffer.from(await page.content());
    const { links, nav_links: navLinks, ...computed } = data;
    const computedJson = Buffer.from(JSON.stringify({ url: item.url, final_url: page.url(), viewport, width, ...computed }, null, 2));
    const record = async (suffix, buffer) => { await writeAtomic(stem + suffix, buffer); return { path: path.relative(root, stem + suffix).split(path.sep).join('/'), sha256: sha256(buffer) }; };
    pages.push({
      page_type: finalType, viewport, width, height, url: item.url, final_url: page.url(), http_status: status, retrieved_at: now(),
      html: await record('.html', html), screenshot: await record('.png', png), computed: await record('.computed.json', computedJson),
      image_sources: (data.image_sources || []).filter((img) => /^https?:/.test(img.url)), stylesheet_urls: data.stylesheet_urls || [],
    });
    await sleep(options.delayMs);
  }
  return { pages, hints, finalType };
}

async function crawlSite(playwright, site, options, root, log) {
  const outDir = path.join(root, 'context/design/reference-research', site.id, 'crawl');
  const origin = new URL(site.url).origin;
  const robotsResponse = await fetchText(new URL('/robots.txt', origin).toString(), options.timeoutMs);
  const robots = parseRobots(robotsResponse.text);
  const delayMs = Math.max(options.delayMs, (robots.crawlDelaySeconds || 0) * 1000);
  const { urls: fromSitemap, sitemaps } = await sitemapUrls(origin, robots, options.timeoutMs);
  const attempts = [];
  const modes = options.headed ? ['headed-chrome'] : options.headedFallback ? ['headless', 'headed-chrome'] : ['headless'];
  let result = null;
  for (const mode of modes) {
    const started = now();
    const queue = new CrawlQueue({ origin, maxPages: options.maxPages, robots });
    queue.add(site.url, { priority: true });
    for (const probe of PROBE_PATHS) queue.add(new URL(probe, origin).toString(), { probe: true });
    for (const url of fromSitemap) queue.add(url);
    let context = null;
    let browser = null;
    try {
      if (mode === 'headed-chrome') {
        const profile = options.profileDir || path.join(homedir(), '.cache/agency-reference-crawler/chrome-profile');
        context = await playwright.chromium.launchPersistentContext(profile, { channel: 'chrome', headless: false, viewport: null });
      } else {
        browser = await playwright.chromium.launch({ headless: true });
        context = await browser.newContext();
      }
    } catch (error) {
      attempts.push({ mode, started_at: started, finished_at: now(), outcome: 'unavailable', http_status: 0, note: String(error?.message || error).slice(0, 300) });
      continue;
    }
    const page = context.pages()[0] || await context.newPage();
    const pages = [];
    const discovered = new Set();
    let blockedStatus = 0;
    let errors = 0;
    try {
      for (let item = queue.next(); item; item = queue.next()) {
        log(`  [${mode}] ${item.type} ${item.url}`);
        try {
          const captured = await capture(page, item, site, { ...options, delayMs, headedMode: mode === 'headed-chrome' }, outDir, root, log);
          queue.reclassify(item.type, captured.finalType);
          discovered.add(captured.finalType);
          pages.push(...captured.pages);
          for (const link of captured.hints.nav_links || []) queue.add(link, { priority: true, depth: item.depth + 1 });
          for (const link of captured.hints.links || []) queue.add(link, { depth: item.depth + 1 });
        } catch (error) {
          if (error instanceof Missing) continue; // 404/410 probe or dead link: not a page type the site has
          if (error instanceof Blocked) {
            blockedStatus = error.status;
            if (!pages.length) break; // home itself is blocked: escalate to the next mode
            continue;
          }
          errors += 1;
          log(`  error ${item.url}: ${String(error?.message || error).slice(0, 160)}`);
        }
      }
    } finally {
      await context.close().catch(() => {});
      if (browser) await browser.close().catch(() => {});
    }
    // Linked-but-unvisited pages still prove the site has that type; unvisited probes prove nothing.
    for (const bucket of queue.buckets.values()) for (const pending of bucket) if (!pending.probe) discovered.add(pending.type);
    const summary = siteOutcome(pages, [...discovered]);
    attempts.push({ mode, started_at: started, finished_at: now(), outcome: summary.outcome, http_status: blockedStatus, note: `${queue.visitedCount} pages visited, ${pages.length} captures, ${errors} errors, ${queue.skipped.robots} robots-disallowed` });
    result = { pages, discovered: [...discovered].sort(), summary, robotsSkipped: queue.skipped.robots };
    if (summary.outcome === 'captured') break;
    if (summary.outcome === 'partial' && !blockedStatus) break; // site simply lacks a type; retrying headed will not help
  }
  const summary = result?.summary || { outcome: 'blocked', missing: [] };
  const entry = {
    id: site.id, url: site.url, source: site.source, outcome: summary.outcome,
    robots: { url: new URL('/robots.txt', origin).toString(), http_status: robotsResponse.status, crawl_delay_seconds: robots.crawlDelaySeconds ?? 0, disallowed_skipped: result?.robotsSkipped ?? 0 },
    sitemaps, max_pages: options.maxPages, attempts, discovered_page_types: result?.discovered || [], missing_views: summary.missing, pages: result?.pages || [],
  };
  if (summary.outcome !== 'captured') entry.blocker = attempts.map((a) => `${a.mode}: ${a.outcome}${a.http_status ? ' (HTTP ' + a.http_status + ')' : ''} ${a.note}`).join('; ') || 'no attempt possible';
  return entry;
}

async function main() {
  let options;
  try { options = parseArgs(process.argv.slice(2)); } catch (error) { console.error(String(error.message) + '\n\n' + HELP); process.exit(1); }
  if (options.help) { console.log(HELP); return; }
  const root = path.resolve(options.root);
  const references = await readJson(path.join(root, 'context/assets/moodboard/references/urls.json'), { references: [] });
  const competitors = await readJson(path.join(root, 'context/research/competitors.json'), { competitors: [] });
  let sites = collectSites(references, competitors, options.source);
  if (options.only.length) sites = sites.filter((site) => options.only.includes(site.id));
  if (!sites.length) { console.error('No sites to crawl: add storefront references to urls.json or competitors to context/research/competitors.json.'); process.exit(1); }
  for (const site of sites) if (!normalizeUrl(site.url)) { console.error('Invalid site URL for ' + site.id); process.exit(1); }
  if (options.dryRun) { console.log(JSON.stringify({ sites, options }, null, 2)); return; }
  const playwright = await loadPlaywright();
  const manifestPath = path.join(root, 'context/design/reference-research/crawl-manifest.json');
  const log = (line) => console.error(line);
  const outcomes = [];
  for (const site of sites) {
    log(`Crawling ${site.id} (${site.url})`);
    const entry = await crawlSite(playwright, site, options, root, log);
    const manifest = mergeManifest(await readJson(manifestPath, null), entry, { generatedAt: now(), tool: TOOL });
    await writeAtomic(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    outcomes.push({ id: site.id, outcome: entry.outcome, pages: entry.pages.length, missing: entry.missing_views });
  }
  console.log(JSON.stringify({ manifest: path.relative(root, manifestPath), outcomes }, null, 2));
  if (outcomes.some((o) => o.outcome !== 'captured')) {
    console.error('Some sites were not fully captured. Retry with --headed (real Chrome), or record the gap in context/research/waivers.json and ask the owner to set research_waivers.<site_id> to true in approvals.json.');
    process.exitCode = 3;
  }
}

main().catch((error) => { console.error(error?.stack || String(error)); process.exit(1); });

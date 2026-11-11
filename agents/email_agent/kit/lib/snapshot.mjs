// Website snapshot (PRD §13.3): bounded, read-only capture with headless Chromium.
// Conduct: public pages only; robots.txt disallow rules respected for every page visited; at most eight pages;
// generic user agent; GET requests only; nothing is clicked, typed or submitted; a blocked page is recorded, never bypassed.
// Page text goes to separate files (SEC-3) and is never returned to the caller.
import fs from 'node:fs';
import path from 'node:path';
import { EnvError } from './cli.mjs';
import { launchChromium } from './env.mjs';
import { TOOLKIT_VERSION } from './manifest.mjs';
import { imageInfo, extensionFor } from './tokens-image.mjs';
import { parseRobots, isPathAllowed, robotsTarget } from './snapshot-robots.mjs';
import { collectInPage, ROLES, STYLE_PROPS } from './snapshot-collect.mjs';

export const USER_AGENT = 'Mozilla/5.0 (compatible; email-kit-snapshot/1.0)';
export const ROBOTS_TOKEN = 'email-kit-snapshot';
export const PAGE_CAP = 8;
export const WIDTHS = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'mobile', width: 390, height: 844 }];
/** Capture order; one page per kind (blueprint §3.2 step 3). */
export const PAGE_KINDS = ['home', 'collection', 'product', 'cart', 'about', 'contact', 'returns', 'shipping'];
const ELEMENT_SHOTS = ['header', 'hero', 'product_card', 'primary_button', 'footer'];
/** Recorded on every page where found, even when identical: which page a purchase button sits on is evidence. */
const ALWAYS_RECORDED = new Set(['primary_button']);
const HEADER_ALLOWLIST = ['server', 'x-powered-by', 'powered-by', 'x-shopify-stage', 'x-shopid', 'x-sorting-hat-shopid', 'x-wix-request-id', 'x-generator', 'x-drupal-cache', 'link'];
const MAX_TEXT_CHARS = 200000;
const MAX_ASSET_BYTES = 5 * 1024 * 1024;
const NAV_TIMEOUT = 30000;
const IDLE_TIMEOUT = 5000;
const FETCH_TIMEOUT = 15000;

const FIX_NETWORK = 'Enable network access for this workspace and re-run, or ask the operator to run this command; see skills/website-analyzer/references/browser-fallbacks.md';

/** Guess the page kind from a URL path and (optionally) its link text. Returns null when nothing matches. */
export function classifyLink(url, text = '') {
  const p = new URL(url).pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const t = String(text).toLowerCase();
  if (p === '/' || /^\/(index\.html?|home)$/.test(p)) return 'home';
  if (/^\/(cart|basket|bag|checkout\/cart)$/.test(p)) return 'cart';
  if (/(refund|return)/.test(p)) return 'returns';
  if (/(shipping|delivery)/.test(p)) return 'shipping';
  if (/\/(products?|item|p)\/[^/]+$/.test(p)) return 'product';
  if (/\/(collections?|categor(y|ies)|product-category|shop|store|catalog|products)(\/[^/]+)*$/.test(p)) return 'collection';
  if (/(about|our-story|who-we-are)/.test(p)) return 'about';
  if (/(contact|get-in-touch)/.test(p)) return 'contact';
  if (/(privacy|terms|polic|legal|imprint|impressum)/.test(p)) return 'policy';
  if (/\b(refund|returns?)\b/.test(t)) return 'returns';
  if (/\b(shipping|delivery)\b/.test(t)) return 'shipping';
  if (/\babout\b/.test(t)) return 'about';
  if (/\bcontact\b/.test(t)) return 'contact';
  return null;
}

/** Prefer a specific collection (/collections/coffee) over an index (/collections, /collections/all), and nav links over body links. */
function linkScore(kind, link) {
  const p = new URL(link.href).pathname.toLowerCase();
  let score = link.area === 'header' ? 3 : link.area === 'footer' ? 2 : 1;
  if (kind === 'collection') score += /\/(collections?|product-category|categor(y|ies))\/(?!all$)[^/]+\/?$/.test(p) ? 4 : 0;
  if (kind === 'product') score += link.area === 'main' ? 3 : 0;
  if (kind === 'returns' || kind === 'shipping') score += /polic/.test(p) ? 2 : 0;
  return score;
}

function pickFromLinks(links, chosen) {
  const best = {};
  for (const link of links) {
    const kind = classifyLink(link.href, link.text);
    if (!kind || kind === 'home' || !PAGE_KINDS.includes(kind) || chosen[kind]) continue;
    const score = linkScore(kind, link);
    if (!best[kind] || score > best[kind].score) best[kind] = { href: link.href, score };
  }
  for (const [kind, v] of Object.entries(best)) chosen[kind] = v.href;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'text/plain,*/*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  const text = res.status === 200 ? (await res.text()).slice(0, 500000) : '';
  if (res.status !== 200) await res.body?.cancel().catch(() => {});
  return { status: res.status, text };
}

/**
 * Connectivity probe and robots.txt in one request. Throws EnvError (exit 2) when the site cannot be reached at all.
 * @returns {Promise<{fetched:boolean, status:number, allowed:string[], disallowed:string[], blockAll:boolean}>}
 */
export async function probeSite(origin) {
  let res;
  try { res = await fetchText(`${origin}/robots.txt`); } catch (err) {
    const cause = err?.cause?.code || err?.cause?.message || err?.name || String(err.message);
    throw new EnvError(`Could not reach ${origin} (${cause}). Either the URL is wrong or this environment has no network access. Nothing was written.`, FIX_NETWORK);
  }
  if (res.status === 200) return { fetched: true, status: 200, ...parseRobots(res.text, ROBOTS_TOKEN), blockAll: false };
  // RFC 9309: 4xx means no rules are published; 5xx means assume everything is disallowed.
  if (res.status >= 500) return { fetched: false, status: res.status, allowed: [], disallowed: ['/'], blockAll: true };
  return { fetched: false, status: res.status, allowed: [], disallowed: [], blockAll: false };
}

const slugFor = (kind, used) => { let slug = kind, n = 2; while (used.has(slug)) slug = `${kind}-${n++}`; used.add(slug); return slug; };
const normaliseText = (text) => String(text ?? '').replace(/\r\n?/g, '\n').replace(/[ \t ]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const firstLine = (err) => String(err?.message ?? err).split('\n')[0];
const samePage = (a, b) => { const x = new URL(a), y = new URL(b); return x.origin === y.origin && x.pathname.replace(/\/+$/, '') === y.pathname.replace(/\/+$/, '') && x.search === y.search; };

/**
 * Capture a snapshot into `stagingDir` (laid out as site/…). Throws EnvError before writing anything when the site or
 * Chromium is unavailable. The caller moves the staged files into place.
 * @param {{store:string, url:string, maxPages:number, pages?:string[]|null, stagingDir:string}} opts
 * @returns {Promise<{snapshot:object, stats:object}>}
 */
export async function captureSnapshot({ store, url, maxPages = PAGE_CAP, pages = null, stagingDir }) {
  const home = new URL(url);
  home.hash = '';
  const origin = home.origin;
  const cap = Math.min(Math.max(1, maxPages), PAGE_CAP);

  const robots = await probeSite(origin); // EnvError when unreachable
  const browser = await launchChromium(); // EnvError when Chromium cannot run

  const log = [], gaps = [], skipped = [];
  const gap = (reason, at) => gaps.push(at ? { url: at, reason } : { reason });
  const allowed = (target) => new URL(target).origin !== origin || isPathAllowed(robotsTarget(target), robots);
  const cssNames = new Set();
  const fontRequests = new Set();
  const rel = (...p) => ['site', ...p].join('/');
  const abs = (...p) => path.join(stagingDir, ...p);
  for (const dir of ['screens', 'pages', 'assets']) fs.mkdirSync(abs(dir), { recursive: true });

  const snapshot = {
    schema: 'urn:emailkit:site-snapshot', schema_version: '1-0-0', store_id: store, url: home.href,
    captured_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), capture_mode: 'automated', toolkit_version: TOOLKIT_VERSION, user_agent: USER_AGENT,
    pages: [], custom_properties: [], roles: [], fonts: [], logo_candidates: [], structured_data: [],
    meta: { lang: null, title: null, description: null, theme_color: null }, signals: {},
    robots: { fetched: robots.fetched, status: robots.status, disallowed: robots.disallowed, allowed: robots.allowed, skipped },
    capture_gaps: gaps, log,
  };
  const stats = { blocked: false, pages_captured: 0, not_found: [], text_files: 0, screenshots: 0, logos_saved: 0 };
  if (!robots.fetched && robots.status >= 500) gap(`robots.txt returned HTTP ${robots.status}; treated as disallowing every path`, `${origin}/robots.txt`);

  const contexts = {};
  try {
    for (const w of WIDTHS) {
      const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, userAgent: USER_AGENT, serviceWorkers: 'block', acceptDownloads: false, locale: 'en-US' });
      await context.route('**/*', (route) => {
        const req = route.request();
        if (req.method() !== 'GET') { log.push({ url: req.url(), action: 'blocked_non_get' }); return route.abort(); }
        if (req.isNavigationRequest() && !req.frame().parentFrame() && !allowed(req.url())) { log.push({ url: req.url(), action: 'blocked_robots' }); return route.abort(); }
        return route.continue();
      });
      context.on('response', (res) => {
        const type = res.request().resourceType();
        if (type === 'font') fontRequests.add(res.url());
        if (type === 'stylesheet' && res.status() === 200) {
          res.text().then((css) => { for (const m of css.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) { if (cssNames.size < 3000) cssNames.add(m[1]); } }).catch(() => {});
        }
      });
      contexts[w.name] = context;
    }

    const usedSlugs = new Set();
    const seenProps = new Set(), seenRoles = new Set(), seenFonts = new Set(), seenLd = new Set();
    const shotOnce = new Set(); // header, footer, hero and product card are captured once; the primary button on every page that has one
    let homeHeaders = null;

    /** Load one page at one width. Returns collected data, or null when nothing usable was captured (gap recorded). */
    const load = async (target, w, slug) => {
      const page = await contexts[w.name].newPage();
      try {
        // Redirects are checked hop by hop before they are followed (Playwright's own routing does not see redirected
        // requests): a redirect into a disallowed path, or to another site, is refused, not fetched.
        let refused = null;
        try {
          const cdp = await page.context().newCDPSession(page);
          cdp.on('Fetch.requestPaused', (ev) => {
            const location = (ev.responseHeaders ?? []).find((h) => h.name.toLowerCase() === 'location')?.value;
            if (ev.responseStatusCode >= 300 && ev.responseStatusCode < 400 && location) {
              let dest = null;
              try { dest = new URL(location, ev.request.url).href; } catch { /* malformed Location: let the browser fail it */ }
              const offsite = dest && new URL(dest).origin !== origin;
              if (dest && (offsite || !allowed(dest))) {
                refused = { url: dest, offsite };
                log.push({ url: dest, action: offsite ? 'blocked_offsite_redirect' : 'blocked_robots', from: ev.request.url });
                cdp.send('Fetch.failRequest', { requestId: ev.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
                return;
              }
            }
            cdp.send('Fetch.continueRequest', { requestId: ev.requestId }).catch(() => {});
          });
          await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*', resourceType: 'Document', requestStage: 'Response' }] });
        } catch { /* no CDP session: the checks after navigation still discard a disallowed or off-site result */ }
        let response;
        try { response = await page.goto(target, { waitUntil: 'load', timeout: NAV_TIMEOUT }); } catch (err) {
          log.push({ url: target, action: refused ? 'redirect_refused' : 'failed', width: w.width });
          if (refused) gap(refused.offsite ? `Redirects to another site (${new URL(refused.url).host}); not followed` : `Redirects to ${new URL(refused.url).pathname}, which robots.txt disallows; not followed`, target);
          else gap(`Could not load at ${w.width}px: ${firstLine(err)}`, target);
          return refused ? { status: null, unusable: true } : null;
        }
        await page.waitForLoadState('networkidle', { timeout: IDLE_TIMEOUT }).catch(() => {});
        const status = response ? response.status() : null;
        const finalUrl = page.url();
        log.push({ url: target, action: 'fetched', width: w.width, status });
        if (new URL(finalUrl).origin !== origin) { gap(`Redirected to another site (${new URL(finalUrl).host}); not captured`, target); return { status, unusable: true }; }
        if (!allowed(finalUrl)) {
          log.push({ url: finalUrl, action: 'redirected_to_disallowed' });
          gap(`Redirected to ${new URL(finalUrl).pathname}, which robots.txt disallows; nothing was kept`, target);
          return { status, unusable: true };
        }
        if (status !== null && status >= 400) {
          const blocked = [401, 403, 429, 503].includes(status);
          gap(blocked ? `HTTP ${status}: the site refused automated access (blocked or challenge page). Not bypassed.` : `HTTP ${status}`, target);
          return { status, unusable: true, blocked };
        }
        const data = await page.evaluate(collectInPage, { roles: ROLES, styleProps: STYLE_PROPS, cssNames: [...cssNames], maxProps: 600 });
        if (data.challenge) {
          gap('A challenge or verification page was served instead of the content. Not bypassed.', target);
          return { status, unusable: true, blocked: true };
        }
        const screens = { full: null, elements: {} };
        try {
          await page.screenshot({ path: abs('screens', `${slug}-${w.name}.png`), fullPage: true, animations: 'disabled' });
          screens.full = rel('screens', `${slug}-${w.name}.png`);
          stats.screenshots++;
        } catch (err) { gap(`Full-page screenshot failed at ${w.width}px: ${firstLine(err)}`, target); }
        if (w.name === 'desktop') {
          for (const name of ELEMENT_SHOTS) {
            if (!data.tagged.includes(name)) continue;
            if (name !== 'primary_button' && shotOnce.has(name)) continue;
            if (name === 'hero' && slug !== 'home') continue;
            try {
              await page.locator(`[data-ek-shot="${name}"]`).first().screenshot({ path: abs('screens', `${slug}-${name}.png`), animations: 'disabled', timeout: 5000 });
              screens.elements[name] = rel('screens', `${slug}-${name}.png`);
              shotOnce.add(name);
              stats.screenshots++;
            } catch { /* element not capturable (zero size, detached); the full-page screenshot still shows it */ }
          }
        }
        if (!homeHeaders && response && samePage(target, home.href)) {
          const headers = response.headers();
          homeHeaders = Object.fromEntries(HEADER_ALLOWLIST.filter((h) => headers[h]).map((h) => [h, String(headers[h]).slice(0, 200)]));
        }
        return { status, data, screens, finalUrl };
      } finally { await page.close().catch(() => {}); }
    };

    /** Capture one page at both widths and merge it into the snapshot. Returns the desktop data (for link discovery). */
    const capturePage = async (target, kind) => {
      if (!allowed(target)) {
        skipped.push(target);
        log.push({ url: target, action: 'skipped_robots' });
        gap('Disallowed by robots.txt', target);
        return null;
      }
      const slug = slugFor(kind, usedSlugs);
      let pathname = new URL(target).pathname || '/';
      const entry = { url: target, path: pathname, kind, status: null, text_file: null, screens: { desktop: null, mobile: null, elements: {} } };
      snapshot.pages.push(entry);
      let desktopData = null;
      for (const w of WIDTHS) {
        const res = await load(target, w, slug);
        if (!res) { if (w.name === 'desktop') break; continue; }
        if (entry.status === null) entry.status = res.status;
        if (res.unusable) { if (res.blocked && kind === 'home') stats.blocked = true; break; } // never retried at the other width
        const d = res.data;
        if (w.name === 'desktop' && !samePage(res.finalUrl, target)) { // an allowed redirect: record the page that was actually read
          const final = new URL(res.finalUrl);
          final.hash = '';
          entry.url = final.href;
          entry.path = pathname = final.pathname || '/';
          log.push({ url: final.href, action: 'redirected_from', from: target });
        }
        entry.screens[w.name] = res.screens.full;
        Object.assign(entry.screens.elements, res.screens.elements);
        for (const r of d.roles) {
          const key = JSON.stringify([r.role, w.width, r.selector, r.styles]);
          if (seenRoles.has(key) && !ALWAYS_RECORDED.has(r.role)) continue;
          seenRoles.add(key);
          snapshot.roles.push({ role: r.role, page: pathname, width: w.width, selector: r.selector, count: r.count, styles: r.styles });
        }
        if (w.name !== 'desktop') continue;
        desktopData = d;
        if (d.meta.title) entry.title = d.meta.title;
        if (d.meta.lang) entry.lang = d.meta.lang;
        if (d.meta.description) entry.meta_description = d.meta.description;
        let text = normaliseText(d.text);
        if (text.length > MAX_TEXT_CHARS) { text = text.slice(0, MAX_TEXT_CHARS); gap(`Page text truncated at ${MAX_TEXT_CHARS} characters`, target); }
        fs.writeFileSync(abs('pages', `${slug}.txt`), `${text}\n`);
        entry.text_file = rel('pages', `${slug}.txt`);
        stats.text_files++;
        for (const p of d.customProperties) {
          const key = `${p.scope}|${p.name}|${p.value}`;
          if (seenProps.has(key) || snapshot.custom_properties.length >= 800) continue;
          seenProps.add(key);
          snapshot.custom_properties.push({ name: p.name, value: p.value, scope: p.scope, page: pathname });
        }
        for (const f of d.fonts) {
          const key = `${f.family}|${f.weight}|${f.style}`;
          if (seenFonts.has(key)) continue;
          seenFonts.add(key);
          const src = f.source || '';
          const provider = /fonts\.gstatic\.com|fonts\.googleapis\.com/.test(src) ? 'google' : /typekit|use\.adobe/.test(src) ? 'adobe' : /cdn\.shopify\.com/.test(src) ? 'shopify' : /^local\(/.test(src) && !/url\(/.test(src) ? 'local' : src ? 'self' : null;
          snapshot.fonts.push({ family: f.family, weight: f.weight, style: f.style, status: f.status, source: f.source, provider });
        }
        for (const block of d.structured) {
          const key = JSON.stringify(block);
          if (seenLd.has(key) || snapshot.structured_data.length >= 30) continue;
          seenLd.add(key);
          snapshot.structured_data.push(block);
        }
        if (kind !== 'home' && snapshot.signals.globals) {
          snapshot.signals.globals = [...new Set([...snapshot.signals.globals, ...d.signals.globals])];
          snapshot.signals.cart_add_form = snapshot.signals.cart_add_form || d.signals.cart_add_form;
        }
        if (kind === 'home') {
          snapshot.meta = { lang: d.meta.lang, title: d.meta.title, description: d.meta.description, theme_color: d.meta.theme_color };
          snapshot.signals = { ...d.signals };
          await saveLogos(d.logos);
          if (!d.meta.theme_color && d.meta.manifest && allowed(d.meta.manifest)) {
            try {
              const res = await contexts.desktop.request.get(d.meta.manifest, { timeout: FETCH_TIMEOUT });
              if (res.ok()) { const m = JSON.parse(await res.text()); if (typeof m.theme_color === 'string') snapshot.meta.theme_color = m.theme_color.slice(0, 60); }
            } catch { /* optional */ }
          }
        }
      }
      if (entry.screens.desktop && !entry.screens.mobile && !gaps.some((g) => g.url === target)) gap('Captured at 1280 px only; the 390 px capture failed', target);
      if (entry.screens.desktop || entry.text_file) stats.pages_captured++;
      return desktopData;
    };

    const saveLogos = async (logos) => {
      const files = new Map(); // src → saved { file, width, height, format }
      const names = { header_img: 'logo-header', header_svg: 'logo-header-inline', jsonld: 'logo-jsonld', apple_touch_icon: 'apple-touch-icon', og_image: 'og-image', favicon: 'favicon' };
      for (const logo of logos) {
        const candidate = { kind: logo.kind, src: logo.src ?? null, file: null, width: null, height: null, format: null, alt: logo.alt || '' };
        try {
          if (logo.kind === 'header_svg') {
            const buf = Buffer.from(logo.markup, 'utf8');
            fs.writeFileSync(abs('assets', `${names.header_svg}.svg`), buf);
            Object.assign(candidate, { file: rel('assets', `${names.header_svg}.svg`), format: 'svg', width: logo.display_width, height: logo.display_height });
            stats.logos_saved++;
          } else if (logo.src && /^https?:/.test(logo.src)) {
            if (!allowed(logo.src)) { log.push({ url: logo.src, action: 'skipped_robots' }); snapshot.logo_candidates.push(candidate); continue; }
            if (!files.has(logo.src)) {
              const res = await contexts.desktop.request.get(logo.src, { timeout: FETCH_TIMEOUT, maxRedirects: 3 });
              if (!res.ok()) throw new Error(`HTTP ${res.status()}`);
              const buf = await res.body();
              if (buf.length > MAX_ASSET_BYTES) throw new Error('file larger than 5 MB');
              const info = imageInfo(buf);
              if (!info.format) throw new Error('not a recognised image');
              const name = `${names[logo.kind] ?? 'logo'}.${extensionFor(info.format)}`;
              fs.writeFileSync(abs('assets', name), buf);
              files.set(logo.src, { file: rel('assets', name), width: info.width, height: info.height, format: info.format });
              stats.logos_saved++;
            }
            Object.assign(candidate, files.get(logo.src));
          }
        } catch (err) { log.push({ url: logo.src ?? '', action: `asset_failed: ${firstLine(err)}`.slice(0, 160) }); }
        snapshot.logo_candidates.push(candidate);
      }
    };

    // Page selection: the home page first; then one page per kind, from --pages or from the links found.
    const chosen = { home: home.href };
    const explicit = [];
    for (const raw of pages ?? []) {
      let u;
      try { u = new URL(raw, home.href); } catch { gap('Not a valid URL; not visited', String(raw)); continue; }
      u.hash = '';
      if (u.origin !== origin) { gap('Outside the store origin; not visited', u.href); continue; }
      if (samePage(u.href, home.href)) continue;
      explicit.push(u.href);
    }
    const queue = []; // { url, kind }
    const homeData = await capturePage(home.href, 'home');
    if (pages) {
      for (const href of explicit) {
        const kind = classifyLink(href) ?? 'other';
        queue.push({ url: href, kind: kind === 'home' ? 'other' : kind });
      }
    } else if (homeData) {
      pickFromLinks(homeData.links, chosen);
      for (const kind of PAGE_KINDS.slice(1)) queue.push({ kind, url: chosen[kind] ?? null });
    }
    let visited = 1;
    for (const item of queue) {
      if (stats.blocked) break;
      let target = item.url;
      if (!pages && !target) target = chosen[item.kind] ?? null; // may have been found on a page captured since
      if (!target) { stats.not_found.push(item.kind); log.push({ action: `not_found: no ${item.kind} page linked from the pages read` }); continue; }
      if (!allowed(target)) { await capturePage(target, item.kind); continue; } // records the robots skip; does not count as a visit
      if (visited >= cap) { log.push({ url: target, action: 'skipped_cap' }); gap(`Not visited: page cap of ${cap} reached`, target); continue; }
      visited++;
      const data = await capturePage(target, item.kind);
      if (!pages && data) pickFromLinks(data.links, chosen);
    }

    snapshot.signals = {
      ...snapshot.signals,
      response_headers: homeHeaders ?? {},
      cookie_names: [...new Set((await contexts.desktop.cookies().catch(() => [])).map((c) => c.name))].slice(0, 40),
      font_request_hosts: [...new Set([...fontRequests].map((u) => { try { return new URL(u).host; } catch { return null; } }).filter(Boolean))],
    };
    if (!snapshot.logo_candidates.some((l) => l.file)) gap('No logo candidate could be saved');
    if (!snapshot.pages.some((p) => p.kind === 'home' && p.screens.desktop && p.screens.mobile) && !gaps.some((g) => g.url === home.href)) gap('The home page was not captured at both widths', home.href);
  } finally {
    for (const c of Object.values(contexts)) await c.close().catch(() => {});
    await browser.close().catch(() => {});
  }
  return { snapshot, stats };
}

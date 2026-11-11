// Rendered checks and previews in headless Chromium (PRD §20 "preview" checks, §23.2 mobile rendering, A-08 axe-core).
// Nothing here touches the network: image requests are answered locally (the logo from the store's saved file, any
// other image with a neutral placeholder) and every other request is refused. When Chromium cannot launch, the
// caller reports these checks as skipped; it never reports them as passed.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launchChromium } from './env.mjs';

const require = createRequire(import.meta.url);
export const MOBILE = 390;
export const DESKTOP = 600;
const PLACEHOLDER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#c9ced6"/><path d="M0 400 L210 190 L330 310 L420 230 L600 400 Z" fill="#aeb5bf"/><circle cx="450" cy="120" r="44" fill="#aeb5bf"/></svg>';

/** Launch Chromium, or return null when it cannot run (the reason is in `error`). */
export async function tryBrowser() {
  try { return { browser: await launchChromium(), error: null }; } catch (err) { return { browser: null, error: err }; }
}

/** One browsing session per run: contexts are created per width and colour scheme and reused across emails. */
export function openSession(browser, sc) {
  const contexts = new Map();
  const logoSrc = sc.tokens?.logo?.src?.$value;
  const logoFile = sc.tokens?.logo?.file?.$value ? path.join(sc.root, sc.tokens.logo.file.$value) : null;
  const logo = logoFile && fs.existsSync(logoFile) ? fs.readFileSync(logoFile) : null;
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif' };
  const context = async (width, scheme) => {
    const key = `${width}:${scheme}`;
    if (!contexts.has(key)) {
      const ctx = await browser.newContext({ viewport: { width, height: 320 }, colorScheme: scheme, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      await ctx.route('**/*', (route) => {
        const req = route.request();
        if (req.resourceType() !== 'image') return route.abort();
        if (logo && req.url() === logoSrc) return route.fulfill({ status: 200, contentType: mime[path.extname(logoFile).toLowerCase()] ?? 'image/png', body: logo });
        return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER_SVG });
      });
      contexts.set(key, ctx);
    }
    return contexts.get(key);
  };
  const page = async (html, width, scheme = 'light') => {
    const p = await (await context(width, scheme)).newPage();
    await p.setContent(html, { waitUntil: 'load', timeout: 20000 });
    return p;
  };
  return { page, close: async () => { for (const ctx of contexts.values()) await ctx.close(); } };
}

/** Horizontal overflow: the document is wider than the viewport. Returns the deepest elements that stick out. */
async function overflow(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const sw = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0);
    if (sw <= vw + 1) return null;
    const out = [];
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= vw + 1) continue;
      if ([...el.children].some((c) => c.getBoundingClientRect().right > vw + 1)) continue;
      out.push(`<${el.tagName.toLowerCase()}${el.className ? ` class="${String(el.className).slice(0, 40)}"` : ''}> ${(el.textContent || '').trim().slice(0, 30)}`.trim());
      if (out.length >= 3) break;
    }
    return { width: sw, viewport: vw, offenders: out };
  });
}

const stripStyles = (html) => html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

async function axe(page, runOnly) {
  await page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  return page.evaluate(async (only) => {
    const res = await window.axe.run(document, { resultTypes: ['violations'], ...(only ? { runOnly: { type: 'rule', values: only } } : {}) });
    return res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 120), summary: (n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 200) })), count: v.nodes.length }));
  }, runOnly ?? null);
}

/**
 * Rendered checks for one email. `add` is the collector's html adder: (check, severity, message, extra).
 * Covers L-02 (overflow and stacking at 390 px), L-07 (render with <style> removed), P-07 and P-08 (layout under the
 * adversarial and all-optional-missing fixtures), A-05 (measured touch targets), A-03 / A-08 (axe-core), D-04 (dark contrast).
 */
export async function browserChecks(session, renders, add) {
  if (!renders?.normal) return;
  const fixLayout = 'Look at the preview. Usual causes: a fixed width, a long unbroken value in a narrow column, or raw HTML outside mj-text/mj-table. Fix the source and rebuild.';
  const over = (o) => `content is ${o.width} px wide in a ${o.viewport} px viewport${o.offenders.length ? ` (${o.offenders.join('; ')})` : ''}`;

  let page = await session.page(renders.normal, MOBILE);
  try {
    const o = await overflow(page);
    if (o) add('L-02', 'critical', `Horizontal overflow at ${MOBILE} px: ${over(o)}.`, { recommended_fix: fixLayout });
    const layout = await page.evaluate(() => {
      const notStacked = [];
      for (const el of document.querySelectorAll('[class*="mj-column-per-"]')) {
        const pct = Number((/mj-column-per-(\d+)/.exec(el.className) || [])[1]);
        if (!(pct < 100) || !el.parentElement || el.parentElement.tagName !== 'TD') continue;
        const avail = el.parentElement.clientWidth;
        if (avail > 0 && el.getBoundingClientRect().width < avail * 0.9) notStacked.push(pct);
      }
      const targets = [];
      for (const a of document.querySelectorAll('a[href]')) {
        const cs = getComputedStyle(a);
        const r = a.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const onlyImage = a.querySelector('img') && !(a.textContent || '').trim();
        if (cs.display === 'inline' && !onlyImage) continue;
        const box = onlyImage ? a.querySelector('img').getBoundingClientRect() : r;
        const button = cs.display === 'inline-block' && cs.backgroundColor !== 'rgba(0, 0, 0, 0)';
        targets.push({ text: (a.textContent || a.querySelector('img')?.alt || '').trim().slice(0, 30), w: Math.round(box.width), h: Math.round(box.height), button, vw: document.documentElement.clientWidth });
      }
      return { notStacked, targets };
    });
    if (layout.notStacked.length) add('L-02', 'critical', `${layout.notStacked.length} column(s) do not stack at ${MOBILE} px.`, { recommended_fix: 'Use mj-column for columns that must stack; only mj-group keeps columns side by side on purpose.' });
    for (const tg of layout.targets) {
      if (tg.button && (tg.h < 44 || tg.w < 44)) add('A-05', 'warning', `Button "${tg.text}" measures ${tg.w} × ${tg.h} px at ${MOBILE} px; primary actions need at least 44 × 44 px.`, { recommended_fix: 'Button padding comes from the theme; fix the button tokens (design-system-extractor).', owner_skill: 'design-system-extractor' });
      else if (tg.w < 24 || tg.h < 24) add('A-05', 'warning', `Link target "${tg.text}" measures ${tg.w} × ${tg.h} px; no target may be smaller than 24 × 24 px.`, { recommended_fix: 'Enlarge the linked image or use a text link.' });
      if (tg.button && tg.w > tg.vw) add('L-02', 'critical', `Button "${tg.text}" is wider than the viewport at ${MOBILE} px.`, { recommended_fix: 'Shorten the label in the content file (email-copywriter) or let the button wrap.' });
    }
  } finally { await page.close(); }

  page = await session.page(stripStyles(renders.normal), MOBILE);
  try { const o = await overflow(page); if (o) add('L-07', 'critical', `With the <style> blocks removed (Gmail app with non-Google accounts) the layout overflows at ${MOBILE} px: ${over(o)}.`, { recommended_fix: 'Do not rely on <style> for layout: widths must be inline and fluid.' }); } finally { await page.close(); }

  if (renders.adversarial) {
    page = await session.page(renders.adversarial, MOBILE);
    try { const o = await overflow(page); if (o) add('P-07', 'critical', `Very long values break the layout at ${MOBILE} px: ${over(o)}.`, { recommended_fix: 'Put variable output in mj-text or an ek-table cell (they wrap long words); avoid raw fixed-width cells.' }); } finally { await page.close(); }
  }
  if (renders.missing) {
    page = await session.page(renders.missing, MOBILE);
    try { const o = await overflow(page); if (o) add('P-08', 'critical', `With all optional variables absent the layout overflows at ${MOBILE} px: ${over(o)}.`, { recommended_fix: fixLayout }); } finally { await page.close(); }
  }

  page = await session.page(renders.normal, DESKTOP);
  try {
    for (const v of await axe(page)) {
      if (!['serious', 'critical'].includes(v.impact)) continue;
      const where = v.nodes.map((n) => n.html).join(' | ');
      if (v.id === 'color-contrast') add('A-03', 'critical', `axe-core: ${v.count} element(s) fail the contrast minimum (${v.nodes[0]?.summary ?? v.help}).`, { location: where, recommended_fix: 'Colours come from the theme: fix the colour tokens (design-system-extractor), or use the intended class pairing in the source.' });
      else add('A-08', 'warning', `axe-core ${v.id} (${v.impact}): ${v.help} — ${v.count} element(s).`, { location: where, recommended_fix: 'Fix the markup in the source at the element shown.' });
    }
  } finally { await page.close(); }

  page = await session.page(renders.normal, DESKTOP, 'dark');
  try {
    for (const v of await axe(page, ['color-contrast'])) add('D-04', 'warning', `In the emulated dark scheme ${v.count} element(s) fail the contrast minimum (${v.nodes[0]?.summary ?? v.help}).`, { location: v.nodes.map((n) => n.html).join(' | '), recommended_fix: 'The dark palette comes from the email tokens (design-system-extractor). If raw HTML lacks an ek- class, the dark rules cannot reach it: add the class.' });
  } finally { await page.close(); }
}

/**
 * Preview screenshots for one email and language: 390 px and 600 px, light and dark, plus the all-optional-missing
 * render at 390 px. @returns {Promise<string[]>} store-relative paths written
 */
export async function capturePreviews(session, sc, t, renders) {
  const dir = `previews/${t.emailId}`;
  fs.mkdirSync(path.join(sc.root, dir), { recursive: true });
  const shots = [
    [renders.normal, MOBILE, 'light', `${t.lang}-${MOBILE}-light.png`],
    [renders.normal, MOBILE, 'dark', `${t.lang}-${MOBILE}-dark.png`],
    [renders.normal, DESKTOP, 'light', `${t.lang}-${DESKTOP}-light.png`],
    [renders.normal, DESKTOP, 'dark', `${t.lang}-${DESKTOP}-dark.png`],
    [renders.missing, MOBILE, 'light', `${t.lang}-${MOBILE}-light-optional-missing.png`],
  ];
  const wrote = [];
  for (const [html, width, scheme, name] of shots) {
    if (!html) continue;
    const page = await session.page(html, width, scheme);
    try { await page.screenshot({ path: path.join(sc.root, dir, name), fullPage: true, animations: 'disabled' }); wrote.push(`${dir}/${name}`); } finally { await page.close(); }
  }
  return wrote;
}

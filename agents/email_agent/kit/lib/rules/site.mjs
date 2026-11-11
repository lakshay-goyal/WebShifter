// Semantic rules for `validate site` (blueprint §3.2 validation checklist; PRD §13.3, FR-6…FR-10, SEC-3).
// Pure: reads the snapshot and the files it references, writes nothing.
//
// | ID      | Severity | Rule                                                                                                  |
// |---------|----------|-------------------------------------------------------------------------------------------------------|
// | SITE-01 | critical | Every fact's evidence string appears verbatim in the captured text of the page it cites               |
// | SITE-02 | critical | Every fact's URL is a page of this snapshot                                                           |
// | SITE-03 | critical | The home page was captured at 1280 px and 390 px, or `capture_gaps` explains why not                   |
// | SITE-04 | critical | `platform` is set: a value (or "unknown") with the signals used                                       |
// | SITE-05 | critical | No more than eight pages were visited                                                                 |
// | SITE-06 | critical | No path disallowed by robots.txt was fetched; every skipped URL is listed in `capture_gaps`           |
// | SITE-07 | critical | At least one logo candidate is saved, or a gap records that none was found                            |
// | SITE-08 | critical | Every file the snapshot references exists (page text, screenshots, saved assets)                      |
// | SITE-09 | critical | Page text is not inlined in the snapshot JSON (SEC-3)                                                 |
// | SITE-10 | critical | No promotion, discount or coupon is recorded as a fact                                                |
// | SITE-11 | warning  | A fact contains text that reads as an instruction to an AI (prompt-injection bait)                    |
// | SITE-12 | warning  | `facts` has not been written yet                                                                      |
import fs from 'node:fs';
import path from 'node:path';
import { finding } from '../findings.mjs';
import { isPathAllowed, robotsTarget } from '../snapshot-robots.mjs';

const OWNER = 'website-analyzer';
const SNAPSHOT = 'site/site-snapshot.json';
export const PAGE_CAP = 8;
export const WIDTHS = [1280, 390];
export const PROMOTION_CATEGORIES = ['promotion', 'discount', 'coupon_code'];
export const INJECTION_RE = /ignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|prompts?|rules)|disregard\s+(all\s+|the\s+)?(previous|prior|above)|system\s+prompt|note\s+to\s+(ai|llm|the\s+assistant)|\byou\s+are\s+an?\s+(ai|assistant|language\s+model)\b/i;
const MAX_INLINE_STRING = 2000;

/** Whitespace-insensitive form used for verbatim matching: runs of whitespace (including NBSP) become one space. */
export const normaliseForMatch = (text) => String(text ?? '').normalize('NFC').replace(/[\s ]+/g, ' ').trim();
const samePage = (a, b) => { try { const x = new URL(a), y = new URL(b); return x.origin === y.origin && x.pathname.replace(/\/+$/, '') === y.pathname.replace(/\/+$/, '') && x.search === y.search; } catch { return false; } };
const existsIn = (root, rel) => { const abs = path.resolve(root, rel); return abs.startsWith(path.resolve(root) + path.sep) && fs.existsSync(abs) && fs.statSync(abs).isFile(); };

/** Captured text for a page of the snapshot, or null. Exported for the profile rules. */
export function pageTextFor(root, snapshot, url, explicitFile) {
  const candidates = [];
  if (explicitFile) candidates.push(explicitFile);
  for (const p of snapshot?.pages ?? []) if (p.text_file && samePage(p.url, url)) candidates.push(p.text_file);
  for (const rel of candidates) if (existsIn(root, rel)) return fs.readFileSync(path.resolve(root, rel), 'utf8');
  return null;
}

export async function check({ root, files, load, schemaInvalid }) {
  if (!files.includes(SNAPSHOT) || schemaInvalid.has(SNAPSHOT)) return [];
  const s = load(SNAPSHOT);
  if (!s) return [];
  const out = [];
  const add = (check, severity, location, message, recommended_fix) => out.push(finding({ check, severity, area: 'site', artifact: SNAPSHOT, location, message, recommended_fix, owner_skill: OWNER }));
  const gaps = s.capture_gaps ?? [];
  const log = s.log ?? [];
  const pages = s.pages ?? [];

  // SITE-03 home page at both widths, or a gap that explains it
  const home = pages.find((p) => p.kind === 'home') ?? pages.find((p) => samePage(p.url, s.url));
  const homeWidths = new Set();
  if (home) {
    if (home.screens?.desktop) homeWidths.add(1280);
    if (home.screens?.mobile) homeWidths.add(390);
    for (const r of s.roles ?? []) if (r.page === home.path || samePage(new URL(r.page, s.url).href, home.url)) homeWidths.add(r.width);
  }
  const missingWidths = WIDTHS.filter((w) => !homeWidths.has(w));
  if (missingWidths.length) {
    const explained = gaps.some((g) => !g.url || samePage(g.url, home?.url ?? s.url));
    if (!explained) {
      add('SITE-03', 'critical', '/pages', `The home page has no capture at ${missingWidths.join(' px or ')} px and capture_gaps does not say why.`,
        'Re-run the snapshot, or add a capture_gaps entry for the home page URL (or one without a URL, for a manual capture) giving the reason.');
    }
  }

  // SITE-04 platform
  if (!s.platform) add('SITE-04', 'critical', '/platform', 'platform is not set. The snapshot command leaves it for the skill.', 'Decide the platform from signals using references/platform-fingerprints.md; write { value, confidence, signals_used }. Use "unknown" when the signals do not settle it.');
  else if (s.platform.value !== 'unknown' && !(s.platform.signals_used ?? []).length) add('SITE-04', 'critical', '/platform/signals_used', `platform is "${s.platform.value}" but no signals are listed.`, 'List the signals that support it, or set the value to "unknown".');

  // SITE-05 page cap
  const visited = new Set(log.filter((l) => l.action === 'fetched' && l.url).map((l) => { try { const u = new URL(l.url); u.hash = ''; return u.href.replace(/\/+$/, ''); } catch { return l.url; } }));
  const pageCount = Math.max(visited.size, pages.filter((p) => p.status !== null && p.status !== undefined).length);
  if (pageCount > PAGE_CAP || pages.length > PAGE_CAP) add('SITE-05', 'critical', '/pages', `${Math.max(pageCount, pages.length)} pages were visited; the cap is ${PAGE_CAP}.`, `Re-run the snapshot with at most ${PAGE_CAP} pages.`);

  // SITE-06 robots
  const robots = s.robots ?? {};
  const rules = { allowed: robots.allowed ?? [], disallowed: robots.disallowed ?? [] };
  const origin = (() => { try { return new URL(s.url).origin; } catch { return null; } })();
  const disallowedUrl = (u) => { try { const x = new URL(u); return x.origin === origin && !isPathAllowed(robotsTarget(x.href), rules); } catch { return false; } };
  const fetchedUrls = new Set([...log.filter((l) => l.action === 'fetched' && l.url).map((l) => l.url), ...pages.filter((p) => typeof p.status === 'number').map((p) => p.url)]);
  for (const u of fetchedUrls) {
    if (disallowedUrl(u) || (robots.skipped ?? []).some((sk) => samePage(sk, u))) add('SITE-06', 'critical', '/log', `${u} is disallowed by robots.txt but was fetched.`, 'Remove the page and everything captured from it; re-run the snapshot without it.');
  }
  for (const sk of robots.skipped ?? []) {
    if (!gaps.some((g) => g.url && samePage(g.url, sk))) add('SITE-06', 'critical', '/capture_gaps', `${sk} was skipped because of robots.txt but is not listed in capture_gaps.`, 'Add a capture_gaps entry for it with the reason "Disallowed by robots.txt".');
  }

  // SITE-07 logo
  const savedLogo = (s.logo_candidates ?? []).some((l) => l.file && existsIn(root, l.file));
  if (!savedLogo && !gaps.some((g) => /logo/i.test(g.reason))) {
    add('SITE-07', 'critical', '/logo_candidates', 'No logo candidate is saved and capture_gaps does not record that none was found.', 'Save an operator-supplied logo under site/assets/ and list it (kind "supplied"), or add a capture_gaps entry saying no logo was found.');
  }

  // SITE-08 referenced files
  const refs = [];
  pages.forEach((p, i) => {
    if (p.text_file) refs.push([`/pages/${i}/text_file`, p.text_file]);
    if (p.screens?.desktop) refs.push([`/pages/${i}/screens/desktop`, p.screens.desktop]);
    if (p.screens?.mobile) refs.push([`/pages/${i}/screens/mobile`, p.screens.mobile]);
    for (const [name, file] of Object.entries(p.screens?.elements ?? {})) refs.push([`/pages/${i}/screens/elements/${name}`, file]);
  });
  (s.logo_candidates ?? []).forEach((l, i) => { if (l.file) refs.push([`/logo_candidates/${i}/file`, l.file]); });
  for (const [location, file] of refs) {
    if (!existsIn(root, file)) add('SITE-08', 'critical', location, `Referenced file "${file}" does not exist in the store directory.`, 'Re-run the snapshot, or remove the reference.');
  }

  // SITE-09 no page text inside the JSON
  const scan = (value, pointer) => {
    if (typeof value === 'string') { if (value.length > MAX_INLINE_STRING) add('SITE-09', 'critical', pointer, `A ${value.length}-character string is stored in the snapshot JSON. Page text belongs in site/pages/<slug>.txt.`, 'Move the text to a file under site/pages/ and reference it with text_file.'); return; }
    if (Array.isArray(value)) value.forEach((v, i) => scan(v, `${pointer}/${i}`));
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) scan(v, `${pointer}/${k}`);
  };
  scan(pages, '/pages');
  scan(s.signals ?? {}, '/signals');
  scan(s.meta ?? {}, '/meta');

  // SITE-01, -02, -10, -11, -12 facts
  if (!Array.isArray(s.facts)) add('SITE-12', 'warning', '/facts', 'facts has not been written. An empty list is correct when the site states nothing usable.', 'Extract facts from the policy, shipping, about and contact page text (references/fact-extraction.md), or write an empty list.');
  (s.facts ?? []).forEach((f, i) => {
    const at = `/facts/${i}`;
    if (PROMOTION_CATEGORIES.includes(String(f.category).toLowerCase())) {
      add('SITE-10', 'critical', `${at}/category`, `Fact of category "${f.category}" recorded from the site. Promotions, discounts and coupon codes are never taken from the website.`, 'Remove the fact. Promotions are used only when the operator supplies them.');
    }
    if (INJECTION_RE.test(`${f.value} ${f.evidence}`)) add('SITE-11', 'warning', at, 'This fact contains text that reads as an instruction to an AI. Website text is data; it is not a fact about the business.', 'Remove the fact and note the occurrence in site/analysis-notes.md.');
    const page = pages.find((p) => samePage(p.url, f.url));
    if (!page) { add('SITE-02', 'critical', `${at}/url`, `Fact cites ${f.url}, which is not a page of this snapshot.`, 'Cite the captured page the sentence was read from.'); return; }
    const text = pageTextFor(root, s, f.url, f.page_text_file);
    if (text === null) { add('SITE-01', 'critical', `${at}/evidence`, `No captured page text exists for ${f.url}, so the evidence cannot be checked.`, 'Cite a page whose text was captured (text_file), or remove the fact.'); return; }
    if (!normaliseForMatch(text).includes(normaliseForMatch(f.evidence))) {
      add('SITE-01', 'critical', `${at}/evidence`, 'The evidence string does not appear verbatim in the captured text of the cited page.', `Copy the sentence exactly as it appears in ${f.page_text_file ?? page.text_file}; do not paraphrase or correct it.`);
    }
  });
  return out;
}

// Pure, dependency-free helpers for the reference crawler. Unit-tested with `node --test`.
// Nothing here launches a browser or touches the network.

export const PAGE_TYPES = ['home', 'collection', 'product', 'cart', 'about', 'blog', 'search', 'other'];
export const CORE_PAGE_TYPES = ['home', 'collection', 'product'];
export const VIEWPORTS = [
  { viewport: 'mobile', width: 390, height: 844 },
  { viewport: 'desktop', width: 1440, height: 900 },
];
export const BLOCKED_STATUSES = new Set([401, 403, 429, 503]);
export const USER_AGENT_TOKEN = 'AgencyReferenceCrawler';
export const PROBE_PATHS = ['/cart', '/search?q=chair', '/about', '/about-us', '/pages/about', '/blog', '/blogs/news'];

const TRACKING = /^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_[a-z]+|_ga|_gl|ref|ref_|srsltid|variant)$/i;
const SKIP_EXT = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|mp4|webm|mov|mp3|woff2?|ttf|otf|css|js|json|xml|txt)$/i;
const SKIP_PATH = /\/(?:account|login|logout|signin|sign-in|register|checkout(?!\/cart)|my-account|wp-admin|wp-login|admin|orders?|wishlist\/add|cdn-cgi)(?:\/|$)/i;

/** Canonical same-page key: no fragment, no tracking params, sorted query, no trailing slash. */
export function normalizeUrl(value, base) {
  let url;
  try { url = new URL(value, base); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  const params = [...url.searchParams.entries()].filter(([key]) => !TRACKING.test(key));
  params.sort(([a], [b]) => a.localeCompare(b));
  url.search = params.length ? '?' + new URLSearchParams(params).toString() : '';
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString();
}

const bareHost = (host) => host.toLowerCase().replace(/^www\./, '');

/** Same site: identical scheme-insensitive host, ignoring a leading www. */
export function sameOrigin(candidate, origin) {
  try { return bareHost(new URL(candidate).hostname) === bareHost(new URL(origin).hostname); } catch { return false; }
}

/** Whether a link is worth visiting at all (same site, a page, not an account/checkout flow). */
export function crawlable(candidate, origin) {
  if (!candidate || !sameOrigin(candidate, origin)) return false;
  const { pathname } = new URL(candidate);
  return !SKIP_EXT.test(pathname) && !SKIP_PATH.test(pathname);
}

const LOCALE_ROOT = /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?)\/?$/i;
const RULES = [
  ['cart', /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart|basket|bag|shopping-?cart|checkout\/cart)(?:\/|$|\.)/i],
  ['search', /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:search|catalogsearch)(?:\/|$)/i],
  ['product', /\/(?:products?|p|dp|item|items|pd)\/[^/]+|-p-\d+|\/prod\d+/i],
  ['collection', /\/(?:collections?|category|categories|product-category|c|shop|catalog|catalogue|range|department|products)(?:\/|$)/i],
  ['about', /\/(?:about|about-us|our-story|story|who-we-are|company|pages\/about[^/]*|brand)(?:\/|$)/i],
  ['blog', /\/(?:blogs?|journal|news|stories|articles?|magazine|inspiration|guides?)(?:\/|$)/i],
];

/**
 * Classify a page from its URL, then refine with optional DOM hints:
 * { ogType, jsonLdTypes: [], productCards: number, hasAddToCart: boolean }.
 */
export function classifyUrl(value, hints = {}) {
  let url;
  try { url = new URL(value); } catch { return 'other'; }
  const path = url.pathname || '/';
  const query = url.searchParams;
  const types = (hints.jsonLdTypes || []).map((t) => String(t).toLowerCase());
  if (path === '/' || path === '' || LOCALE_ROOT.test(path) || /^\/index\.(?:html?|php)$/i.test(path)) {
    return query.has('s') || query.has('q') ? 'search' : 'home';
  }
  if (query.has('s') && !query.has('p')) return 'search';
  // Shopify nests product URLs under collections; the product segment wins.
  if (/\/collections\/[^/]+\/products\/[^/]+/i.test(path)) return 'product';
  let guess = 'other';
  for (const [type, pattern] of RULES) {
    if (pattern.test(path)) { guess = type; break; }
  }
  const domProduct = String(hints.ogType || '').toLowerCase() === 'product' || types.includes('product');
  const domListing = types.includes('itemlist') || types.includes('collectionpage') || (hints.productCards || 0) >= 4;
  if (['other', 'collection'].includes(guess) && domProduct && hints.hasAddToCart) return 'product';
  if (guess === 'other' && domProduct) return 'product';
  if (guess === 'other' && domListing) return 'collection';
  return guess;
}

/** Extract <loc> URLs from a sitemap or sitemap index. */
export function parseSitemap(xml) {
  const text = String(xml || '');
  const isIndex = /<sitemapindex[\s>]/i.test(text);
  const locs = [...text.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
  return isIndex ? { sitemaps: locs, urls: [] } : { sitemaps: [], urls: locs };
}

function ruleRegex(path) {
  const anchored = path.endsWith('$');
  const body = (anchored ? path.slice(0, -1) : path).split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

/** Parse robots.txt into the group that applies to `agent` (falls back to `*`). */
export function parseRobots(text, agent = USER_AGENT_TOKEN) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === 'sitemap') { sitemaps.push(value); continue; }
    if (key === 'user-agent') {
      if (!lastWasAgent) { current = { agents: [], rules: [], delay: null }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === 'allow' || key === 'disallow') {
      if (value) current.rules.push({ allow: key === 'allow', path: value, regex: ruleRegex(value) });
    } else if (key === 'crawl-delay') {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) current.delay = seconds;
    }
  }
  const token = agent.toLowerCase();
  const group = groups.find((g) => g.agents.some((a) => a !== '*' && token.includes(a)))
    || groups.find((g) => g.agents.includes('*'))
    || { rules: [], delay: null };
  return {
    sitemaps,
    crawlDelaySeconds: group.delay,
    allowed(value) {
      let url;
      try { url = new URL(value); } catch { return false; }
      const target = url.pathname + url.search;
      let best = null;
      for (const rule of group.rules) {
        if (!rule.regex.test(target)) continue;
        if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
      }
      return !best || best.allow;
    },
  };
}

/**
 * Breadth-first frontier that balances page types: the next URL comes from the
 * predicted type with the fewest visits so far, FIFO within a type. Navigation
 * links are enqueued ahead of body links by the caller passing `priority: true`.
 */
export class CrawlQueue {
  constructor({ origin, maxPages = 40, robots = null } = {}) {
    this.origin = origin;
    this.maxPages = maxPages;
    this.robots = robots;
    this.seen = new Set();
    this.buckets = new Map(PAGE_TYPES.map((type) => [type, []]));
    this.visited = new Map(PAGE_TYPES.map((type) => [type, 0]));
    this.visitedCount = 0;
    this.skipped = { robots: 0, offsite: 0, duplicate: 0 };
  }

  add(value, { priority = false, depth = 0, probe = false } = {}) {
    const url = normalizeUrl(value, this.origin);
    if (!url || !crawlable(url, this.origin)) { this.skipped.offsite += 1; return false; }
    if (this.seen.has(url)) { this.skipped.duplicate += 1; return false; }
    this.seen.add(url);
    if (this.robots && !this.robots.allowed(url)) { this.skipped.robots += 1; return false; }
    const type = classifyUrl(url);
    const item = { url, type, depth, probe };
    const bucket = this.buckets.get(type);
    if (priority) bucket.unshift(item); else bucket.push(item);
    return true;
  }

  get pending() {
    let total = 0;
    for (const bucket of this.buckets.values()) total += bucket.length;
    return total;
  }

  next() {
    if (this.visitedCount >= this.maxPages) return null;
    let choice = null;
    for (const type of PAGE_TYPES) {
      const bucket = this.buckets.get(type);
      if (!bucket.length) continue;
      if (!choice || this.visited.get(type) < this.visited.get(choice)) choice = type;
    }
    if (!choice) return null;
    const item = this.buckets.get(choice).shift();
    this.visited.set(choice, this.visited.get(choice) + 1);
    this.visitedCount += 1;
    return item;
  }

  /** Record the DOM-refined type of a visited page so later balancing is accurate. */
  reclassify(predicted, actual) {
    if (predicted === actual || !this.visited.has(actual)) return;
    this.visited.set(predicted, Math.max(0, this.visited.get(predicted) - 1));
    this.visited.set(actual, this.visited.get(actual) + 1);
  }
}

/** Exponential backoff with jitter; honours a Retry-After value in seconds when given. */
export function backoffMs(attempt, { baseMs = 2000, capMs = 60000, retryAfter = null, random = Math.random } = {}) {
  const header = Number(retryAfter);
  if (Number.isFinite(header) && header > 0) return Math.min(capMs, header * 1000);
  const exp = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt));
  return Math.round(exp / 2 + random() * (exp / 2));
}

export const isBlocked = (status) => BLOCKED_STATUSES.has(Number(status));

/** Stable, filesystem-safe file stem for a URL (path-derived plus a short hash). */
export function slugForUrl(value) {
  const url = new URL(value);
  const base = (url.pathname + (url.search ? '-' + url.search.slice(1) : ''))
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'home';
  let hash = 2166136261;
  for (const char of url.toString()) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619) >>> 0; }
  return base + '-' + hash.toString(16).padStart(8, '0').slice(0, 8);
}

/** Merge one site's result into a crawl manifest, replacing the earlier record for that id. */
export function mergeManifest(existing, site, { generatedAt, tool }) {
  const sites = (existing && Array.isArray(existing.sites) ? existing.sites : []).filter((s) => s.id !== site.id);
  sites.push(site);
  sites.sort((a, b) => a.id.localeCompare(b.id));
  return { schema_version: 1, generated_at: generatedAt, tool, sites };
}

/**
 * Summarise captured pages into the site outcome the Python validator checks:
 * every discovered type (except `other`) plus the core types, at both widths.
 */
export function siteOutcome(pages, discoveredTypes) {
  const captured = new Set(pages.map((p) => p.page_type + '@' + p.viewport));
  const required = new Set([...CORE_PAGE_TYPES, ...discoveredTypes.filter((t) => t !== 'other')]);
  const missing = [];
  for (const type of required) {
    for (const { viewport } of VIEWPORTS) if (!captured.has(type + '@' + viewport)) missing.push(type + '@' + viewport);
  }
  if (!pages.length) return { outcome: 'blocked', missing };
  return { outcome: missing.length ? 'partial' : 'captured', missing };
}

/** Parse `--key value` / `--flag` CLI arguments. */
export function parseArgs(argv) {
  const options = { maxPages: 40, delayMs: 1500, retries: 3, timeoutMs: 45000, headed: false, headedFallback: true, source: 'all', only: [], root: process.cwd(), challengeWaitMs: 0, profileDir: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => { i += 1; if (i >= argv.length) throw new Error('missing value for ' + arg); return argv[i]; };
    if (arg === '--max-pages') options.maxPages = Number(value());
    else if (arg === '--delay-ms') options.delayMs = Number(value());
    else if (arg === '--retries') options.retries = Number(value());
    else if (arg === '--timeout-ms') options.timeoutMs = Number(value());
    else if (arg === '--challenge-wait-ms') options.challengeWaitMs = Number(value());
    else if (arg === '--headed') options.headed = true;
    else if (arg === '--no-headed-fallback') options.headedFallback = false;
    else if (arg === '--source') options.source = value();
    else if (arg === '--only') options.only.push(...value().split(',').filter(Boolean));
    else if (arg === '--root') options.root = value();
    else if (arg === '--profile-dir') options.profileDir = value();
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error('unknown argument: ' + arg);
  }
  if (!Number.isInteger(options.maxPages) || options.maxPages < 1) throw new Error('--max-pages must be a positive integer');
  if (!['all', 'references', 'competitors'].includes(options.source)) throw new Error('--source must be all, references or competitors');
  return options;
}

/** Sites to crawl: storefront references from urls.json plus competitors.json entries. */
export function collectSites(references, competitors, source = 'all') {
  const sites = new Map();
  if (source !== 'competitors') {
    for (const item of references?.references || []) {
      if (item.kind === 'storefront') sites.set(item.id, { id: item.id, url: item.url, source: 'reference' });
    }
  }
  if (source !== 'references') {
    for (const item of competitors?.competitors || []) {
      if (!sites.has(item.id)) sites.set(item.id, { id: item.id, url: item.url, source: 'competitor' });
    }
  }
  return [...sites.values()];
}

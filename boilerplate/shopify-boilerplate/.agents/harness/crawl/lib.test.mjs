// Run: node --test .agents/harness/crawl/   (no Playwright or network needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CrawlQueue, backoffMs, classifyUrl, collectSites, crawlable, isBlocked, mergeManifest,
  normalizeUrl, parseArgs, parseRobots, parseSitemap, sameOrigin, siteOutcome, slugForUrl,
} from './lib.mjs';

test('normalizeUrl strips fragments, tracking params and trailing slashes', () => {
  assert.equal(normalizeUrl('https://Shop.example.com/collections/chairs/?utm_source=x&b=2&a=1#top'), 'https://shop.example.com/collections/chairs?a=1&b=2');
  assert.equal(normalizeUrl('/products/x', 'https://example.com/a'), 'https://example.com/products/x');
  assert.equal(normalizeUrl('mailto:hi@example.com'), null);
  assert.equal(normalizeUrl('https://user:pw@example.com/'), null);
});

test('same-origin and crawlable filters', () => {
  assert.ok(sameOrigin('https://www.example.com/a', 'https://example.com'));
  assert.ok(!sameOrigin('https://cdn.other.com/a', 'https://example.com'));
  assert.ok(crawlable('https://example.com/collections/all', 'https://example.com'));
  assert.ok(!crawlable('https://example.com/account/login', 'https://example.com'));
  assert.ok(!crawlable('https://example.com/checkout', 'https://example.com'));
  assert.ok(!crawlable('https://example.com/image.jpg', 'https://example.com'));
});

test('classifyUrl recognises common page types', () => {
  const cases = {
    'https://example.com/': 'home',
    'https://example.com/en-in': 'home',
    'https://example.com/collections/office-chairs': 'collection',
    'https://example.com/product-category/chairs': 'collection',
    'https://example.com/products': 'collection',
    'https://example.com/products/ergo-chair': 'product',
    'https://example.com/collections/chairs/products/ergo-chair': 'product',
    'https://example.com/product/ergo-chair': 'product',
    'https://example.com/cart': 'cart',
    'https://example.com/search?q=chair': 'search',
    'https://example.com/?s=chair': 'search',
    'https://example.com/pages/about-us': 'about',
    'https://example.com/about': 'about',
    'https://example.com/blogs/news/ergonomics': 'blog',
    'https://example.com/journal': 'blog',
    'https://example.com/pages/contact': 'other',
  };
  for (const [url, type] of Object.entries(cases)) assert.equal(classifyUrl(url), type, url);
});

test('classifyUrl refines with DOM hints', () => {
  assert.equal(classifyUrl('https://example.com/ergo-chair-mesh', { ogType: 'product' }), 'product');
  assert.equal(classifyUrl('https://example.com/office', { productCards: 12 }), 'collection');
  assert.equal(classifyUrl('https://example.com/shop/ergo', { jsonLdTypes: ['Product'], hasAddToCart: true }), 'product');
});

test('parseSitemap handles url sets, indexes and CDATA', () => {
  const index = parseSitemap('<sitemapindex><sitemap><loc>https://e.com/sitemap_products_1.xml</loc></sitemap></sitemapindex>');
  assert.deepEqual(index, { sitemaps: ['https://e.com/sitemap_products_1.xml'], urls: [] });
  const set = parseSitemap('<urlset><url><loc><![CDATA[https://e.com/a?x=1&amp;y=2]]></loc></url><url><loc> https://e.com/b </loc></url></urlset>');
  assert.deepEqual(set.urls, ['https://e.com/a?x=1&y=2', 'https://e.com/b']);
});

test('parseRobots applies longest match, wildcards, agent groups and crawl delay', () => {
  const robots = parseRobots(`User-agent: *\nDisallow: /cart\nDisallow: /*?sort=\nAllow: /cart/view$\nCrawl-delay: 4\nSitemap: https://e.com/sm.xml\n\nUser-agent: OtherBot\nDisallow: /`);
  assert.equal(robots.crawlDelaySeconds, 4);
  assert.deepEqual(robots.sitemaps, ['https://e.com/sm.xml']);
  assert.ok(!robots.allowed('https://e.com/cart'));
  assert.ok(robots.allowed('https://e.com/cart/view'));
  assert.ok(!robots.allowed('https://e.com/collections/a?sort=price'));
  assert.ok(robots.allowed('https://e.com/collections/a'));
  const specific = parseRobots('User-agent: agencyreferencecrawler\nDisallow: /private\n\nUser-agent: *\nDisallow: /');
  assert.ok(specific.allowed('https://e.com/products/a'));
  assert.ok(!specific.allowed('https://e.com/private/a'));
  assert.ok(parseRobots('').allowed('https://e.com/anything'));
});

test('CrawlQueue dedupes, obeys robots, stays same-origin and balances page types', () => {
  const robots = parseRobots('User-agent: *\nDisallow: /blogs');
  const queue = new CrawlQueue({ origin: 'https://e.com', maxPages: 5, robots });
  assert.ok(queue.add('https://e.com/'));
  assert.ok(!queue.add('https://e.com/#hero'));
  assert.ok(!queue.add('https://other.com/products/a'));
  assert.ok(!queue.add('https://e.com/blogs/news'));
  for (const n of [1, 2, 3, 4]) queue.add('https://e.com/products/p' + n);
  queue.add('https://e.com/collections/all');
  queue.add('https://e.com/cart');
  const order = [];
  for (let item = queue.next(); item; item = queue.next()) order.push(item.type);
  assert.equal(order.length, 5);
  assert.deepEqual(new Set(order), new Set(['home', 'collection', 'product', 'cart']));
  assert.equal(queue.skipped.robots, 1);
});

test('backoff grows, is capped and honours Retry-After', () => {
  const fixed = () => 1;
  assert.equal(backoffMs(0, { random: fixed }), 2000);
  assert.equal(backoffMs(3, { random: fixed }), 16000);
  assert.equal(backoffMs(10, { random: fixed }), 60000);
  assert.equal(backoffMs(0, { retryAfter: '7' }), 7000);
  assert.ok(isBlocked(403) && isBlocked(429) && !isBlocked(200) && !isBlocked(404));
});

test('slugForUrl is stable and filesystem-safe', () => {
  const a = slugForUrl('https://e.com/Products/Ergo Chair?x=1');
  assert.match(a, /^[a-z0-9-]+$/);
  assert.equal(a, slugForUrl('https://e.com/Products/Ergo Chair?x=1'));
  assert.notEqual(a, slugForUrl('https://e.com/Products/Ergo Chair?x=2'));
});

test('siteOutcome requires discovered and core types at both widths', () => {
  const page = (page_type, viewport) => ({ page_type, viewport });
  const full = ['home', 'collection', 'product', 'cart'].flatMap((t) => [page(t, 'mobile'), page(t, 'desktop')]);
  assert.equal(siteOutcome(full, ['home', 'collection', 'product', 'cart', 'other']).outcome, 'captured');
  const partial = siteOutcome(full.slice(0, -1), ['cart']);
  assert.equal(partial.outcome, 'partial');
  assert.deepEqual(partial.missing, ['cart@desktop']);
  assert.equal(siteOutcome([], ['home']).outcome, 'blocked');
  assert.deepEqual(siteOutcome(full, ['about']).missing, ['about@mobile', 'about@desktop']);
});

test('mergeManifest replaces a site by id and keeps others', () => {
  const first = mergeManifest(null, { id: 'b', outcome: 'blocked' }, { generatedAt: 't1', tool: 'x' });
  const second = mergeManifest(first, { id: 'a', outcome: 'captured' }, { generatedAt: 't2', tool: 'x' });
  const third = mergeManifest(second, { id: 'b', outcome: 'captured' }, { generatedAt: 't3', tool: 'x' });
  assert.deepEqual(third.sites.map((s) => [s.id, s.outcome]), [['a', 'captured'], ['b', 'captured']]);
  assert.equal(third.schema_version, 1);
});

test('parseArgs defaults and validation', () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.maxPages, 40);
  assert.equal(defaults.headed, false);
  assert.equal(defaults.headedFallback, true);
  const custom = parseArgs(['--max-pages', '60', '--headed', '--only', 'a,b', '--source', 'competitors']);
  assert.deepEqual([custom.maxPages, custom.headed, custom.only, custom.source], [60, true, ['a', 'b'], 'competitors']);
  assert.throws(() => parseArgs(['--max-pages', '0']));
  assert.throws(() => parseArgs(['--bogus']));
});

test('collectSites merges storefront references and competitors without duplicates', () => {
  const references = { references: [{ id: 'a', url: 'https://a.com/', kind: 'storefront' }, { id: 'paper', url: 'https://b.com/', kind: 'benchmark' }] };
  const competitors = { competitors: [{ id: 'a', url: 'https://a.com/' }, { id: 'c', url: 'https://c.com/' }] };
  assert.deepEqual(collectSites(references, competitors).map((s) => [s.id, s.source]), [['a', 'reference'], ['c', 'competitor']]);
  assert.deepEqual(collectSites(references, competitors, 'competitors').map((s) => s.id), ['a', 'c']);
});

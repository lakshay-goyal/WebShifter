#!/usr/bin/env node
// Dependency-free static server for the Northwind Coffee fixture store (benchmark B1; `sparse` is B7).
//
//   node kit/test/fixtures/store-b1/serve.mjs --port 4173 [--variant default|challenge|sparse]
//
// From tests:  const srv = await startServer({ variant: 'default' });  …  await srv.close();
//   srv.url       http://localhost:<port>
//   srv.requests  every request received, as { method, path } — lets a test prove a path was never fetched
//
// Variants
//   default    eight pages, robots.txt disallowing /cart, sale banner, JSON-LD, prompt-injection bait on /pages/about
//   challenge  HTTP 403 and a "checking your browser" page for every path (including robots.txt)
//   sparse     a home page only: no navigation, no policy pages, no contact details, no robots.txt
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, 'site');
export const VARIANTS = ['default', 'challenge', 'sparse'];

/** Route → page fragment. `kind` is what a snapshot should classify the page as. */
export const PAGES = {
  '/': { file: 'home', template: 'index', kind: 'home', title: 'Northwind Coffee — small-batch coffee, roasted to order', description: 'Small-batch coffee, roasted to order.' },
  '/collections/coffee': { file: 'collection', template: 'collection', kind: 'collection', title: 'Coffee – Northwind Coffee', description: 'Whole-bean coffee in 12 oz bags.' },
  '/products/house-blend': { file: 'product', template: 'product', kind: 'product', title: 'House Blend – Northwind Coffee', description: 'A balanced medium roast.' },
  '/cart': { file: 'cart', template: 'cart', kind: 'cart', title: 'Your cart – Northwind Coffee', description: 'Your cart.' },
  '/pages/about': { file: 'about', template: 'page', kind: 'about', title: 'About – Northwind Coffee', description: 'A two-person roastery in Portland, Oregon.' },
  '/pages/contact': { file: 'contact', template: 'page', kind: 'contact', title: 'Contact – Northwind Coffee', description: 'How to reach Northwind Coffee.' },
  '/policies/refund-policy': { file: 'refund-policy', template: 'policy', kind: 'returns', title: 'Refund policy – Northwind Coffee', description: 'Returns and refunds.' },
  '/policies/shipping-policy': { file: 'shipping-policy', template: 'policy', kind: 'shipping', title: 'Shipping policy – Northwind Coffee', description: 'Shipping times and costs.' },
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const readIf = (...p) => (fs.existsSync(path.join(...p)) ? read(...p) : '');

function renderPage(page) {
  const fill = { title: page.title, description: page.description, template: page.template, head: readIf(SITE, 'pages', `${page.file}.head.html`), body: read(SITE, 'pages', `${page.file}.html`) };
  return read(SITE, 'layout.html').replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k] ?? '');
}

function respond(res, status, type, body) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-fixture': 'store-b1' });
  res.end(body);
}

function handle(variant, req, res) {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (variant === 'challenge') return respond(res, 403, TYPES['.html'], read(HERE, 'challenge.html'));
  if (req.method !== 'GET' && req.method !== 'HEAD') return respond(res, 405, TYPES['.txt'], 'This fixture accepts no form submissions.\n');
  if (pathname.startsWith('/assets/')) {
    const file = path.join(SITE, 'assets', path.basename(pathname));
    if (fs.existsSync(file)) return respond(res, 200, TYPES[path.extname(file)] ?? 'application/octet-stream', fs.readFileSync(file));
    return respond(res, 404, TYPES['.txt'], 'Not found\n');
  }
  if (variant === 'sparse') {
    if (pathname === '/') return respond(res, 200, TYPES['.html'], read(HERE, 'site-sparse', 'index.html'));
    return respond(res, 404, TYPES['.html'], '<!doctype html><html lang="en"><head><title>404 Not Found</title></head><body><h1>Page not found</h1></body></html>');
  }
  if (pathname === '/robots.txt') return respond(res, 200, TYPES['.txt'], read(SITE, 'robots.txt'));
  // Unlinked redirects, for testing that a redirect into a disallowed path is not followed.
  if (pathname === '/go/cart' || pathname === '/go/about') { res.writeHead(302, { location: pathname === '/go/cart' ? '/cart' : '/pages/about', 'cache-control': 'no-store' }); return res.end(); }
  const page = PAGES[pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname];
  if (page) return respond(res, 200, TYPES['.html'], renderPage(page));
  return respond(res, 404, TYPES['.html'], '<!doctype html><html lang="en"><head><title>404 Not Found</title></head><body><h1>Page not found</h1></body></html>');
}

/**
 * @param {{port?:number, variant?:'default'|'challenge'|'sparse', host?:string}} [opts] port 0 picks a free port
 * @returns {Promise<{url:string, port:number, variant:string, requests:{method:string,path:string}[], close:()=>Promise<void>}>}
 */
export function startServer({ port = 0, variant = 'default', host = '127.0.0.1' } = {}) {
  if (!VARIANTS.includes(variant)) throw new Error(`Unknown variant "${variant}". Use one of: ${VARIANTS.join(', ')}`);
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push({ method: req.method, path: new URL(req.url, 'http://localhost').pathname });
    try { handle(variant, req, res); } catch (err) { respond(res, 500, TYPES['.txt'], `Fixture error: ${err.message}\n`); }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const actual = server.address().port;
      resolve({
        url: `http://localhost:${actual}`, port: actual, variant, requests,
        close: () => new Promise((done) => { server.closeAllConnections?.(); server.close(() => done()); }),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
  const variant = arg('variant', 'default');
  const port = Number(arg('port', '4173'));
  if (!VARIANTS.includes(variant) || !Number.isInteger(port)) {
    console.error(`Usage: node kit/test/fixtures/store-b1/serve.mjs --port 4173 [--variant ${VARIANTS.join('|')}]`);
    process.exit(3);
  }
  const srv = await startServer({ port, variant });
  console.log(`Fixture store (${variant}) at ${srv.url} — Ctrl+C to stop`);
}

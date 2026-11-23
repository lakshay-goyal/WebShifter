// Static link and image checks for compiled templates (rules K-03 and I-06, PRD §20.4 and §20.7). Needs network access:
// each distinct static URL found in templates/*/*/email.html is requested once (HEAD, then GET when HEAD fails or gives
// no size). Placeholder URLs, mailto: and tel: are never requested, and nothing else is.
import fs from 'node:fs';
import path from 'node:path';
import { globStore } from './paths.mjs';
import { finding } from './findings.mjs';

export const TIMEOUT_MS = 10_000;
export const CONCURRENCY = 4;
export const USER_AGENT = 'Mozilla/5.0 (compatible; email-kit-link-check/1.0)';
export const TOTAL_IMAGE_LIMIT = 1024 * 1024; // I-06: warning above 1 MB per email
export const GIF_LIMIT = 500 * 1024; // I-06: a single GIF of more than 500 KB
const OWNER = 'email-template-builder';

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#38;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** Whether a URL is a static, requestable http(s) URL. */
export function isStatic(url) {
  if (!url || url.includes('{{') || url.includes('{%')) return false;
  if (/^(mailto|tel):/i.test(url)) return false;
  return /^https?:\/\//i.test(url);
}

function attrValues(html, tag, attr) {
  const re = new RegExp(`<${tag}\\b[^>]*?\\s${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'gi');
  const out = [];
  for (const m of html.matchAll(re)) out.push(decode(m[1] ?? m[2] ?? ''));
  return out;
}

/** Static link and image URLs of every compiled template. @returns {{artifact:string, links:string[], images:string[]}[]} */
export function collectUrls(root) {
  return globStore(root, 'templates/*/*/email.html').sort().map((rel) => {
    const html = fs.readFileSync(path.join(root, rel), 'utf8');
    const uniq = (xs) => [...new Set(xs.filter(isStatic))].sort();
    return { artifact: rel, links: uniq(attrValues(html, 'a', 'href')), images: uniq(attrValues(html, 'img', 'src')) };
  });
}

/**
 * Request one URL. HEAD first; GET when HEAD is refused or (for images) gives no size.
 * @returns {Promise<{url:string, ok:boolean, status:number|null, bytes:number|null, type:string, error:string|null}>}
 */
export async function probe(url, { wantSize = false } = {}) {
  const request = (method) => fetch(url, { method, redirect: 'follow', headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const sizeOf = (res) => {
    const n = Number.parseInt(res.headers.get('content-length') ?? '', 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  try {
    let res = await request('HEAD');
    let bytes = sizeOf(res);
    const good = (r) => r.status >= 200 && r.status < 400;
    if (!good(res) || (wantSize && bytes === null)) {
      res = await request('GET');
      if (wantSize && good(res)) {
        bytes = sizeOf(res);
        const body = new Uint8Array(await res.arrayBuffer());
        if (bytes === null) bytes = body.byteLength;
      } else {
        await res.body?.cancel();
        bytes = good(res) ? sizeOf(res) : null;
      }
    }
    return { url, ok: good(res), status: res.status, bytes, type: (res.headers.get('content-type') ?? '').toLowerCase(), error: null };
  } catch (err) {
    const cause = err?.cause?.code ?? err?.cause?.name ?? err?.name ?? 'error';
    return { url, ok: false, status: null, bytes: null, type: '', error: `${cause}: ${err?.cause?.message ?? err?.message ?? ''}`.slice(0, 200) };
  }
}

/** Probe every URL, at most CONCURRENCY at a time. @returns {Promise<Map<string, object>>} */
export async function probeAll(urls, imageUrls = new Set()) {
  const results = new Map();
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const url = queue.shift();
      results.set(url, await probe(url, { wantSize: imageUrls.has(url) }));
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  return results;
}

const kb = (n) => `${Math.round(n / 1024)} KB`;
const why = (r) => (r.status !== null ? `HTTP ${r.status}` : r.error);
const isGif = (url, r) => r.type.startsWith('image/gif') || /\.gif(?:$|[?#])/i.test(url);

/** K-03 and I-06 findings for the collected URLs and their probe results. */
export function linkFindings(emails, results) {
  const findings = [];
  for (const { artifact, links, images } of emails) {
    for (const url of links) {
      const r = results.get(url);
      if (r.ok) continue;
      findings.push(finding({
        check: 'K-03', severity: 'warning', area: 'template', artifact, location: url,
        message: `Static link does not resolve to 2xx or 3xx (${why(r)}).`,
        recommended_fix: 'Correct the URL in the content or the business profile, rebuild the template, then re-run: node kit/cli.mjs links check',
        owner_skill: OWNER,
      }));
    }
    if (!images.length) continue;
    let total = 0, known = 0;
    for (const url of images) {
      const r = results.get(url);
      if (!r.ok) {
        findings.push(finding({
          check: 'I-06', severity: 'warning', area: 'template', artifact, location: url,
          message: `Image does not resolve (${why(r)}); its weight is not recorded.`,
          recommended_fix: 'Host the image at a public HTTPS URL and rebuild the template.', owner_skill: OWNER,
        }));
        continue;
      }
      total += r.bytes ?? 0;
      known += 1;
      if (isGif(url, r) && (r.bytes ?? 0) > GIF_LIMIT) {
        findings.push(finding({
          check: 'I-06', severity: 'warning', area: 'template', artifact, location: url,
          message: `GIF of ${kb(r.bytes)} exceeds the 500 KB limit for a single animated GIF.`,
          recommended_fix: 'Reduce frames, dimensions or colours, or use a static image.', owner_skill: OWNER,
        }));
      }
    }
    const over = total > TOTAL_IMAGE_LIMIT;
    findings.push(finding({
      check: 'I-06', severity: over ? 'warning' : 'info', area: 'template', artifact, location: 'total',
      message: `Total referenced image weight ${kb(total)} (${total} bytes) across ${known} of ${images.length} static image(s)${over ? ', above the 1 MB limit' : ''}.`,
      recommended_fix: over ? 'Compress or remove images until the email references at most 1 MB.' : '', owner_skill: OWNER,
    }));
  }
  return findings;
}

/** Merge new K-03 / I-06 findings into a loaded report and mark both checks as run (finalizeReport recomputes the rest). */
export function mergeIntoReport(report, findings) {
  const checks = report.checks.map((c) => ({ ...c }));
  for (const name of ['links', 'images']) {
    const c = checks.find((x) => x.check === name);
    if (c) { c.status = 'run'; delete c.reason; } else checks.push({ check: name, status: 'run' });
  }
  return { ...report, checks, findings: [...report.findings.filter((f) => f.check !== 'K-03' && f.check !== 'I-06'), ...findings] };
}

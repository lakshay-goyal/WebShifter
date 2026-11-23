// Fixture rendering for previews and rules P-07 / P-08 (PRD §20.8). The neutral placeholder syntax is a restricted
// Liquid subset, so LiquidJS renders it locally. Output is HTML-escaped by default (PRD §14.4); only registry
// variables marked trusted_html bypass escaping. No network, no model: the fixtures come from the workflow's
// variable registry `example` values.
import { Liquid } from 'liquidjs';
import { parsePlaceholders, resolvePlaceholders, lookupVariable } from './placeholders.mjs';

export const FIXTURE_KINDS = ['normal', 'missing', 'adversarial'];

const LONG_WORD = 'Loremipsumdolorsitametconsecteturadipiscingelitseddoeiusmodtemporincididuntutlaboreetdoloremagnaaliqua'.repeat(2);
const LONG_SENTENCE = 'Very long value that keeps going to test wrapping in narrow columns. '.repeat(12).trim();
/** Markup a hostile value might carry. If any of it reaches the output unescaped, P-07 fails. */
export const ADVERSARIAL_STRING = `<script>alert("ek-xss")</script><img src=x onerror="alert(1)"> "double" 'single' & </td></tr></table> ${LONG_WORD} ${LONG_SENTENCE}`;
export const ADVERSARIAL_URL = `https://example.test/path?q="><script>alert("ek-xss")</script>&x='y'&long=${'a'.repeat(300)}`;

function synth(type, kind) {
  if (kind === 'adversarial') {
    if (type === 'string' || type === 'object') return ADVERSARIAL_STRING;
    if (type === 'url') return ADVERSARIAL_URL;
    if (type === 'number') return 123456789012;
    if (type === 'money') return 98765432.1;
    if (type === 'date') return '2026-01-15T10:30:00Z';
  }
  return { string: 'Example', number: 1, money: 10, date: '2026-01-15T10:30:00Z', url: 'https://example.test/', boolean: true, object: 'Example' }[type] ?? 'Example';
}

function valueFor(v, kind) {
  const has = v.example !== undefined && v.example !== null;
  // Hostile values go into strings and URLs. Numbers, money and dates keep their examples so that comparisons take the
  // same branches as the normal fixture; a variable declared trusted_html is, by declaration, not hostile.
  if (kind === 'adversarial' && ['string', 'url', 'object'].includes(v.type) && v.trusted_html !== true) return synth(v.type, kind);
  return has ? v.example : synth(v.type, kind);
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let o = obj;
  for (const p of parts.slice(0, -1)) { if (typeof o[p] !== 'object' || o[p] === null || Array.isArray(o[p])) o[p] = {}; o = o[p]; }
  o[parts[parts.length - 1]] = value;
}

/**
 * Build a render context from a workflow's variable registry.
 * normal: every variable from its example · missing: optional variables (and optional item fields) absent ·
 * adversarial: hostile strings, URLs with markup, very long values (booleans and array lengths as in normal).
 */
export function buildFixture(variables, kind = 'normal') {
  const ctx = {};
  for (const v of variables ?? []) {
    if (kind === 'missing' && v.required === false) continue;
    if (v.type === 'array') {
      const item = {};
      for (const it of v.items ?? []) {
        if (kind === 'missing' && it.required === false) continue;
        setPath(item, it.path, valueFor(it, kind));
      }
      const n = Array.isArray(v.example) && v.example.length ? v.example.length : 2;
      setPath(ctx, v.path, Array.from({ length: n }, (_, i) => (Array.isArray(v.example) && kind !== 'adversarial' && typeof v.example[i] === 'object' ? { ...item, ...v.example[i] } : { ...item })));
    } else setPath(ctx, v.path, valueFor(v, kind));
  }
  return ctx;
}

const DATE_STYLES = { short: { dateStyle: 'short' }, medium: { dateStyle: 'medium' }, long: { dateStyle: 'long' }, full: { dateStyle: 'full' }, time: { timeStyle: 'short' }, datetime: { dateStyle: 'medium', timeStyle: 'short' } };

/** URLs the preview will output: http(s), mailto and tel only; anything else becomes "#". */
export function safeUrl(v) {
  const s = String(v ?? '').trim();
  return /^(https?:\/\/|mailto:|tel:)/i.test(s) ? s : '#';
}

/** A LiquidJS engine with exactly the neutral filters. */
export function makeEngine({ lang = 'en', currency = 'USD' } = {}) {
  const engine = new Liquid({ outputEscape: 'escape', strictFilters: true, strictVariables: false, cache: false });
  const locale = (() => { try { return Intl.getCanonicalLocales(lang)[0]; } catch { return 'en'; } })();
  engine.registerFilter('money', (v) => {
    const n = Number(v);
    if (v === null || v === undefined || v === '' || !Number.isFinite(n)) return v ?? '';
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(n); } catch { return n.toFixed(2); }
  });
  engine.registerFilter('date', (v, format) => {
    const d = new Date(v);
    if (v === null || v === undefined || v === '' || Number.isNaN(d.getTime())) return v ?? '';
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...(DATE_STYLES[format] ?? DATE_STYLES.medium) }).format(d);
  });
  engine.registerFilter('url', safeUrl);
  return engine;
}

/** Outputs of trusted_html variables are the only ones rendered unescaped: add LiquidJS's `raw` filter to them. */
function markTrusted(template, variables) {
  const { nodes } = parsePlaceholders(template);
  const { refs } = resolvePlaceholders(nodes);
  const edits = [];
  for (const r of refs) {
    if (r.node.kind !== 'output') continue;
    const hit = lookupVariable(variables, r.registryPath);
    if ((hit?.item ?? hit?.variable)?.trusted_html === true) edits.push(r.node);
  }
  let out = template;
  for (const node of edits.sort((a, b) => b.index - a.index)) out = `${out.slice(0, node.index)}${node.raw.replace(/\s*\}\}$/, ' | raw }}')}${out.slice(node.index + node.raw.length)}`;
  return out;
}

/**
 * Render a template (HTML or text) with one fixture.
 * @returns {Promise<{ok:true, output:string} | {ok:false, error:string}>}
 */
export async function renderFixture(template, variables, kind, opts = {}) {
  try {
    const engine = makeEngine(opts);
    const output = await engine.parseAndRender(markTrusted(template, variables), buildFixture(variables, kind));
    return { ok: true, output };
  } catch (err) {
    return { ok: false, error: String(err.message ?? err).split('\n')[0] };
  }
}

// Reference renderer for the plugin runtime template language (runtime profile email/2).
// The agent preview, the Shopify TS renderer and the WordPress PHP renderer must all pass
// agents/contracts/email/render-vectors.json. Keep this file dependency-free so it can be ported line by line.
//
//   {{ path }}  {{ path | url }}  {{ path | money }}  {{ path | date: "short"|"long" }}  … | default: "text"
//   {% for item in cart|checkout|order.line_items limit:N %} … {% endfor %}   (N 1–12, no nesting)
//
// Errors are thrown as RuntimeRenderError with .code one of
// missing_variable · unsafe_url · invalid_money · invalid_date · syntax.

export class RuntimeRenderError extends Error {
  constructor(code, detail) {
    super(`${code}: ${detail}`);
    this.code = code;
  }
}

const fail = (code, detail) => { throw new RuntimeRenderError(code, detail); };

export const OUTPUT_RE = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_.]*)\s*(?:\|\s*(url|money|date\s*:\s*"(short|long)"))?\s*(?:\|\s*default\s*:\s*"([^"]*)")?\s*\}\}/g;
const TAG_RE = /\{%[\s\S]*?%\}/g;
const FOR_RE = /^\{%\s*for\s+item\s+in\s+(cart|checkout|order)\.line_items\s+limit:\s*(\d{1,3})\s*%\}$/;
const ENDFOR_RE = /^\{%\s*endfor\s*%\}$/;
export const LOOP_ITEM_FIELDS = ['title', 'variant_title', 'quantity', 'price', 'image_url', 'url'];
export const LOOP_LIMIT_MAX = 12;

const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPE[c]);

export const MONEY_SYMBOLS = { USD: '$', EUR: '€', GBP: '£', INR: '₹', JPY: '¥', AUD: 'A$', CAD: 'CA$', NZD: 'NZ$' };
export const ZERO_DECIMAL = ['JPY', 'KRW', 'VND', 'CLP', 'ISK'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Format a decimal string in a currency. Half away from zero; comma grouping; symbol prefix or code suffix. */
export function formatMoney(value, currency) {
  const m = /^(-?)(\d{1,15})(?:\.(\d+))?$/.exec(String(value).trim());
  if (!m) fail('invalid_money', `not a decimal amount: ${value}`);
  const code = String(currency ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) fail('invalid_money', 'missing or invalid currency');
  const decimals = ZERO_DECIMAL.includes(code) ? 0 : 2;
  const frac = m[3] ?? '';
  let units = BigInt(m[2] + frac.slice(0, decimals).padEnd(decimals, '0'));
  if ((frac[decimals] ?? '0') >= '5') units += 1n;
  const digits = units.toString().padStart(decimals + 1, '0');
  const intPart = decimals ? digits.slice(0, -decimals) : digits;
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const amount = decimals ? `${grouped}.${digits.slice(-decimals)}` : grouped;
  const sign = m[1] === '-' && units !== 0n ? '-' : '';
  const symbol = MONEY_SYMBOLS[code];
  return symbol ? `${sign}${symbol}${amount}` : `${sign}${amount} ${code}`;
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** Calendar parts of an ISO value in a timezone. Date-only values are not converted. */
export function dateParts(value, timeZone = 'UTC') {
  const s = String(value).trim();
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const tm = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(s);
  const m = dm ?? tm;
  if (!m) fail('invalid_date', `not an ISO 8601 date: ${value}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) fail('invalid_date', `not a calendar date: ${value}`);
  if (dm) return { y, mo, d };
  const [h, mi, sec] = [Number(tm[4]), Number(tm[5]), Number(tm[6] ?? 0)];
  if (h > 23 || mi > 59 || sec > 59) fail('invalid_date', `not a time of day: ${value}`);
  const offset = tm[7] === 'Z' ? 0 : (tm[8] === '-' ? -1 : 1) * (Number(tm[9]) * 60 + Number(tm[10]));
  const epoch = Date.UTC(y, mo - 1, d, h, mi, sec) - offset * 60_000;
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(epoch));
  } catch {
    fail('invalid_date', `unknown timezone: ${timeZone}`);
  }
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return { y: get('year'), mo: get('month'), d: get('day') };
}

export function formatDate(value, kind, timeZone = 'UTC') {
  const { y, mo, d } = dateParts(value, timeZone || 'UTC');
  if (kind === 'short') return `${MONTHS[mo - 1].slice(0, 3)} ${d}, ${y}`;
  if (kind === 'long') return `${WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]}, ${MONTHS[mo - 1]} ${d}, ${y}`;
  return fail('syntax', `unknown date format ${kind}`);
}

const present = (v) => v !== undefined && v !== null && v !== '' && typeof v !== 'object';

function renderOutputs(text, lookup, values, html, loopScope) {
  return text.replace(OUTPUT_RE, (_all, path, fmt, dateKind, fallback) => {
    const isItem = path.startsWith('item.');
    if (isItem && (!loopScope || !LOOP_ITEM_FIELDS.includes(path.slice(5)))) fail('syntax', `{{ ${path} }} outside a loop or not an item field`);
    const raw = lookup(path);
    let value;
    let fromDefault = false;
    if (present(raw)) value = String(raw);
    else if (fallback !== undefined) { value = fallback; fromDefault = true; }
    else fail('missing_variable', path);
    if (fmt === 'url') {
      if (value !== '' && !/^https:\/\//i.test(value)) fail('unsafe_url', path);
    } else if (fmt === 'money' && !fromDefault) {
      const scope = isItem ? loopScope : path.split('.')[0];
      const currency = present(values[`${scope}.currency`]) ? values[`${scope}.currency`] : values['store.currency'];
      value = formatMoney(value, currency);
    } else if (fmt && fmt.startsWith('date') && !fromDefault) {
      value = formatDate(value, dateKind, present(values['store.timezone']) ? String(values['store.timezone']) : 'UTC');
    }
    return html ? escapeHtml(value) : value;
  });
}

function checkNoStrayTokens(text) {
  const rest = text.replace(OUTPUT_RE, '');
  if (rest.includes('{{') || rest.includes('}}') || rest.includes('{%') || rest.includes('%}')) fail('syntax', 'unsupported or unbalanced template token');
}

/**
 * Render a template with runtime values.
 * @param {string} template
 * @param {Record<string, string|number|Array<Record<string,string|number>>>} values  flat dotted keys; `<scope>.line_items` is an array
 * @param {boolean} html  escape output values for HTML
 */
export function renderRuntimeTemplate(template, values, html) {
  const src = String(template);
  const tags = [...src.matchAll(TAG_RE)];
  const segments = [];
  let cursor = 0;
  let open = null;
  for (const t of tags) {
    const fm = FOR_RE.exec(t[0]);
    if (fm) {
      if (open) fail('syntax', 'nested loops are not supported');
      const limit = Number(fm[2]);
      if (limit < 1 || limit > LOOP_LIMIT_MAX) fail('syntax', `loop limit must be 1 to ${LOOP_LIMIT_MAX}`);
      segments.push({ text: src.slice(cursor, t.index) });
      open = { scope: fm[1], limit, start: t.index + t[0].length };
    } else if (ENDFOR_RE.test(t[0])) {
      if (!open) fail('syntax', 'endfor without for');
      segments.push({ loop: open, text: src.slice(open.start, t.index) });
      open = null;
    } else {
      fail('syntax', `unsupported tag ${t[0]}`);
    }
    cursor = t.index + t[0].length;
  }
  if (open) fail('syntax', 'unclosed loop');
  segments.push({ text: src.slice(cursor) });
  // Validate syntax of the whole template before any value is substituted, so values can never inject tokens.
  for (const seg of segments) checkNoStrayTokens(seg.text);
  const own = (k) => (Object.hasOwn(values, k) ? values[k] : undefined);
  let out = '';
  for (const seg of segments) {
    if (!seg.loop) { out += renderOutputs(seg.text, own, values, html, null); continue; }
    const list = own(`${seg.loop.scope}.line_items`);
    if (!Array.isArray(list)) fail('missing_variable', `${seg.loop.scope}.line_items`);
    for (const item of list.slice(0, seg.loop.limit)) {
      const lookup = (p) => (p.startsWith('item.') ? (item && Object.hasOwn(item, p.slice(5)) ? item[p.slice(5)] : undefined) : own(p));
      out += renderOutputs(seg.text, lookup, values, html, seg.loop.scope);
    }
  }
  return out;
}

const TAG_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'amid'];
const hostOf = (url) => {
  const m = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return m ? m[1].toLowerCase().replace(/^www\./, '') : null;
};

function tagUrl(url, values, html) {
  const hash = url.indexOf('#');
  const base = hash >= 0 ? url.slice(0, hash) : url;
  const fragment = hash >= 0 ? url.slice(hash) : '';
  const q = base.indexOf('?');
  const query = q >= 0 ? base.slice(q + 1) : '';
  const existing = new Set(query.split(/&amp;|&/).filter(Boolean).map((p) => p.split('=')[0]));
  const add = TAG_PARAMS.filter((k) => !existing.has(k)).map((k) => `${k}=${encodeURIComponent(values[k])}`);
  if (!add.length) return url;
  const sep = html ? '&amp;' : '&';
  const joiner = q < 0 ? '?' : base.endsWith('?') || base.endsWith('&') || base.endsWith('&amp;') ? '' : sep;
  return `${base}${joiner}${add.join(sep)}${fragment}`;
}

/**
 * Append UTM and amid parameters to links on the store's own domain.
 * @param {string} body  rendered HTML or text
 * @param {{storeUrl:string, workflowId:string, stepId:string, messageId:string, html:boolean}} opts
 */
export function tagStoreLinks(body, { storeUrl, workflowId, stepId, messageId, html }) {
  const store = hostOf(String(storeUrl ?? ''));
  if (!store) return body;
  const values = { utm_source: 'agency', utm_medium: 'email', utm_campaign: workflowId, utm_content: stepId, amid: messageId };
  if (html) {
    return body.replace(/(href\s*=\s*)(["'])(.*?)\2/gi, (all, lead, quote, url) => (hostOf(url) === store ? `${lead}${quote}${tagUrl(url, values, true)}${quote}` : all));
  }
  return body.replace(/https?:\/\/[^\s<>"'()[\]]+/gi, (match) => {
    const trail = /[.,;:!?]+$/.exec(match)?.[0] ?? '';
    const url = trail ? match.slice(0, -trail.length) : match;
    return hostOf(url) === store ? tagUrl(url, values, false) + trail : match;
  });
}

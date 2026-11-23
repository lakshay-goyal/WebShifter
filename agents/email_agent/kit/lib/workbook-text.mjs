// Plain-language rendering for the review workbook (PRD §19.2): durations, conditions, events, rules.
// Pure functions: no file access, no clock. Everything a reviewer reads in a "plain language" column is produced here.

/** Code-unit comparison: stable across locales, unlike localeCompare. */
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const DURATION_RE = /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

/** ISO 8601 duration → seconds (a month counts 30 days, a year 365), or null when it is not a duration. */
export function durationSeconds(iso) {
  const m = DURATION_RE.exec(typeof iso === 'string' ? iso : '');
  if (!m || iso === 'P' || iso.endsWith('T')) return null;
  const [y, mo, w, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0));
  return Math.round(((y * 365 + mo * 30 + w * 7 + d) * 24 + h) * 3600 + mi * 60 + s);
}

/** Seconds → "1 day 1 hour"; zero gives an empty string. */
export function humanSeconds(seconds) {
  const parts = [];
  let rest = Math.max(0, Math.round(seconds));
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]]) {
    const n = Math.floor(rest / size);
    rest -= n * size;
    if (n) parts.push(plural(n, unit));
  }
  return parts.join(' ');
}

/** A wait as elapsed seconds plus business days: `calendar: "business_days"` counts whole days as business days. */
export function waitAmount(duration, calendar) {
  const sec = durationSeconds(duration);
  if (sec === null) return { sec: 0, bdays: 0, unknown: true };
  if (calendar !== 'business_days') return { sec, bdays: 0 };
  return { sec: sec % 86400, bdays: Math.floor(sec / 86400) };
}

export const addAmount = (a, b) => ({ sec: a.sec + b.sec, bdays: a.bdays + b.bdays });
export const amountWeight = (a) => a.sec + a.bdays * 86400;

/** {sec, bdays} → "1 day 1 hour + 2 business days"; nothing elapsed gives `zero`. */
export function humanAmount(a, zero = 'Immediately') {
  const parts = [humanSeconds(a.sec), a.bdays ? plural(a.bdays, 'business day') : ''].filter(Boolean);
  return parts.length ? parts.join(' + ') : zero;
}

/** ISO duration → "1 hour", "2 business days". An unreadable value is shown as written. */
export function humanDuration(duration, calendar) {
  const a = waitAmount(duration, calendar);
  return a.unknown ? String(duration ?? '') : humanAmount(a, 'No delay');
}

export const humanise = (id) => String(id ?? '').replace(/[._]+/g, ' ').trim();
export const sentence = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');

/** Catalogue label of an event ("An order is placed"), or the event name in words. */
export function eventLabel(events, name) {
  return events?.[name]?.label ?? sentence(humanise(name));
}

const OPS = {
  eq: 'is', neq: 'is not', gt: 'is greater than', gte: 'is at least', lt: 'is less than', lte: 'is at most',
  in: 'is one of', not_in: 'is not one of', contains: 'contains', exists: 'is present', not_exists: 'is not present',
};
const showValue = (v) => (Array.isArray(v) ? v.map(showValue).join(', ') : typeof v === 'string' ? (v.startsWith('$') ? humanise(v.slice(1)) : v) : String(v));

function since(value) {
  if (value === 'trigger_time') return 'since the trigger';
  if (value === 'run_start') return 'since entering the workflow';
  const sec = durationSeconds(value);
  return sec === null ? `since ${value}` : `in the last ${humanSeconds(sec)}`;
}

/** A condition structure (all / any / not / fact test / event test) as one sentence fragment. */
export function renderCondition(cond, events = {}, nested = false) {
  if (!cond || typeof cond !== 'object') return '';
  const group = (list, word) => {
    const parts = (Array.isArray(list) ? list : []).map((c) => renderCondition(c, events, true)).filter(Boolean);
    return parts.length > 1 && nested ? `(${parts.join(` ${word} `)})` : parts.join(` ${word} `);
  };
  if ('all' in cond) return group(cond.all, 'and');
  if ('any' in cond) return group(cond.any, 'or');
  if ('not' in cond) return `not (${renderCondition(cond.not, events, false)})`;
  if (cond.event_occurred) {
    const e = cond.event_occurred;
    const match = Object.entries(e.match ?? {}).map(([k, v]) => `${humanise(k)} = ${showValue(v)}`).join(', ');
    return `"${eventLabel(events, e.event)}" happened ${since(e.since)}${match ? ` (matching ${match})` : ''}`;
  }
  if (cond.fact) {
    const op = OPS[cond.op] ?? cond.op;
    return `${humanise(cond.fact)} ${op}${cond.value === undefined ? '' : ` ${showValue(cond.value)}`}`;
  }
  return '';
}

/** Event names mentioned anywhere in a condition, in order of appearance. */
export function conditionEvents(cond, acc = []) {
  if (!cond || typeof cond !== 'object') return acc;
  if (Array.isArray(cond)) { for (const c of cond) conditionEvents(c, acc); return acc; }
  if (cond.event_occurred?.event && !acc.includes(cond.event_occurred.event)) acc.push(cond.event_occurred.event);
  for (const key of ['all', 'any', 'not']) if (cond[key]) conditionEvents(cond[key], acc);
  return acc;
}

/** Timing basis of a wait (PRD §19.2 sheet 2). */
export function timingBasis(source) {
  if (!source?.kind) return '';
  if (source.kind === 'vendor_recommendation') return `Vendor recommendation${source.evidence ? ` (${source.evidence})` : ''}`;
  if (source.kind === 'assumption') return source.confirmed === true ? 'Assumption (confirmed)' : 'Assumption — confirm';
  if (source.kind === 'operator') return 'Set by operator';
  return sentence(humanise(source.kind));
}

const BASIS = {
  not_required: 'consent not required', opt_out_regime: 'opt-out regime', soft_opt_in: 'soft opt-in', implied_consent: 'implied consent',
  express_opt_in: 'express opt-in', corporate_subscriber_exempt: 'corporate subscriber exemption', needs_review: 'needs legal review',
};

/** `consent.by_market` (array in a workflow, object in the plan) → "CA: express opt-in (legal review required); US: opt-out regime". */
export function consentByMarket(byMarket) {
  const list = Array.isArray(byMarket) ? byMarket : Object.entries(byMarket ?? {}).map(([market, v]) => ({ market, ...v }));
  return list.filter((c) => c?.market).sort((a, b) => cmp(a.market, b.market))
    .map((c) => `${c.market}: ${BASIS[c.basis] ?? humanise(c.basis)}${c.review_required ? ' (legal review required)' : ''}`).join('; ');
}

const MODEL = { b2c: 'Consumers (B2C)', b2b: 'Business customers (B2B)', both: 'Consumers and business customers' };
export function audienceSummary(audience, events) {
  if (!audience) return '';
  const segment = renderCondition(audience.segment, events);
  return `${MODEL[audience.business_model] ?? humanise(audience.business_model)}${segment ? ` — ${segment}` : ''}`;
}

export function triggerRule(trigger, events) {
  if (!trigger?.event) return '';
  const d = trigger.derivation;
  const window = d?.window ? ` within ${humanDuration(d.window)}` : '';
  const derived = d?.from ? ` (derived: "${eventLabel(events, d.from)}"${d.absent ? ` without "${eventLabel(events, d.absent)}"${window}` : window})` : '';
  return `${eventLabel(events, trigger.event)}${derived}`;
}

export function reentryRule(entry, subject) {
  const r = entry?.reentry;
  if (!r) return '';
  const scope = r.scope === 'subject' ? `per ${subject ?? 'subject'}` : r.scope === 'customer' ? 'per customer' : '';
  const policy = {
    never: 'Enters once only',
    always: 'Can enter again every time the trigger fires',
    after_interval: `Can enter again after ${r.min_interval ? humanDuration(r.min_interval) : 'an interval'}`,
    once_per_subject: `Enters once per ${subject ?? 'subject'}`,
  }[r.policy] ?? sentence(humanise(r.policy));
  return `${policy}${scope && r.policy !== 'once_per_subject' ? ` (${scope})` : ''}${entry.dedupe_key ? `; duplicates detected by ${humanise(entry.dedupe_key)}` : ''}`;
}

export function suppressionRule(s) {
  const parts = [];
  if (s?.states?.length) parts.push(`Never sent to recipients who are ${s.states.map(humanise).join(', ')}`);
  if (s?.lists?.length) parts.push(`suppression lists: ${s.lists.join(', ')}`);
  return `${parts.join('; ')}${s?.note ? `${parts.length ? '. ' : ''}${s.note}` : ''}`;
}

export function frequencyRule(f) {
  const parts = [f?.respect_global_cap ? 'Respects the global frequency cap' : 'Ignores the global frequency cap'];
  if (f?.min_gap_between_marketing_emails) parts.push(`at least ${humanDuration(f.min_gap_between_marketing_emails)} between marketing emails`);
  return parts.join('; ');
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
function dayRange(days) {
  const idx = [...new Set(days ?? [])].map((d) => DAYS.indexOf(d)).filter((i) => i >= 0).sort((a, b) => a - b);
  const name = (i) => sentence(DAYS[i]);
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return idx.length > 2 && contiguous ? `${name(idx[0])}–${name(idx[idx.length - 1])}` : idx.map(name).join(', ');
}

export function sendWindowRule(w) {
  const slots = (w?.allowed ?? []).map((a) => `${dayRange(a.days)} ${a.from}–${a.to}`).join('; ');
  const zone = w?.timezone === 'recipient' ? `recipient's time zone (fallback ${w.fallback_timezone})` : `store time zone (${w?.fallback_timezone ?? ''})`;
  return `${slots}, ${zone}`;
}

/** Any cell value as short text: strings as written, everything else as compact JSON. */
export function cellText(value) {
  if (value === undefined || value === null) return '';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

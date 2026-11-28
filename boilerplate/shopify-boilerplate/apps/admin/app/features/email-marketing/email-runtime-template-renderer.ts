/** Render runtime email templates (profile email/2) and tag store links; parity with contracts/agency/email/render-vectors.json. */
// Port of agents/email_agent/kit/lib/runtime-render.mjs. The PHP renderer passes the same vectors.
export type EmailRuntimeRenderErrorCode =
  | "missing_variable"
  | "unsafe_url"
  | "invalid_money"
  | "invalid_date"
  | "syntax";
export class EmailRuntimeRenderError extends Error {
  constructor(
    readonly code: EmailRuntimeRenderErrorCode,
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}
const fail = (code: EmailRuntimeRenderErrorCode, detail: string): never => {
  throw new EmailRuntimeRenderError(code, detail);
};
export type EmailRuntimeLineItem = Record<string, string | number>;
export type EmailRuntimeValues = Record<
  string,
  string | number | EmailRuntimeLineItem[] | undefined
>;

export const EMAIL_RUNTIME_OUTPUT_PATTERN =
  /\{\{\s*([a-zA-Z_][a-zA-Z0-9_.]*)\s*(?:\|\s*(url|money|date\s*:\s*"(short|long)"))?\s*(?:\|\s*default\s*:\s*"([^"]*)")?\s*\}\}/g;
const TAG = /\{%[\s\S]*?%\}/g;
const FOR =
  /^\{%\s*for\s+item\s+in\s+(cart|checkout|order)\.line_items\s+limit:\s*(\d{1,3})\s*%\}$/;
const ENDFOR = /^\{%\s*endfor\s*%\}$/;
export const EMAIL_LOOP_ITEM_FIELDS = [
  "title",
  "variant_title",
  "quantity",
  "price",
  "image_url",
  "url",
];
export const EMAIL_LOOP_LIMIT_MAX = 12;
export const EMAIL_LOOP_SOURCES = [
  "cart.line_items",
  "checkout.line_items",
  "order.line_items",
];
const ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export const escapeEmailRuntimeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ESCAPE[c]);
export const EMAIL_MONEY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  AUD: "A$",
  CAD: "CA$",
  NZD: "NZ$",
};
export const EMAIL_MONEY_ZERO_DECIMAL = ["JPY", "KRW", "VND", "CLP", "ISK"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function formatEmailMoney(value: unknown, currency: unknown): string {
  const m = /^(-?)(\d{1,15})(?:\.(\d+))?$/.exec(String(value).trim());
  if (!m) return fail("invalid_money", `not a decimal amount: ${value}`);
  const code = String(currency ?? "")
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{3}$/.test(code))
    return fail("invalid_money", "missing or invalid currency");
  const decimals = EMAIL_MONEY_ZERO_DECIMAL.includes(code) ? 0 : 2;
  const frac = m[3] ?? "";
  let units = BigInt(m[2] + frac.slice(0, decimals).padEnd(decimals, "0"));
  if ((frac[decimals] ?? "0") >= "5") units += BigInt(1);
  const digits = units.toString().padStart(decimals + 1, "0");
  const intPart = decimals ? digits.slice(0, -decimals) : digits;
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const amount = decimals ? `${grouped}.${digits.slice(-decimals)}` : grouped;
  const sign = m[1] === "-" && units !== BigInt(0) ? "-" : "";
  const symbol = EMAIL_MONEY_SYMBOLS[code];
  return symbol ? `${sign}${symbol}${amount}` : `${sign}${amount} ${code}`;
}
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number) =>
  [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
/** Calendar date of an ISO value in a timezone; YYYY-MM-DD values are not converted. */
export function emailRuntimeDateParts(
  value: unknown,
  timeZone = "UTC",
): { y: number; mo: number; d: number } {
  const s = String(value).trim();
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const tm =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(
      s,
    );
  const m = dm ?? tm;
  if (!m) return fail("invalid_date", `not an ISO 8601 date: ${value}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo))
    return fail("invalid_date", `not a calendar date: ${value}`);
  if (dm || !tm) return { y, mo, d };
  const [h, mi, sec] = [Number(tm[4]), Number(tm[5]), Number(tm[6] ?? 0)];
  if (h > 23 || mi > 59 || sec > 59)
    return fail("invalid_date", `not a time of day: ${value}`);
  const offset =
    tm[7] === "Z"
      ? 0
      : (tm[8] === "-" ? -1 : 1) * (Number(tm[9]) * 60 + Number(tm[10]));
  return zonedCalendarDate(
    Date.UTC(y, mo - 1, d, h, mi, sec) - offset * 60_000,
    timeZone,
  );
}
/** Calendar date and time-of-day of an instant in an IANA timezone. */
export function zonedEmailClock(epochMs: number, timeZone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    }).formatToParts(new Date(epochMs));
  } catch {
    return fail("invalid_date", `unknown timezone: ${timeZone}`);
  }
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? 0);
  return {
    y: get("year"),
    mo: get("month"),
    d: get("day"),
    h: get("hour") % 24,
    mi: get("minute"),
    s: get("second"),
  };
}
const zonedCalendarDate = (epochMs: number, timeZone: string) => {
  const c = zonedEmailClock(epochMs, timeZone);
  return { y: c.y, mo: c.mo, d: c.d };
};
export function formatEmailDate(
  value: unknown,
  kind: string,
  timeZone = "UTC",
): string {
  const { y, mo, d } = emailRuntimeDateParts(value, timeZone || "UTC");
  if (kind === "short") return `${MONTHS[mo - 1].slice(0, 3)} ${d}, ${y}`;
  if (kind === "long")
    return `${WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]}, ${MONTHS[mo - 1]} ${d}, ${y}`;
  return fail("syntax", `unknown date format ${kind}`);
}
const present = (v: unknown): v is string | number =>
  v !== undefined && v !== null && v !== "" && typeof v !== "object";
function renderEmailRuntimeOutputs(
  text: string,
  lookup: (path: string) => unknown,
  values: EmailRuntimeValues,
  html: boolean,
  loopScope: string | null,
) {
  return text.replace(
    EMAIL_RUNTIME_OUTPUT_PATTERN,
    (_all, path: string, fmt?: string, dateKind?: string, fallback?: string) => {
      const isItem = path.startsWith("item.");
      if (
        isItem &&
        (!loopScope || !EMAIL_LOOP_ITEM_FIELDS.includes(path.slice(5)))
      )
        fail("syntax", `{{ ${path} }} outside a loop or not an item field`);
      const raw = lookup(path);
      let value = "";
      let fromDefault = false;
      if (present(raw)) value = String(raw);
      else if (fallback !== undefined) {
        value = fallback;
        fromDefault = true;
      } else fail("missing_variable", path);
      if (fmt === "url") {
        if (value !== "" && !/^https:\/\//i.test(value))
          fail("unsafe_url", path);
      } else if (fmt === "money" && !fromDefault) {
        const scope = isItem ? loopScope! : path.split(".")[0];
        const own = values[`${scope}.currency`];
        value = formatEmailMoney(
          value,
          present(own) ? own : values["store.currency"],
        );
      } else if (fmt && fmt.startsWith("date") && !fromDefault) {
        const tz = values["store.timezone"];
        value = formatEmailDate(value, dateKind!, present(tz) ? String(tz) : "UTC");
      }
      return html ? escapeEmailRuntimeHtml(value) : value;
    },
  );
}
function rejectStrayEmailTemplateTokens(text: string) {
  const rest = text.replace(EMAIL_RUNTIME_OUTPUT_PATTERN, "");
  if (
    rest.includes("{{") ||
    rest.includes("}}") ||
    rest.includes("{%") ||
    rest.includes("%}")
  )
    fail("syntax", "unsupported or unbalanced template token");
}
type Segment = { text: string; loop?: { scope: string; limit: number } };
/** Split a template into static segments and at most one level of loop bodies; throws syntax on anything else. */
export function parseEmailRuntimeTemplate(template: string): Segment[] {
  const src = String(template);
  const segments: Segment[] = [];
  let cursor = 0;
  let open: { scope: string; limit: number; start: number } | null = null;
  for (const t of src.matchAll(TAG)) {
    const index = t.index ?? 0;
    const fm = FOR.exec(t[0]);
    if (fm) {
      if (open) fail("syntax", "nested loops are not supported");
      const limit = Number(fm[2]);
      if (limit < 1 || limit > EMAIL_LOOP_LIMIT_MAX)
        fail("syntax", `loop limit must be 1 to ${EMAIL_LOOP_LIMIT_MAX}`);
      segments.push({ text: src.slice(cursor, index) });
      open = { scope: fm[1], limit, start: index + t[0].length };
    } else if (ENDFOR.test(t[0])) {
      if (!open) return fail("syntax", "endfor without for");
      segments.push({
        loop: { scope: open.scope, limit: open.limit },
        text: src.slice(open.start, index),
      });
      open = null;
    } else fail("syntax", `unsupported tag ${t[0]}`);
    cursor = index + t[0].length;
  }
  if (open) fail("syntax", "unclosed loop");
  segments.push({ text: src.slice(cursor) });
  for (const seg of segments) rejectStrayEmailTemplateTokens(seg.text);
  return segments;
}
/** Variable paths and loop sources a template references (item.* fields excluded). */
export function listEmailRuntimeTemplateReferences(template: string) {
  const segments = parseEmailRuntimeTemplate(template);
  const paths = new Set<string>();
  const loops = new Set<string>();
  for (const seg of segments) {
    if (seg.loop) loops.add(`${seg.loop.scope}.line_items`);
    for (const m of seg.text.matchAll(EMAIL_RUNTIME_OUTPUT_PATTERN)) {
      if (m[1].startsWith("item.")) {
        if (!seg.loop || !EMAIL_LOOP_ITEM_FIELDS.includes(m[1].slice(5)))
          fail("syntax", `{{ ${m[1]} }} outside a loop or not an item field`);
      } else paths.add(m[1]);
    }
  }
  return { paths: [...paths], loops: [...loops] };
}
export function renderEmailRuntimeTemplate(
  template: string,
  values: EmailRuntimeValues,
  html: boolean,
): string {
  const segments = parseEmailRuntimeTemplate(template);
  const own = (k: string) => (Object.hasOwn(values, k) ? values[k] : undefined);
  let out = "";
  for (const seg of segments) {
    if (!seg.loop) {
      out += renderEmailRuntimeOutputs(seg.text, own, values, html, null);
      continue;
    }
    const list = own(`${seg.loop.scope}.line_items`);
    if (!Array.isArray(list))
      fail("missing_variable", `${seg.loop.scope}.line_items`);
    for (const item of (list as EmailRuntimeLineItem[]).slice(
      0,
      seg.loop.limit,
    )) {
      const lookup = (p: string) =>
        p.startsWith("item.")
          ? item && Object.hasOwn(item, p.slice(5))
            ? item[p.slice(5)]
            : undefined
          : own(p);
      out += renderEmailRuntimeOutputs(
        seg.text,
        lookup,
        values,
        html,
        seg.loop.scope,
      );
    }
  }
  return out;
}

const TAG_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "amid",
] as const;
const hostOf = (url: string) => {
  const m = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return m ? m[1].toLowerCase().replace(/^www\./, "") : null;
};
function tagEmailUrl(
  url: string,
  values: Record<string, string>,
  html: boolean,
) {
  const hash = url.indexOf("#");
  const base = hash >= 0 ? url.slice(0, hash) : url;
  const fragment = hash >= 0 ? url.slice(hash) : "";
  const q = base.indexOf("?");
  const query = q >= 0 ? base.slice(q + 1) : "";
  const existing = new Set(
    query
      .split(/&amp;|&/)
      .filter(Boolean)
      .map((p) => p.split("=")[0]),
  );
  const add = TAG_PARAMS.filter((k) => !existing.has(k)).map(
    (k) => `${k}=${encodeURIComponent(values[k])}`,
  );
  if (!add.length) return url;
  const sep = html ? "&amp;" : "&";
  const joiner =
    q < 0
      ? "?"
      : base.endsWith("?") || base.endsWith("&") || base.endsWith("&amp;")
        ? ""
        : sep;
  return `${base}${joiner}${add.join(sep)}${fragment}`;
}
/** Append UTM and amid parameters to links on the store's own domain at send time. */
export function tagStoreLinks(
  body: string,
  opts: {
    storeUrl: string;
    workflowId: string;
    stepId: string;
    messageId: string;
    html: boolean;
  },
): string {
  const store = hostOf(String(opts.storeUrl ?? ""));
  if (!store) return body;
  const values = {
    utm_source: "agency",
    utm_medium: "email",
    utm_campaign: opts.workflowId,
    utm_content: opts.stepId,
    amid: opts.messageId,
  };
  if (opts.html)
    return body.replace(
      /(href\s*=\s*)(["'])(.*?)\2/gi,
      (all, lead: string, quote: string, url: string) =>
        hostOf(url) === store
          ? `${lead}${quote}${tagEmailUrl(url, values, true)}${quote}`
          : all,
    );
  return body.replace(/https?:\/\/[^\s<>"'()[\]]+/gi, (match) => {
    const trail = /[.,;:!?]+$/.exec(match)?.[0] ?? "";
    const url = trail ? match.slice(0, -trail.length) : match;
    return hostOf(url) === store
      ? tagEmailUrl(url, values, false) + trail
      : match;
  });
}

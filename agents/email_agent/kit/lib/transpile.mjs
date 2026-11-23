// Deterministic transpilation of the neutral placeholder syntax (PRD §14.4) to a target template language.
// Driven by the one shared parser (kit/lib/placeholders.mjs): every {{ … }} and {% … %} node is replaced at its own
// offset; nothing else in the text is touched.
//
// Each neutral construct maps on a target to exactly one of:
//   native    the target form with the same rendered result;
//   contract  the target has no recorded template-side equivalent, so the template emits a plain output and the
//             package records what the event payload or sending code must supply (formatted money, a truncated list…);
//   rejected  the template fails with a specific message. An approximation is never emitted.
//
//   construct            shopify-liquid              klaviyo-django               handlebars                      neutral
//   output               {{ p | escape }}            {{ p }}                      {{p}}                           unchanged
//   default: "x"         | default: "x" | escape     |default:'x'                 {{#if p}}{{p}}{{else}}x{{/if}}  unchanged
//   money                | money                     contract                     contract                        unchanged
//   date: "<id>"         rejected                    rejected                     contract                        unchanged
//   upcase               | upcase                    |upper                       rejected                        unchanged
//   truncate: n          | truncate: n               rejected                     rejected                        unchanged
//   url (whole URL)      {{ p }} (no escape)         {{ p }}                      {{p}}                           unchanged
//   if p                 {% if p %}                  {% if p %}                   {{#if p}}                       unchanged
//   if p <op> literal    {% if p == "x" %}           {% if p == 'x' %}            rejected                        unchanged
//   for … limit: n       {% for i in p limit: n %}   {% for i in p|slice:':n' %}  {{#each p}} + contract          unchanged
//   loop item field      i.title                     i.title                      this.title                      unchanged
//   trusted_html output  no escape added             rejected                     rejected                        unchanged
//
// Shopify Liquid adds `escape` only in HTML; the plain-text part is never HTML-escaped by the template.
import { parsePlaceholders, resolvePlaceholders, lookupVariable } from './placeholders.mjs';

export const SYNTAXES = ['neutral', 'shopify-liquid', 'klaviyo-django', 'handlebars'];
export const TEMPLATE_EXTENSION = { neutral: 'liquid', 'shopify-liquid': 'liquid', 'klaviyo-django': 'html', handlebars: 'hbs' };

/** A target variable name: dotted identifiers, letters of either case, digits and underscores. */
export const TARGET_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

/** Types for which "empty" and "absent" are the only falsy values on every target (0 is a real value for numbers). */
const PRESENCE_SAFE_TYPES = ['string', 'url', 'date', 'object', 'array', 'boolean'];
const DEFAULT_SAFE_TYPES = ['string', 'url', 'date', 'object'];

class Reject extends Error {
  constructor(construct, message) { super(message); this.construct = construct; }
}

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&#34;').replace(/'/g, '&#39;');

/** The quote character the source used for a filter's string argument (single quotes are used inside attribute values). */
function rawQuote(node, filterName) {
  const m = new RegExp(`\\|\\s*${filterName}\\s*:\\s*(["'])`).exec(node.raw);
  return m ? m[1] : '"';
}
/** Quote a literal with the preferred character; fall back to the other one; null when it contains both. */
function quoteLiteral(text, prefer) {
  const other = prefer === '"' ? "'" : '"';
  if (!text.includes(prefer)) return `${prefer}${text}${prefer}`;
  if (!text.includes(other)) return `${other}${text}${other}`;
  return null;
}
const literalText = (v, node, { single = false, pyBool = false } = {}) => {
  if (typeof v === 'boolean') return pyBool ? (v ? 'True' : 'False') : String(v);
  if (typeof v === 'number') return String(v);
  const q = quoteLiteral(String(v), single ? "'" : /(==|!=|>=|<=|>|<)\s*'/.test(node.raw) ? "'" : '"');
  if (q === null) throw new Reject('comparison', `Comparison literal contains both quote characters and cannot be written on this target: ${node.raw}`);
  return q;
};

// ───────────────────────────── dialects ─────────────────────────────
// Every dialect function returns the replacement text for one node, or throws Reject.
// `x` carries: name (target expression for the path), type, trusted, context ('html' | 'text'), contract(c), scope.

const liquidDialect = {
  output(node, x) {
    const parts = [x.name];
    let isUrl = false;
    for (const f of node.filters) {
      if (f.name === 'default') parts.push(`default: ${quoteLiteral(f.arg, rawQuote(node, 'default'))}`);
      else if (f.name === 'money') parts.push('money');
      else if (f.name === 'upcase') parts.push('upcase');
      else if (f.name === 'truncate') parts.push(`truncate: ${f.arg}`);
      else if (f.name === 'url') isUrl = true;
      else if (f.name === 'date') throw new Reject('date', `The date format id "${f.arg}" has no recorded Shopify Liquid equivalent, so ${node.raw} cannot be transpiled. Supply the date as a preformatted string variable, or render this email in sending code.`);
    }
    if (x.context === 'html' && !isUrl && !x.trusted) parts.push('escape');
    return `{{ ${parts.join(' | ')} }}`;
  },
  if(node, x) { return node.op ? `{% if ${x.name} ${node.op} ${literalText(node.literal, node)} %}` : `{% if ${x.name} %}`; },
  else() { return '{% else %}'; },
  endif() { return '{% endif %}'; },
  for(node, x) { return `{% for ${node.item} in ${x.name}${node.limit !== undefined ? ` limit: ${node.limit}` : ''} %}`; },
  endfor() { return '{% endfor %}'; },
  itemName: (loopVar, sub) => (sub ? `${loopVar}.${sub}` : loopVar),
};

const djangoDialect = {
  output(node, x) {
    if (x.trusted) throw new Reject('trusted_html', `${node.raw} outputs a trusted_html variable; no unescaped output form is recorded for this target.`);
    let out = x.name;
    for (const f of node.filters) {
      if (f.name === 'default') {
        if (!DEFAULT_SAFE_TYPES.includes(x.type)) throw new Reject('default', `${node.raw} applies a default to a ${x.type ?? 'undeclared'} variable; on this target the default would also replace the value 0. Wrap the output in a conditional in the content instead.`);
        const q = quoteLiteral(f.arg, "'");
        if (q === null) throw new Reject('default', `The default text of ${node.raw} contains both quote characters and cannot be written on this target.`);
        out += `|default:${q}`;
      } else if (f.name === 'upcase') out += '|upper';
      else if (f.name === 'money') x.contract({ kind: 'format', format: 'money' });
      else if (f.name === 'url') { /* marks a whole URL; nothing to emit */ }
      else if (f.name === 'date') throw new Reject('date', `The date format id "${f.arg}" has no recorded equivalent on this target, so ${node.raw} cannot be transpiled. Supply the date as a preformatted string variable, or render this email in sending code.`);
      else if (f.name === 'truncate') throw new Reject('truncate', `${node.raw} uses truncate: the Django-style truncation counts the ellipsis differently, so the result would differ. Shorten the value in the content or in the event payload.`);
    }
    return `{{ ${out} }}`;
  },
  if(node, x) {
    if (!node.op) { presence(node, x); return `{% if ${x.name} %}`; }
    return `{% if ${x.name} ${node.op} ${literalText(node.literal, node, { single: true, pyBool: true })} %}`;
  },
  else() { return '{% else %}'; },
  endif() { return '{% endif %}'; },
  for(node, x) { return `{% for ${node.item} in ${x.name}${node.limit !== undefined ? `|slice:':${node.limit}'` : ''} %}`; },
  endfor() { return '{% endfor %}'; },
  itemName: (loopVar, sub) => (sub ? `${loopVar}.${sub}` : loopVar),
};

const handlebarsDialect = {
  output(node, x) {
    if (x.trusted) throw new Reject('trusted_html', `${node.raw} outputs a trusted_html variable; no unescaped output form is recorded for this target.`);
    let fallback = null;
    for (const f of node.filters) {
      if (f.name === 'default') {
        if (!DEFAULT_SAFE_TYPES.includes(x.type)) throw new Reject('default', `${node.raw} applies a default to a ${x.type ?? 'undeclared'} variable; a Handlebars {{#if}} treats 0 as missing, so the result would differ. Wrap the output in a conditional in the content instead.`);
        fallback = x.context === 'html' ? escapeHtml(f.arg) : String(f.arg);
        if (/\{\{|\}\}/.test(fallback)) throw new Reject('default', `The default text of ${node.raw} contains template delimiters.`);
      } else if (f.name === 'money' || f.name === 'date') x.contract({ kind: 'format', format: f.name, ...(f.arg !== undefined ? { arg: f.arg } : {}) });
      else if (f.name === 'url') { /* marks a whole URL; nothing to emit */ }
      else throw new Reject(f.name, `${node.raw} uses the filter "${f.name}"; Handlebars has no built-in equivalent and no helper is recorded. Apply it in the content or in the sending code.`);
    }
    if (fallback === null) return `{{${x.name}}}`;
    return `{{#if ${x.name}}}{{${x.name}}}{{else}}${fallback}{{/if}}`;
  },
  if(node, x) {
    if (node.op) throw new Reject('comparison', `${node.raw} compares a value to a literal; Handlebars has no built-in comparison and no helper is recorded. Supply a boolean variable instead, or render this email in sending code.`);
    presence(node, x);
    return `{{#if ${x.name}}}`;
  },
  else() { return '{{else}}'; },
  endif() { return '{{/if}}'; },
  for(node, x) {
    if (node.limit !== undefined) x.contract({ kind: 'max_items', max_items: node.limit });
    return `{{#each ${x.name}}}`;
  },
  endfor() { return '{{/each}}'; },
  // Inside {{#each}} the context is the current item. Reaching anything else differs between Handlebars implementations.
  scoped: true,
  itemName: (loopVar, sub) => (sub ? `this.${sub}` : 'this'),
};

function presence(node, x) {
  if (!PRESENCE_SAFE_TYPES.includes(x.type)) throw new Reject('conditional', `${node.raw} tests a ${x.type ?? 'undeclared'} variable for presence; on this target the value 0 counts as missing, so the result would differ. Compare to a literal or supply a boolean variable.`);
  if (x.type !== 'boolean') x.contract({ kind: 'presence' });
}

const DIALECTS = { 'shopify-liquid': liquidDialect, 'klaviyo-django': djangoDialect, handlebars: handlebarsDialect };

// ───────────────────────────── driver ─────────────────────────────

/**
 * Transpile one text.
 * @param {string} text neutral-syntax text (compiled email.html, email.txt, a subject line…)
 * @param {{syntax:string, context?:'html'|'text', variables?:object[], names?:Record<string,string>}} opts
 *   variables: the workflow's variable registry; names: registry path → target name (`a.b` or `a.b[].c`), canonical when absent.
 * @returns {{ok:boolean, output:string|null, errors:{construct:string, message:string, raw:string, index:number}[],
 *   contracts:object[], outputs:{registryPath:string, context:'url'|'text', formats:string[], escaped:boolean}[], compared:string[]}}
 *   contracts: what the data must satisfy for the output to render as the neutral template does;
 *   outputs: every value output, whether it is a whole URL, and whether the template itself escapes it;
 *   compared: registry paths compared to a literal.
 */
export function transpileText(text, { syntax, context = 'html', variables = [], names = {} } = {}) {
  if (!SYNTAXES.includes(syntax)) throw new Error(`Unknown template syntax "${syntax}". Known: ${SYNTAXES.join(', ')}`);
  const source = String(text);
  const result = { ok: false, output: null, errors: [], contracts: [], outputs: [], compared: [] };
  const parsed = parsePlaceholders(source);
  const resolved = resolvePlaceholders(parsed.nodes);
  for (const e of [...parsed.errors, ...resolved.errors]) result.errors.push({ construct: 'syntax', message: e.message, raw: e.raw, index: e.index });
  if (result.errors.length) return result;

  const dialect = DIALECTS[syntax] ?? null;
  const refOf = new Map(resolved.refs.map((r) => [r.node, r]));
  const stack = []; // open {% for %} and {% if %} frames
  const edits = [];
  const loops = () => stack.filter((f) => f.kind === 'for');

  /** Target expression for a neutral path at this point of the template. */
  const nameOf = (node, path, registryPath) => {
    const [head, ...rest] = path.split('.');
    const open = loops();
    const at = open.map((f) => f.item).lastIndexOf(head);
    if (at >= 0) {
      if (dialect.scoped && at !== open.length - 1) throw new Reject('nested_loop', `${node.raw} reads the outer loop item "${head}" from inside a nested loop; reaching a parent scope differs between Handlebars implementations and none is recorded.`);
      const sub = rest.join('.');
      const mapped = sub ? names[registryPath] ?? sub : '';
      if (mapped && !TARGET_NAME_RE.test(mapped)) throw new Reject('mapping', `Target name "${mapped}" supplied for ${registryPath} is not a valid variable name.`);
      return dialect.itemName(head, mapped);
    }
    if (dialect.scoped && open.length) throw new Reject('loop_scope', `${node.raw} reads "${path}", which is not a field of the loop item, inside a loop; reaching the root scope differs between Handlebars implementations and none is recorded. Move it outside the loop or copy the value onto each item in the sending code.`);
    const mapped = names[registryPath] ?? path;
    if (!TARGET_NAME_RE.test(mapped)) throw new Reject('mapping', `Target name "${mapped}" supplied for ${registryPath} is not a valid variable name.`);
    return mapped;
  };

  for (const node of parsed.nodes) {
    const ref = refOf.get(node);
    const registryPath = ref?.registryPath ?? null;
    const hit = registryPath ? lookupVariable(variables, registryPath) : null;
    const decl = hit ? hit.item ?? hit.variable : null;
    if (node.kind === 'output') {
      const formats = node.filters.filter((f) => f.name === 'money' || f.name === 'date').map((f) => f.name);
      const isUrl = node.filters.some((f) => f.name === 'url');
      result.outputs.push({ registryPath, context: isUrl ? 'url' : 'text', formats, escaped: syntax === 'shopify-liquid' && context === 'html' && !isUrl && decl?.trusted_html !== true });
    }
    if (node.kind === 'if' && node.op) result.compared.push(registryPath);
    try {
      if (dialect) {
        if (ref && !decl) throw new Reject('undeclared', `${node.raw} refers to "${registryPath}", which the workflow's variable registry does not declare; it cannot be mapped to the target.`);
        const x = {
          type: decl?.type ?? null, trusted: decl?.trusted_html === true, context,
          contract: (c) => result.contracts.push({ ...c, registryPath }),
        };
        if (ref) x.name = nameOf(node, ref.path, registryPath);
        edits.push({ node, text: dialect[node.kind](node, x) });
      }
    } catch (err) {
      if (!(err instanceof Reject)) throw err;
      result.errors.push({ construct: err.construct, message: err.message, raw: node.raw, index: node.index });
    }
    if (node.kind === 'for') stack.push({ kind: 'for', item: node.item });
    else if (node.kind === 'if') stack.push({ kind: 'if' });
    else if (node.kind === 'endfor' || node.kind === 'endif') stack.pop();
  }
  if (result.errors.length) return result;

  let out = source;
  for (const e of edits.sort((a, b) => b.node.index - a.node.index)) out = `${out.slice(0, e.node.index)}${e.text}${out.slice(e.node.index + e.node.raw.length)}`;
  result.contracts = dedupe(result.contracts);
  result.ok = true;
  result.output = out;
  return result;
}

const dedupe = (list) => {
  const seen = new Set();
  return list.filter((c) => { const k = JSON.stringify(c); if (seen.has(k)) return false; seen.add(k); return true; });
};

/**
 * Transpile every part of one email. The parts share one data set, so a value that must arrive formatted
 * (a format contract) may not also be output unformatted or compared to a literal anywhere in the email.
 * @param {{html:string, text:string, subject?:string, preview_text?:string}} parts
 * @param {{syntax:string, variables?:object[], names?:Record<string,string>}} opts
 * @returns {{ok:boolean, html:string|null, text:string|null, subject:string|null, preview_text:string|null,
 *   errors:{part:string, construct:string, message:string, raw:string}[], contracts:object[],
 *   html_outputs:{registryPath:string, context:string, escaped:boolean}[]}}
 */
export function transpileEmail(parts, opts) {
  const res = { ok: false, html: null, text: null, subject: null, preview_text: null, errors: [], contracts: [], html_outputs: [] };
  const done = {};
  for (const part of ['html', 'text', 'subject', 'preview_text']) {
    if (typeof parts[part] !== 'string') continue;
    const r = transpileText(parts[part], { ...opts, context: part === 'html' ? 'html' : 'text' });
    done[part] = r;
    for (const e of r.errors) res.errors.push({ part, construct: e.construct, message: e.message, raw: e.raw });
  }
  const all = Object.values(done);
  const contracts = dedupe(all.flatMap((r) => r.contracts));
  // Conflicts between a format contract and other uses of the same value.
  for (const c of contracts.filter((k) => k.kind === 'format')) {
    const uses = all.flatMap((r) => r.outputs).filter((o) => o.registryPath === c.registryPath);
    if (uses.some((o) => !o.formats.includes(c.format))) res.errors.push({ part: 'email', construct: 'format_conflict', message: `"${c.registryPath}" is output both with and without the ${c.format} filter; on this target the value must arrive already formatted, so both uses would show the formatted text. Use the filter on every output of this variable.`, raw: c.registryPath });
    if (all.some((r) => r.compared.includes(c.registryPath))) res.errors.push({ part: 'email', construct: 'format_conflict', message: `"${c.registryPath}" must arrive already formatted (${c.format}) on this target but is also compared to a literal. Compare a separate numeric variable.`, raw: c.registryPath });
    const others = contracts.filter((k) => k.kind === 'format' && k.registryPath === c.registryPath && JSON.stringify(k) !== JSON.stringify(c));
    if (others.length) res.errors.push({ part: 'email', construct: 'format_conflict', message: `"${c.registryPath}" is output in more than one format; on this target one value cannot arrive formatted two ways.`, raw: c.registryPath });
  }
  res.errors = dedupe(res.errors);
  if (res.errors.length) return res;
  res.ok = true;
  for (const part of Object.keys(done)) res[part] = done[part].output;
  res.contracts = contracts;
  res.html_outputs = dedupe((done.html?.outputs ?? []).map(({ registryPath, context, escaped }) => ({ registryPath, context, escaped })));
  return res;
}

// Neutral placeholder syntax: a restricted Liquid subset (PRD §14.4). One parser shared by the content linter,
// the template linter and the handoff transpilers, so that all three agree on what is allowed.
//
//   Output       {{ customer.first_name }}                      path must exist in the workflow's variable registry
//   Default      {{ customer.first_name | default: "there" }}
//   Filters      money · date: "<format id>" · upcase · truncate: <n> · url · default: "<text>"
//   Conditional  {% if order.tracking_url %} … {% else %} … {% endif %}    presence/boolean, or ONE comparison to a literal
//   Loop         {% for item in order.line_items limit: 5 %} … {% endfor %}   only over registry variables of type array
// Everything else (assign, capture, include, other filters, elsif, unless, nesting deeper than two levels) is rejected.
// Inside a loop, `item.title` resolves to the registry path `order.line_items[].title`.

export const ALLOWED_FILTERS = ['default', 'money', 'date', 'upcase', 'truncate', 'url'];
export const MAX_NESTING = 2;

const PATH = '[a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)*';
const STR = '"[^"]*"|\'[^\']*\'';
const OUTPUT_RE = new RegExp(`^(${PATH})((?:\\s*\\|\\s*[a-z_]+(?:\\s*:\\s*(?:${STR}|-?\\d+))?)*)$`);
const FILTER_RE = new RegExp(`\\|\\s*([a-z_]+)(?:\\s*:\\s*(${STR}|-?\\d+))?`, 'g');
const IF_RE = new RegExp(`^if\\s+(${PATH})(?:\\s*(==|!=|>=|<=|>|<)\\s*(${STR}|-?\\d+(?:\\.\\d+)?|true|false))?$`);
const FOR_RE = new RegExp(`^for\\s+([a-z][a-z0-9_]*)\\s+in\\s+(${PATH})(?:\\s+limit:\\s*(\\d+))?$`);
const unquote = (s) => (s === undefined ? undefined : /^["']/.test(s) ? s.slice(1, -1) : s === 'true' ? true : s === 'false' ? false : Number(s));

/**
 * Tokenise the placeholders in a text.
 * @returns {{nodes: object[], errors: {message:string, raw:string, index:number}[]}}
 *   node kinds: output { path, filters:[{name,arg}], raw, index } · if { path, op?, literal? } · else · endif ·
 *               for { item, source, limit? } · endfor. Every node carries raw and index (offset in the text).
 */
export function parsePlaceholders(text) {
  const nodes = [];
  const errors = [];
  const re = /\{\{([\s\S]*?)\}\}|\{%([\s\S]*?)%\}/g;
  let m;
  while ((m = re.exec(String(text)))) {
    const raw = m[0];
    const index = m.index;
    if (m[1] !== undefined) {
      const body = m[1].trim();
      const om = OUTPUT_RE.exec(body);
      if (!om) { errors.push({ message: `Output is not in the allowed form {{ path | filter }}: ${raw}`, raw, index }); continue; }
      const filters = [];
      let fm;
      FILTER_RE.lastIndex = 0;
      while ((fm = FILTER_RE.exec(om[2]))) filters.push({ name: fm[1], arg: unquote(fm[2]) });
      const bad = filters.find((f) => !ALLOWED_FILTERS.includes(f.name));
      if (bad) { errors.push({ message: `Filter "${bad.name}" is not allowed (allowed: ${ALLOWED_FILTERS.join(', ')}): ${raw}`, raw, index }); continue; }
      const argProblem = filters.find((f) => (['default', 'date'].includes(f.name) && typeof f.arg !== 'string') || (f.name === 'truncate' && typeof f.arg !== 'number') || (['money', 'upcase', 'url'].includes(f.name) && f.arg !== undefined));
      if (argProblem) { errors.push({ message: `Filter "${argProblem.name}" has a missing or unexpected argument: ${raw}`, raw, index }); continue; }
      nodes.push({ kind: 'output', path: om[1], filters, raw, index });
    } else {
      const body = m[2].trim().replace(/\s+/g, ' ');
      let t;
      if ((t = IF_RE.exec(body))) nodes.push({ kind: 'if', path: t[1], ...(t[2] ? { op: t[2], literal: unquote(t[3]) } : {}), raw, index });
      else if (body === 'else') nodes.push({ kind: 'else', raw, index });
      else if (body === 'endif') nodes.push({ kind: 'endif', raw, index });
      else if ((t = FOR_RE.exec(body))) nodes.push({ kind: 'for', item: t[1], source: t[2], ...(t[3] ? { limit: Number(t[3]) } : {}), raw, index });
      else if (body === 'endfor') nodes.push({ kind: 'endfor', raw, index });
      else errors.push({ message: `Tag is not allowed in the neutral syntax (allowed: if/else/endif, for/endfor): ${raw}`, raw, index });
    }
  }
  // A stray "{{" or "{%" that never closes is an error too.
  const stripped = String(text).replace(re, '');
  const stray = /\{\{|\{%|%\}|\}\}/.exec(stripped);
  if (stray) errors.push({ message: `Unbalanced placeholder delimiter "${stray[0]}"`, raw: stray[0], index: -1 });
  return { nodes, errors };
}

/**
 * Check block structure and resolve every variable reference to its registry path.
 * @returns {{refs: {path:string, registryPath:string, node:object, inLoop:boolean, guarded:boolean}[], errors: object[]}}
 *   `guarded` is true when the reference sits inside an {% if %} on the same path (so a missing optional value is handled).
 */
export function resolvePlaceholders(nodes) {
  const refs = [];
  const errors = [];
  const stack = [];
  const loopOf = (name) => [...stack].reverse().find((f) => f.kind === 'for' && f.item === name);
  const toRegistry = (p) => {
    const [head, ...rest] = p.split('.');
    const loop = loopOf(head);
    if (loop) return rest.length ? `${toRegistry(loop.source)}[].${rest.join('.')}` : `${toRegistry(loop.source)}[]`;
    return p;
  };
  const guardedBy = (reg) => stack.some((f) => f.kind === 'if' && !f.inElse && f.registryPath === reg && !f.op);
  for (const node of nodes) {
    if (node.kind === 'output') {
      const reg = toRegistry(node.path);
      refs.push({ path: node.path, registryPath: reg, node, inLoop: stack.some((f) => f.kind === 'for'), guarded: guardedBy(reg) });
    } else if (node.kind === 'if') {
      const reg = toRegistry(node.path);
      refs.push({ path: node.path, registryPath: reg, node, inLoop: stack.some((f) => f.kind === 'for'), guarded: true });
      stack.push({ kind: 'if', registryPath: reg, op: node.op, inElse: false, node });
    } else if (node.kind === 'for') {
      if (node.item === 'forloop') errors.push({ message: 'Loop variable may not be named "forloop".', raw: node.raw, index: node.index });
      const reg = toRegistry(node.source);
      refs.push({ path: node.source, registryPath: reg, node, inLoop: stack.some((f) => f.kind === 'for'), guarded: true });
      stack.push({ kind: 'for', item: node.item, source: node.source, node });
    } else if (node.kind === 'else') {
      const top = stack[stack.length - 1];
      if (!top || top.kind !== 'if' || top.inElse) errors.push({ message: '{% else %} without a matching {% if %}.', raw: node.raw, index: node.index });
      else top.inElse = true;
    } else if (node.kind === 'endif' || node.kind === 'endfor') {
      const want = node.kind === 'endif' ? 'if' : 'for';
      const top = stack[stack.length - 1];
      if (!top || top.kind !== want) errors.push({ message: `${node.raw} does not close a matching {% ${want} %}.`, raw: node.raw, index: node.index });
      else stack.pop();
    }
    if (stack.length > MAX_NESTING) errors.push({ message: `Logic is nested more than ${MAX_NESTING} levels deep.`, raw: node.raw, index: node.index });
  }
  for (const open of stack) errors.push({ message: `${open.node.raw} is never closed.`, raw: open.node.raw, index: open.node.index });
  return { refs, errors };
}

/**
 * Find a registry path in a workflow's `variables` array. `a.b[].c` looks up item `c` of array variable `a.b`.
 * @returns {{variable:object, item:object|null}|null}
 */
export function lookupVariable(variables, registryPath) {
  const [base, sub] = registryPath.split('[].');
  const cleanBase = base.replace(/\[\]$/, '');
  const variable = (variables ?? []).find((v) => v.path === cleanBase);
  if (!variable) return null;
  if (sub === undefined) return { variable, item: null };
  const item = (variable.items ?? []).find((i) => i.path === sub);
  return item ? { variable, item } : null;
}

/** Top-level registry variables referenced by a text (loop items collapse to their array), sorted. */
export function variablesUsed(text) {
  const { nodes } = parsePlaceholders(text);
  const { refs } = resolvePlaceholders(nodes);
  return [...new Set(refs.map((r) => r.registryPath.split('[]')[0]))].sort();
}

/** Every string in a content document that may carry placeholders, with a JSON-pointer-like location. */
export function contentStrings(content) {
  const out = [];
  const walk = (node, loc) => {
    if (typeof node === 'string') out.push({ location: loc, text: node });
    else if (Array.isArray(node)) node.forEach((v, i) => walk(v, `${loc}/${i}`));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!['type', 'id', 'claims', 'variant', 'style', 'columns', 'source', 'if'].includes(k)) walk(v, `${loc}/${k}`);
  };
  for (const k of ['subject', 'preview_text', 'plain_text']) if (typeof content?.[k] === 'string') out.push({ location: `/${k}`, text: content[k] });
  walk(content?.blocks ?? [], '/blocks');
  return out;
}

// Runtime subset (agency plugin runtime profile email/2). When the plan targets the plugin runtimes
// (plan.runtime_profile), copy and templates may use only:
//   {{ path }}  | url  | money  | date: "short"|"long"  then optionally | default: "text"  (one format filter, default last)
//   {% for item in <cart|checkout|order>.line_items limit: N %} … {% endfor %}   N 1–12, no nesting, no if/else.
export const RUNTIME_FILTERS = ['default', 'url', 'money', 'date'];
export const RUNTIME_DATE_FORMATS = ['short', 'long'];
export const RUNTIME_LOOP_SOURCES = ['cart.line_items', 'checkout.line_items', 'order.line_items'];
export const RUNTIME_LOOP_LIMIT = 12;

/** Problems with a text under the runtime subset (empty when it is runtime-safe). */
export function runtimeSyntaxProblems(text) {
  const { nodes, errors } = parsePlaceholders(text);
  const problems = errors.map((e) => e.message);
  let depth = 0;
  for (const n of nodes) {
    if (n.kind === 'output') {
      const names = n.filters.map((f) => f.name);
      const bad = names.find((f) => !RUNTIME_FILTERS.includes(f));
      if (bad) problems.push(`Filter "${bad}" is not executed by the plugin runtime: ${n.raw}`);
      const formats = names.filter((f) => f !== 'default');
      if (formats.length > 1) problems.push(`Only one of url, money, date may be applied: ${n.raw}`);
      if (names.includes('default') && names.indexOf('default') !== names.length - 1) problems.push(`default must be the last filter: ${n.raw}`);
      if (names.filter((f) => f === 'default').length > 1) problems.push(`default may appear once: ${n.raw}`);
      const date = n.filters.find((f) => f.name === 'date');
      if (date && !RUNTIME_DATE_FORMATS.includes(date.arg)) problems.push(`date takes "short" or "long" in the plugin runtime: ${n.raw}`);
      if (n.path.startsWith('item.') && depth === 0) problems.push(`item.* is only available inside a loop: ${n.raw}`);
    } else if (n.kind === 'if' || n.kind === 'else' || n.kind === 'endif') {
      problems.push(`Conditionals are not executed by the plugin runtime; use | default instead: ${n.raw}`);
    } else if (n.kind === 'for') {
      if (depth > 0) problems.push(`Loops cannot nest in the plugin runtime: ${n.raw}`);
      if (n.item !== 'item') problems.push(`The loop variable must be named item: ${n.raw}`);
      if (!RUNTIME_LOOP_SOURCES.includes(n.source)) problems.push(`The plugin runtime loops only over ${RUNTIME_LOOP_SOURCES.join(', ')}: ${n.raw}`);
      if (!(n.limit >= 1 && n.limit <= RUNTIME_LOOP_LIMIT)) problems.push(`A loop needs limit: 1–${RUNTIME_LOOP_LIMIT}: ${n.raw}`);
      depth++;
    } else if (n.kind === 'endfor') depth = Math.max(0, depth - 1);
  }
  return problems;
}

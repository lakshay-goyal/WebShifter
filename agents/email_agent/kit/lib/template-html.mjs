// A small, dependency-free HTML reader for compiled email HTML (MJML output plus raw snippets).
// It exists so that the linter works without a browser and without relying on transitive packages.
// Placeholders ({{ … }}, {% … %}) are masked before tokenising, so quotes and angle brackets inside them
// cannot confuse the tag reader; where each one lands (text, attribute value, tag, style) is then known exactly.

const OPEN = '';
const CLOSE = '';
const MASK_RE = /(\d+)/g;
const PLACEHOLDER_RE = /\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g;
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW_TEXT = new Set(['style', 'script', 'title', 'textarea']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', times: '×', middot: '·', bull: '•', zwnj: '‌', zwj: '‍', shy: '­' };

export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Replace every placeholder with an opaque marker. → { masked, list: raw placeholder strings by marker number } */
export function mask(html) {
  const list = [];
  const masked = String(html).replace(PLACEHOLDER_RE, (raw) => { list.push(raw); return `${OPEN}${list.length - 1}${CLOSE}`; });
  return { masked, list };
}
export const unmask = (s, list) => String(s).replace(MASK_RE, (m, i) => list[Number(i)] ?? m);
export const maskIds = (s) => [...String(s).matchAll(MASK_RE)].map((m) => Number(m[1]));
export const stripMasks = (s) => String(s).replace(MASK_RE, '');

/** Parse a style attribute into a Map of lowercase property → value (without !important). Later declarations win. */
export function parseStyle(text) {
  const out = new Map();
  for (const decl of String(text ?? '').split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    if (prop) out.set(prop, decl.slice(i + 1).replace(/!important/i, '').trim());
  }
  return out;
}

function parseAttrs(text) {
  const attrs = {};
  const order = [];
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(text))) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    if (!(name in attrs)) { attrs[name] = value; order.push(name); }
  }
  return { attrs, order };
}

/**
 * Tokenise masked HTML. Downlevel-hidden conditional comments (<!--[if mso]> … <![endif]-->) are tokenised too,
 * with `cond` set to their expression, because Outlook reads them as markup.
 * Token: { type:'open'|'close'|'text'|'comment'|'doctype', name?, attrs?, attrOrder?, text?, raw, cond }
 */
export function tokenize(masked, cond = null, out = []) {
  let i = 0;
  const n = masked.length;
  const pushText = (text) => { if (text) out.push({ type: 'text', text, raw: text, cond }); };
  while (i < n) {
    const lt = masked.indexOf('<', i);
    if (lt < 0) { pushText(masked.slice(i)); break; }
    if (lt > i) pushText(masked.slice(i, lt));
    if (masked.startsWith('<!--', lt)) {
      const end = masked.indexOf('-->', lt + 4);
      const stop = end < 0 ? n : end + 3;
      const body = masked.slice(lt + 4, end < 0 ? n : end);
      const hidden = /^\[if ([^\]]+)\]>([\s\S]*)<!\[endif\]$/.exec(body);
      if (hidden && !/^\[if [^\]]+\]><!$/.test(body)) {
        out.push({ type: 'comment', text: `[if ${hidden[1]}]`, raw: masked.slice(lt, stop), cond, conditional: hidden[1] });
        tokenize(hidden[2], hidden[1].trim(), out);
        out.push({ type: 'comment', text: '[endif]', raw: '', cond, conditionalEnd: true });
      } else out.push({ type: 'comment', text: body, raw: masked.slice(lt, stop), cond });
      i = stop;
      continue;
    }
    if (/^<!doctype/i.test(masked.slice(lt, lt + 9))) {
      const end = masked.indexOf('>', lt);
      const stop = end < 0 ? n : end + 1;
      out.push({ type: 'doctype', text: masked.slice(lt + 2, stop - 1).trim(), raw: masked.slice(lt, stop), cond });
      i = stop;
      continue;
    }
    const tag = /^<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/.exec(masked.slice(lt, lt + 20000));
    if (!tag) { pushText('<'); i = lt + 1; continue; }
    const name = tag[2].toLowerCase();
    if (tag[1]) out.push({ type: 'close', name, raw: tag[0], cond });
    else {
      const selfClosing = /\/\s*$/.test(tag[3]);
      const { attrs, order } = parseAttrs(selfClosing ? tag[3].replace(/\/\s*$/, '') : tag[3]);
      out.push({ type: 'open', name, attrs, attrOrder: order, selfClosing, raw: tag[0], cond });
      if (RAW_TEXT.has(name) && !selfClosing) {
        const closeRe = new RegExp(`</${name}\\s*>`, 'i');
        const rest = masked.slice(lt + tag[0].length);
        const cm = closeRe.exec(rest);
        const body = cm ? rest.slice(0, cm.index) : rest;
        if (body) out.push({ type: 'text', text: body, raw: body, cond, rawText: name });
        out.push({ type: 'close', name, raw: cm ? cm[0] : '', cond });
        i = lt + tag[0].length + body.length + (cm ? cm[0].length : 0);
        continue;
      }
    }
    i = lt + tag[0].length;
  }
  return out;
}

/**
 * Parse compiled HTML into a light tree of the markup every client reads (conditional-comment markup is kept
 * separately in `msoTokens`).
 * Element: { name, attrs, attrOrder, style:Map, classes:string[], parent, children:(Element|{text})[], index }
 */
export function parseHtml(html) {
  const { masked, list } = mask(html);
  const tokens = tokenize(masked);
  const root = { name: '#root', attrs: {}, attrOrder: [], style: new Map(), classes: [], parent: null, children: [], index: -1 };
  const elements = [];
  const styles = [];
  const comments = [];
  const msoTokens = [];
  let cur = root;
  let doctype = null;
  let firstTokenIsDoctype = false;
  tokens.forEach((tok, ti) => {
    if (tok.type === 'doctype') { doctype = tok.text; if (!tokens.slice(0, ti).some((t) => t.type !== 'text' || t.text.trim())) firstTokenIsDoctype = true; return; }
    if (tok.type === 'comment') { comments.push(tok); return; }
    if (tok.cond) {
      if (tok.type === 'text' && tok.rawText === 'style') styles.push({ css: tok.text, cond: tok.cond, attrs: {} });
      msoTokens.push(tok);
      return;
    }
    if (tok.type === 'text') {
      if (tok.rawText === 'style') styles.push({ css: tok.text, cond: null, attrs: cur.attrs });
      cur.children.push({ text: tok.text, parent: cur, rawText: tok.rawText ?? null });
      return;
    }
    if (tok.type === 'open') {
      const el = { name: tok.name, attrs: tok.attrs, attrOrder: tok.attrOrder, style: parseStyle(tok.attrs.style), classes: (tok.attrs.class ?? '').split(/\s+/).filter(Boolean), parent: cur, children: [], index: elements.length };
      cur.children.push(el);
      elements.push(el);
      if (!VOID.has(tok.name) && !tok.selfClosing) cur = el;
      return;
    }
    // close: pop to the matching open element, if there is one
    let p = cur;
    while (p && p !== root && p.name !== tok.name) p = p.parent;
    if (p && p !== root) cur = p.parent;
  });
  return { masked, list, tokens, root, elements, styles, comments, msoTokens, doctype, firstTokenIsDoctype };
}

export const isElement = (node) => node && typeof node.name === 'string';

/** Concatenated text of an element (masked placeholders kept as markers), without style/script/title content. */
export function textOf(node) {
  if (!isElement(node)) return node.rawText && node.rawText !== 'title' ? '' : node.text;
  let s = '';
  for (const c of node.children) s += textOf(c);
  if (['br', 'p', 'div', 'td', 'tr', 'li', 'h1', 'h2', 'h3', 'h4'].includes(node.name)) s += ' ';
  return s;
}

export function closest(el, pred) {
  for (let p = el; p && p.name !== '#root'; p = p.parent) if (pred(p)) return p;
  return null;
}
export const hasClass = (el, cls) => el.classes.includes(cls);
export const ancestors = (el) => { const out = []; for (let p = el.parent; p && p.name !== '#root'; p = p.parent) out.push(p); return out; };

/** Nearest inline value of a style property, walking up from the element (inclusive). */
export function inheritedStyle(el, prop) {
  for (let p = el; p && p.name !== '#root'; p = p.parent) { const v = p.style.get(prop); if (v !== undefined && v !== 'inherit') return v; }
  return undefined;
}

/** Whether an element hides its content (SEC-7): display:none, visibility:hidden, zero size or zero opacity. */
export function hidesContent(el) {
  const s = el.style;
  const zero = (v) => v !== undefined && /^0(?:px|pt|em|%)?$/.test(v.trim());
  return s.get('display') === 'none' || s.get('visibility') === 'hidden' || s.get('mso-hide') === 'all' || zero(s.get('max-height')) || zero(s.get('opacity'))
    || (zero(s.get('height')) && s.get('overflow') === 'hidden') || 'hidden' in el.attrs;
}

/** Every text node with its nearest element, in document order. */
export function textNodes(root) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children) {
      if (isElement(c)) walk(c);
      else if (!c.rawText) out.push({ text: c.text, el: node });
    }
  };
  walk(root);
  return out;
}

/** Split CSS into top-level rules: { selector, body, media:null|string } with @media blocks flattened one level. */
export function parseCss(css) {
  const rules = [];
  const text = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
  const read = (src, media) => {
    let i = 0;
    while (i < src.length) {
      const open = src.indexOf('{', i);
      if (open < 0) {
        const tail = src.slice(i).trim();
        if (tail) for (const stmt of tail.split(';')) if (stmt.trim()) rules.push({ selector: stmt.trim(), body: '', media, statement: true });
        break;
      }
      let head = src.slice(i, open).trim();
      const semi = head.lastIndexOf(';');
      if (semi >= 0) { for (const stmt of head.slice(0, semi).split(';')) if (stmt.trim()) rules.push({ selector: stmt.trim(), body: '', media, statement: true }); head = head.slice(semi + 1).trim(); }
      let depth = 1;
      let j = open + 1;
      while (j < src.length && depth > 0) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      const body = src.slice(open + 1, j - 1);
      if (/^@(media|supports)/i.test(head)) read(body, media ? `${media} ${head}` : head);
      else rules.push({ selector: head, body, media });
      i = j;
    }
  };
  read(text, null);
  return rules;
}

/** Normalise whitespace for text comparison. */
export const squash = (s) => String(s).replace(/[\s ]+/g, ' ').trim();

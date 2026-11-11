// Static template linter: every rule of PRD §20 that can be decided from the files alone, with the PRD's IDs and
// severities, plus the toolkit's own source checks (prefix TPL-, TIER-). Works without a browser; the rendered checks
// that need Chromium live in template-browser.mjs and are reported as skipped when it cannot launch.
//
// Toolkit check IDs (not PRD rules):
//   TPL-01 strict MJML compile error          TPL-02 email.html / email.txt is not the current build output
//   TPL-03 a required input is missing        TPL-04 theme include missing, or styling defined in the source
//   TPL-05 literal colour in the source       TPL-06 font name in the source        TPL-07 literal font size in the source
//   TPL-08 mj-class the theme does not define TPL-09 unknown ek-theme() key         TPL-10 browser checks skipped
//   TPL-11 header no longer matches the logo token                                  TPL-12 logic tag directly inside a table
//   TIER-01 more images than the tier allows  TIER-02 more calls to action than the tier allows  TIER-03 motion not in the plan
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parse as parseColor, wcagContrast } from 'culori';
import { parsePlaceholders, resolvePlaceholders, lookupVariable, variablesUsed } from './placeholders.mjs';
import { FOOTER_VARIABLES, TIER_BUDGET_BYTES, HTML_HARD_LIMIT_BYTES, STYLE_BLOCK_LIMIT_BYTES } from './reserved.mjs';
import { tfinding, compileSource, loadEmailContext, renderPlainText, themeClasses, TEXT_WIDTH, THEME_REL } from './template.mjs';
import { parseHtml, parseStyle, parseCss, textOf, textNodes, closest, hasClass, hidesContent, inheritedStyle, isElement, unmask, maskIds, stripMasks, decodeEntities, squash } from './template-html.mjs';
import { renderFixture } from './template-render.mjs';

const require = createRequire(import.meta.url);
const CAP = 5;

// ───────────────────────────── shared helpers ─────────────────────────────

const lineOf = (text, index) => text.slice(0, Math.max(0, index)).split('\n').length;
const short = (s, n = 90) => { const t = squash(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const px = (v) => { const m = /^(-?\d+(?:\.\d+)?)px$/.exec(String(v ?? '').trim()); return m ? Number(m[1]) : null; };
const tok = (t) => t?.$value;

/** Canonical form of the placeholders in a text, so that quote style and spacing do not matter in comparisons. */
export function canon(text) {
  return String(text).replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, (raw) => {
    const { nodes } = parsePlaceholders(raw);
    const n = nodes[0];
    if (!n) return raw.replace(/\s+/g, ' ');
    if (n.kind === 'output') return `{{${n.path}${n.filters.map((f) => `|${f.name}${f.arg === undefined ? '' : `:${JSON.stringify(f.arg)}`}`).join('')}}}`;
    if (n.kind === 'if') return `{%if ${n.path}${n.op ? ` ${n.op} ${JSON.stringify(n.literal)}` : ''}%}`;
    if (n.kind === 'for') return `{%for ${n.item} in ${n.source}${n.limit ? ` limit:${n.limit}` : ''}%}`;
    return `{%${n.kind}%}`;
  });
}
const norm = (text) => squash(canon(decodeEntities(text)));

/** Blank out ordinary comments (keeping offsets); conditional comments stay because clients read them. */
const blankComments = (text) => text.replace(/<!--(?!\[if |<!\[endif\])[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));

/** Unsupported-client note from the caniemail data set (PRD [EM-8], [EM-21]). */
let caniemailData = null;
function unsupportedIn(slug) {
  try {
    caniemailData ??= require('caniemail/caniemail.json').data;
    const f = caniemailData.find((x) => x.slug === slug);
    if (!f) return '';
    const key = { gmail: ['desktop-webmail', 'ios', 'android'], outlook: ['windows', 'outlook-com'], 'apple-mail': ['macos', 'ios'], yahoo: ['desktop-webmail'] };
    const bad = [];
    for (const [client, platforms] of Object.entries(key)) for (const p of platforms) {
      const st = f.stats?.[client]?.[p];
      const last = st ? String(Object.values(st).at(-1)) : '';
      if (last && !last.startsWith('y')) bad.push(`${client} ${p}${last.startsWith('a') ? ' (partial)' : ''}`);
    }
    return bad.length ? ` Not supported in: ${bad.join(', ')} (caniemail ${slug}).` : '';
  } catch { return ''; }
}

/** Collects findings for one email, capping repeats of the same check. */
function collector(t) {
  const list = [];
  const counts = new Map();
  const add = (artifact) => (check, severity, message, extra = {}) => {
    const n = (counts.get(check) ?? 0) + 1;
    counts.set(check, n);
    if (n > CAP) return;
    list.push(tfinding({ check, severity, artifact, message: n === CAP ? `${message} (further ${check} findings for this email are not listed)` : message, ...extra }));
  };
  return { list, source: add(t.source), html: add(t.html), txt: add(t.txt) };
}

function walkBlocks(blocks, fn) {
  for (const b of blocks ?? []) {
    fn(b);
    if (b.type === 'conditional') { walkBlocks(b.blocks, fn); walkBlocks(b.else, fn); }
  }
}

/** Strings a content file expects to be readable as live text in the HTML. */
function contentTexts(content) {
  const out = [];
  walkBlocks(content?.blocks, (b) => {
    const push = (kind, text) => { if (typeof text === 'string' && text.trim()) out.push({ kind, text }); };
    if (b.type === 'heading') push('heading', b.text);
    else if (b.type === 'paragraph') push('paragraph', b.text);
    else if (b.type === 'button' || b.type === 'text_link') push('call to action', b.label);
    else if (b.type === 'key_value') for (const r of b.rows ?? []) { push('label', r.label); push('value', r.value); }
    else if (b.type === 'list') for (const i of b.items ?? []) push('list item', i);
    else if (b.type === 'code') { push('code', b.value); push('code label', b.label); }
    else if (b.type === 'hero') { push('heading', b.heading); push('paragraph', b.text); }
    else if (b.type === 'signature') { push('signature', b.name); push('signature', b.role); push('signature', b.text); }
    else if (b.type === 'product_row') push('call to action', b.cta_label);
  });
  return out;
}

const ctaHrefs = (content) => { const out = []; walkBlocks(content?.blocks, (b) => { if ((b.type === 'button' || b.type === 'text_link') && b.href) out.push(b.href); }); return out; };
const hasBlock = (content, type) => { let hit = false; walkBlocks(content?.blocks, (b) => { if (b.type === type) hit = true; }); return hit; };

const hostOf = (url) => { const m = /^https?:\/\/([^/?#:\s]+)/i.exec(url); return m ? m[1].toLowerCase() : null; };
const onAllowList = (host, domains) => !!host && (domains ?? []).some((d) => { const dom = String(d).toLowerCase().replace(/^\*\./, ''); return host === dom || host.endsWith(`.${dom}`); });
const allowList = (sc) => { const d = sc.profile?.link_domains; return Array.isArray(d) ? d : Array.isArray(d?.value) ? d.value : []; };

const SHORTENERS = new Set(['bit.ly', 'bitly.com', 't.co', 'tinyurl.com', 'goo.gl', 'ow.ly', 'buff.ly', 'is.gd', 'rebrand.ly', 'cutt.ly', 'lnkd.in', 'shorturl.at', 'rb.gy', 'tiny.cc', 'bl.ink', 't.ly', 's.id', 'v.gd', 'soo.gd', 'shorte.st', 'trib.al', 'dlvr.it', 'short.io', 'tiny.one', 'qr.ae', 'adf.ly', 'fb.me', 'youtu.be', 'amzn.to', 'g.co', 'aka.ms', 'hubs.ly', 'mcaf.ee', 'smarturl.it']);
const GENERIC_FONTS = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace']);
const SYSTEM_FONTS = new Set(['arial', 'arial black', 'helvetica', 'helvetica neue', 'georgia', 'times new roman', 'times', 'courier new', 'courier', 'verdana', 'tahoma', 'trebuchet ms', 'segoe ui', 'lucida sans unicode', 'lucida grande', 'lucida console', 'palatino', 'palatino linotype', 'book antiqua', 'garamond', 'impact', 'century gothic', 'geneva', 'optima', 'cambria', 'calibri', 'candara', 'consolas', 'menlo', 'monaco', 'roboto', 'san francisco', '-apple-system', 'blinkmacsystemfont', 'system-ui', 'gill sans', 'baskerville', 'didot', 'futura', 'avenir', 'avenir next', 'hoefler text', 'andale mono', 'comic sans ms', 'ms sans serif', 'ms serif']);
const COMMON_TLDS = 'com|net|org|io|co|shop|store|app|dev|info|biz|me|test|example|uk|de|fr|es|it|nl|eu|ca|us|au|nz|ie|se|no|dk|fi|ch|at|be|pl|pt|jp|in|br|mx';
const VAGUE_LINK = /^(click here|click|here|read more|more|learn more|this link|link|tap here|go)$/i;
const URL_ATTRS = new Set(['href', 'src', 'background', 'poster', 'action', 'srcset']);
const FORBIDDEN_TAGS = new Set(['script', 'form', 'iframe', 'object', 'embed', 'video', 'audio']);
const TIER_IMAGES = { T1: 2, T2: 3, T3: 8, T4: 1 };
const TIER_SECONDARY = { T1: 0, T2: 1, T3: 3, T4: 0 };
const SECURITY_SCENARIOS = new Set(['password_reset', 'email_verification']);

// ───────────────────────────── source checks ─────────────────────────────

/** Theme indirection (PRD §14.3, blueprint TB-4): a source holds structure and words, never design values. */
function checkSourceIndirection(source, sc, c) {
  const text = blankComments(source).replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\b(href|src|path|srcset|background-url)\s*=\s*"[^"]*"/g, (m) => m.replace(/[^\n]/g, ' '));
  // Design values are looked for inside tags only (attributes and style declarations), never in the words of the email.
  const tags = [...text.matchAll(/<[a-zA-Z][^<>]*>/g)];
  const each = (re, fn) => { for (const tag of tags) { const r = new RegExp(re.source, 'g'); let m; while ((m = r.exec(tag[0]))) fn(m, `line ${lineOf(text, tag.index + m.index)}`); } };
  const fix = 'Remove the value and use an mj-class (or a raw ek- class) from the theme; see skills/email-template-builder/references/tier-layouts.md.';
  each(/(?<![&\w/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/, (m, at) => c.source('TPL-05', 'critical', `Literal colour ${m[0]} in the source. Colours come only from the theme.`, { location: at, recommended_fix: fix }));
  each(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/, (m, at) => c.source('TPL-05', 'critical', `Literal colour function ${m[0]}…) in the source. Colours come only from the theme.`, { location: at, recommended_fix: fix }));
  each(/\s((?:container-|inner-)?background-color|border-color|color|bgcolor)\s*=\s*"(?!ek-theme\()([^"#]*)"/, (m, at) => c.source('TPL-05', 'critical', `Colour attribute ${m[1]}="${m[2]}" in the source. Colours come only from the theme.`, { location: at, recommended_fix: fix }));
  each(/[";\s](color|background(?:-color)?)\s*:\s*(?!ek-theme\()([a-zA-Z]+)\b/, (m, at) => { if (!['inherit', 'transparent', 'currentcolor', 'none'].includes(m[2].toLowerCase())) c.source('TPL-05', 'critical', `Colour declaration ${m[1]}:${m[2]} in the source. Colours come only from the theme.`, { location: at, recommended_fix: fix }); });
  each(/\bfont-family\s*(?:=\s*"|:\s*)(?!ek-theme\()([^";]*)/, (m, at) => c.source('TPL-06', 'critical', `Font name in the source (font-family ${short(m[1], 40)}). Fonts come only from the theme.`, { location: at, recommended_fix: fix }));
  each(/^<font\b[^>]*\bface\s*=/, (m, at) => c.source('TPL-06', 'critical', 'A <font face> element in the source. Fonts come only from the theme.', { location: at, recommended_fix: fix }));
  each(/\b(font-size|line-height)\s*(?:=\s*"|:\s*)(?!ek-theme\()([^";]*)/, (m, at) => c.source('TPL-07', 'critical', `Literal ${m[1]} (${short(m[2], 20)}) in the source. Type sizes come only from the theme.`, { location: at, recommended_fix: fix }));
  each(/^<(mj-attributes|mj-style|mj-font|mj-class|mj-html-attributes)\b/, (m, at) => c.source('TPL-04', 'critical', `<${m[1]}> in the source defines styling outside the theme.`, { location: at, recommended_fix: 'Delete it. Styling belongs to design/theme.mjml, which the toolkit generates from the email tokens.' }));
  const includes = [...blankComments(source).matchAll(/<mj-include\b[^>]*>/g)];
  for (const inc of includes.slice(1)) c.source('TPL-04', 'critical', 'More than one <mj-include> in the source. The theme include is the only one allowed.', { location: `line ${lineOf(source, inc.index)}` });
  if (sc.theme) {
    const known = themeClasses(sc.theme);
    each(/\bmj-class\s*=\s*"([^"]*)"/, (m, at) => {
      for (const name of m[1].split(/\s+/).filter(Boolean)) if (!known.has(name)) c.source('TPL-08', 'warning', `mj-class "${name}" is not defined by the theme, so MJML ignores it and default styling is used.`, { location: at, recommended_fix: `Use one of: ${[...known].join(', ')}.` });
    });
  }
}

/** P-01, P-02, P-05 on the source text (line numbers), independent of whether it compiles. */
function checkSourcePlaceholders(source, ec, c) {
  const text = blankComments(source);
  const { nodes, errors } = parsePlaceholders(text);
  for (const e of errors) c.source('P-02', 'critical', e.message, { location: e.index >= 0 ? `line ${lineOf(text, e.index)}` : '', recommended_fix: 'Use only the neutral syntax in skills/email-template-builder/references/placeholder-syntax.md.' });
  const res = resolvePlaceholders(nodes);
  for (const e of res.errors) c.source('P-02', 'critical', e.message, { location: e.index >= 0 ? `line ${lineOf(text, e.index)}` : '', recommended_fix: 'Close every {% if %} and {% for %} in order; nest at most two levels.' });
  if (!ec.workflow) return res.refs;
  for (const r of res.refs) {
    const at = `line ${lineOf(text, r.node.index)}`;
    const hit = lookupVariable(ec.variables, r.registryPath);
    if (!hit) {
      c.source('P-01', 'critical', `${r.node.raw} uses "${r.registryPath}", which is not declared in the variable registry of ${ec.workflow.workflow_id}.`, { location: at, recommended_fix: 'Use a variable the workflow declares (copy the placeholder exactly from the content file). A missing variable is added by email-workflow-generator, never invented here.' });
      continue;
    }
    if (r.node.kind === 'for' && hit.variable.type !== 'array') c.source('P-02', 'critical', `${r.node.raw} loops over "${r.registryPath}", which is not an array variable.`, { location: at });
    if (r.node.kind !== 'output') continue;
    const spec = hit.item ?? hit.variable;
    const optional = spec.required === false || (hit.item && hit.variable.required === false && !r.inLoop);
    if (optional && !r.guarded && !r.node.filters.some((f) => f.name === 'default')) {
      c.source('P-05', 'critical', `${r.node.raw} is optional in the registry but has no fallback and no surrounding {% if %}.`, { location: at, recommended_fix: `Write {{ ${r.path} | default: "…" }} with the fallback text from the content file, or wrap the block in {% if ${r.path} %} … {% endif %}.` });
    }
  }
  return res.refs;
}

// ───────────────────────────── compiled HTML checks ─────────────────────────────

function visibleText(doc) {
  const body = doc.elements.find((e) => e.name === 'body');
  if (!body) return [];
  const onlyLogic = (text) => !squash(text.replace(/\uE000(\d+)\uE001/g, (m, i) => ((doc.list[Number(i)] ?? '').startsWith('{%') ? '' : m)));
  const blank = (text) => !decodeEntities(text).replace(/[\s\u00a0\u200a\u200b\u200c\u200d\u2060\ufeff\u00ad]+/g, '');
  return textNodes(body).filter((n) => !blank(n.text) && !onlyLogic(n.text) && !closest(n.el, hidesContent) && !closest(n.el, (e) => ['style', 'script', 'title', 'head'].includes(e.name)));
}

function backgroundOf(el) {
  for (let p = el; p && p.name !== '#root'; p = p.parent) {
    const bc = p.style.get('background-color');
    if (bc && bc !== 'transparent' && bc !== 'inherit') return { value: bc, el: p };
    const bg = p.style.get('background');
    if (bg && bg !== 'none' && bg !== 'transparent') {
      if (/url\(|gradient\(/.test(bg)) return { value: null, el: p };
      return { value: bg.split(/\s+/)[0], el: p };
    }
    if (p.attrs.bgcolor) return { value: p.attrs.bgcolor, el: p };
  }
  return null;
}

const describe = (el, list) => short(unmask(`<${el.name}${el.attrs.class ? ` class="${el.attrs.class}"` : ''}${el.attrs.href !== undefined ? ` href="${el.attrs.href}"` : ''}${el.attrs.src !== undefined ? ` src="${el.attrs.src}"` : ''}>`, list), 100);

function checkStructure(doc, sc, ec, t, c) {
  const { elements, list } = doc;
  const html = elements.find((e) => e.name === 'html');
  const head = elements.find((e) => e.name === 'head');
  const body = elements.find((e) => e.name === 'body');
  const inHead = (e) => !!closest(e, (p) => p === head);
  const content = ec.content;

  // H-01
  if (!doc.firstTokenIsDoctype || !/^doctype\s+html$/i.test(doc.doctype ?? '')) c.html('H-01', 'critical', 'The document does not start with the HTML5 doctype.', { recommended_fix: 'Do not edit email.html; rebuild from the source.' });
  if (content) {
    const wantDir = content.dir ?? 'ltr';
    if ((html?.attrs.lang ?? '').toLowerCase() !== String(content.lang).toLowerCase() || html?.attrs.dir !== wantDir) {
      c.html('H-01', 'critical', `<html> has lang="${html?.attrs.lang ?? ''}" dir="${html?.attrs.dir ?? ''}", but the content file says lang="${content.lang}" dir="${wantDir}".`, { recommended_fix: `Set <mjml lang="${content.lang}" dir="${wantDir}"> in the source.` });
    }
  }
  // H-02
  const metas = elements.filter((e) => e.name === 'meta');
  const charset = metas.some((m) => /utf-8/i.test(m.attrs.charset ?? '') || (/content-type/i.test(m.attrs['http-equiv'] ?? '') && /charset=utf-8/i.test(m.attrs.content ?? '')));
  if (!charset) c.html('H-02', 'warning', 'No UTF-8 charset meta element.');
  if (!metas.some((m) => m.attrs.name === 'viewport' && /width=device-width/.test(m.attrs.content ?? ''))) c.html('H-02', 'warning', 'No viewport meta element.');
  const titleEl = elements.find((e) => e.name === 'title');
  const title = titleEl ? unmask(titleEl.children.map((x) => x.text ?? '').join(''), list) : '';
  if (!title.trim()) c.html('H-02', 'warning', 'The <title> is empty.', { recommended_fix: 'Set <mj-title> to the subject from the content file.' });
  else if (content && norm(title) !== norm(content.subject)) c.html('H-02', 'warning', `The <title> ("${short(title, 60)}") differs from the subject in the content file ("${short(content.subject, 60)}").`, { recommended_fix: 'Copy the subject into <mj-title>. Write & as &amp;, " as &quot; and use single quotes inside placeholder filters.' });
  if (/"/.test(title)) c.html('H-02', 'warning', 'The <mj-title> contains a raw double quote, which breaks the aria-label attribute MJML generates from it.', { recommended_fix: 'In <mj-title> write a literal quote as &quot; and use single quotes inside placeholder filters.' });
  // H-03
  for (const name of ['color-scheme', 'supported-color-schemes']) {
    const m = metas.find((x) => x.attrs.name === name);
    if (!m || !/light/.test(m.attrs.content ?? '') || !/dark/.test(m.attrs.content ?? '')) c.html('H-03', 'warning', `Missing <meta name="${name}" content="light dark">.`, { recommended_fix: `It comes from the theme: regenerate ${THEME_REL} and rebuild.` });
  }
  // H-04
  if (!doc.msoTokens.some((x) => x.type === 'open' && x.name === 'o:pixelsperinch')) c.html('H-04', 'info', 'No MSO conditional block setting pixel density for Outlook.');
  // H-05 and SEC-7
  const hidden = elements.filter((e) => body && closest(e, (p) => p === body) && hidesContent(e) && !closest(e.parent, hidesContent));
  const previewEl = hidden.find((e) => squash(stripMasks(textOf(e))) || maskIds(textOf(e)).length);
  if (!previewEl) c.html('H-05', 'warning', 'No hidden preview text.', { recommended_fix: 'Add <mj-preview> with the preview_text from the content file.' });
  else if (content && norm(unmask(textOf(previewEl), list)) !== norm(content.preview_text)) c.html('H-05', 'warning', `The preview text ("${short(unmask(textOf(previewEl), list), 60)}") differs from preview_text in the content file.`, { recommended_fix: 'Copy preview_text into <mj-preview> exactly.' });
  for (const e of hidden) {
    if (e === previewEl) continue;
    const hasContent = squash(textOf(e)) || e.name === 'img' || elements.some((x) => x.name === 'img' && closest(x, (p) => p === e));
    if (hasContent) c.html('SEC-7', 'critical', `Content is hidden with CSS outside the preview-text block: ${describe(e, list)}.`, { recommended_fix: 'Remove the hidden content. Only the preview text may be hidden (hidden content can cause a message to be marked as spam).' });
  }
  // H-06
  for (const x of doc.tokens) {
    if (x.type !== 'open') continue;
    if (FORBIDDEN_TAGS.has(x.name)) c.html('H-06', 'critical', `<${x.name}> is not allowed in email.`, { location: short(unmask(x.raw, list)), recommended_fix: 'Remove it. Email clients do not run scripts or accept forms and embedded media.' });
    for (const a of x.attrOrder) if (/^on[a-z]+$/.test(a)) c.html('H-06', 'critical', `Event-handler attribute ${a} on <${x.name}>.`, { location: short(unmask(x.raw, list)), recommended_fix: 'Remove the attribute.' });
  }
  // H-07 / T-02: MJML's font block (a <link> plus the same URL in an @import-only style block) is the one allowed form.
  const importOnly = doc.styles.filter((s) => { const r = parseCss(s.css); return r.length && r.every((x) => x.statement && /^@import/i.test(x.selector)); });
  const fontUrls = new Set(importOnly.flatMap((s) => [...s.css.matchAll(/@import\s+url\(\s*['"]?([^'")\s]+)/gi)].map((m) => m[1])));
  for (const l of elements.filter((e) => e.name === 'link' && /stylesheet/i.test(e.attrs.rel ?? ''))) {
    if (!fontUrls.has(l.attrs.href)) c.html('H-07', 'critical', `External stylesheet: ${short(l.attrs.href ?? '', 70)}.`, { recommended_fix: 'Remove it. Web fonts are declared only through the theme.' });
  }
  const linkUrls = new Set(elements.filter((e) => e.name === 'link').map((l) => l.attrs.href));
  for (const s of doc.styles) for (const m of s.css.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/gi)) {
    if (!(importOnly.includes(s) && linkUrls.has(m[1]))) c.html('H-07', 'critical', `@import in a <style> block: ${short(m[1], 70)}.`, { recommended_fix: 'Remove it. Web fonts are declared only through the theme.' });
  }
  for (const s of doc.styles) for (const r of parseCss(s.css)) {
    if (/^@font-face/i.test(r.selector) && !r.media) c.html('T-02', 'warning', '@font-face outside a media query: clients without web-font support may mis-handle it.', { recommended_fix: 'Declare web fonts only through the theme (MJML font block).' });
  }
  return { html, head, body, inHead, titleEl, previewEl };
}

function checkLayoutAndCss(doc, sc, ec, t, c, ctx) {
  const { elements, list } = doc;
  const { body } = ctx;
  const width = tok(sc.tokens?.layout?.contentWidth)?.value ?? 600;
  const inBody = elements.filter((e) => body && closest(e, (p) => p === body));
  // L-01
  if (!inBody.some((e) => e.name === 'table')) c.html('L-01', 'critical', 'The layout is not table-based.', { recommended_fix: 'Build the body from mj-section / mj-column components.' });
  if (!doc.msoTokens.some((x) => x.type === 'open' && x.name === 'table' && /mso/i.test(x.cond ?? ''))) c.html('L-01', 'critical', 'No MSO ghost tables for Outlook.', { recommended_fix: 'Use mj-section / mj-column for layout rather than raw HTML.' });
  // L-02 (static part)
  if (!inBody.some((e) => px(e.style.get('max-width')) === width)) c.html('L-02', 'critical', `No container limits the content to ${width} px.`, { recommended_fix: 'Put all content in mj-section components; the body width comes from the theme.' });
  for (const e of inBody) {
    const w = Math.max(px(e.style.get('width')) ?? 0, px(e.style.get('min-width')) ?? 0, /^\d+$/.test(e.attrs.width ?? '') ? Number(e.attrs.width) : 0);
    if (w > width) c.html('L-02', 'critical', `Fixed width of ${w} px is wider than the ${width} px content width: ${describe(e, list)}.`, { recommended_fix: 'Use a width of at most the content width, or a percentage.' });
  }
  const multi = inBody.some((e) => e.classes.some((k) => /^mj-column-per-(\d+)$/.test(k) && Number(k.split('-').pop()) < 100));
  const rules = doc.styles.flatMap((s) => parseCss(s.css).map((r) => ({ ...r, media: [r.media, s.attrs?.media ? `@media ${s.attrs.media}` : null].filter(Boolean).join(' ') || null, cond: s.cond })));
  if (multi && !rules.some((r) => r.media && /min-width/.test(r.media) && /\.mj-column-per-/.test(r.selector))) c.html('L-02', 'critical', 'Multi-column sections have no responsive rule, so they cannot stack on narrow screens.', { recommended_fix: 'Build columns with mj-column (percentage widths), not raw tables.' });

  // L-03, L-06 on declarations (inline and in style blocks)
  const decls = [];
  for (const e of [...elements]) for (const [prop, value] of e.style) decls.push({ prop, value, where: describe(e, list), el: e });
  for (const x of doc.msoTokens) if (x.type === 'open' && x.attrs.style) for (const [prop, value] of parseStyle(x.attrs.style)) decls.push({ prop, value, where: short(unmask(x.raw, list)) });
  for (const r of rules) for (const [prop, value] of parseStyle(r.body)) decls.push({ prop, value, where: `<style> ${short(r.selector, 50)}`, rule: r });
  for (const d of decls) {
    const v = d.value.toLowerCase();
    const l03 = (what, slug) => c.html('L-03', 'critical', `Layout uses ${what} (${d.prop}:${short(d.value, 30)}) at ${d.where}.${unsupportedIn(slug)}`, { recommended_fix: 'Lay out with mj-section / mj-column / mj-group; email clients need table layout.' });
    if (d.prop === 'display' && /^(inline-)?(flex|grid)$/.test(v)) l03(v.includes('flex') ? 'flexbox' : 'grid', v.includes('flex') ? 'css-display-flex' : 'css-display-grid');
    if (d.prop === 'position' && v !== 'static') l03('position', 'css-position');
    if (d.prop === 'float' && v !== 'none') l03('float', 'css-float');
    if (/\bcalc\(/.test(v)) l03('calc()', 'css-unit-calc');
    const l06 = (what, slug) => c.html('L-06', 'critical', `${what} (${d.prop}:${short(d.value, 40)}) at ${d.where}.${unsupportedIn(slug)}`, { recommended_fix: 'Use static hex colours and px sizes. Design values come from the theme, which holds only email-safe values.' });
    if (d.prop.startsWith('--') || /\bvar\(/.test(v)) l06('CSS custom property', 'css-variables');
    if (/(?:^|[\s,(])-?\d*\.?\d+rem\b/.test(v)) l06('rem unit', 'css-unit-rem');
    if (/(?:^|[\s,(])-?\d*\.?\d+(vw|vh|vmin|vmax)\b/.test(v)) l06('Viewport unit', 'css-unit-vw');
    if (/\b(clamp|min|max)\(/.test(v)) l06('clamp()/min()/max()', 'css-function-clamp');
    if (/\b(oklch|oklab|lab|lch|hwb|color-mix|color)\(/.test(v)) l06('Modern colour function', 'css-modern-color');
    if (/gradient\(/.test(v) && d.el && !d.el.style.get('background-color') && !d.el.attrs.bgcolor) l06('Gradient as the only background', 'css-linear-gradient');
    if (/gradient\(/.test(v) && d.rule && !/background-color/.test(d.rule.body)) l06('Gradient as the only background', 'css-linear-gradient');
    if (d.prop === 'background' && /url\(/.test(v) && d.el && !d.el.style.get('background-color') && !d.el.attrs.bgcolor) l06('background shorthand with an image and no background-color (Outlook drops it)', 'css-background');
  }
  // L-04
  const RESET_CLASS = /\.(?!mj-outlook-group-fix\b|moz-text-html\b|ExternalClass\b|ReadMsgBody\b)[A-Za-z_-]/;
  for (const r of rules) {
    if (r.media || r.statement || r.cond) continue;
    if (/^@font-face/i.test(r.selector) || /^@keyframes/i.test(r.selector) || /^@/.test(r.selector)) continue;
    const ok = r.selector.split(',').every((sel) => { const s = sel.trim(); return /:hover\b/.test(s) || /^\[data-ogs[cb]\]/.test(s) || s === ':root' || !RESET_CLASS.test(s); });
    if (!ok) c.html('L-04', 'critical', `A <style> rule outside a media query styles content by class (${short(r.selector, 60)}). Clients that drop <style> would lose it.`, { recommended_fix: 'Styles needed for basic rendering must be inline: use mj-class attributes from the theme.' });
  }
  // L-05
  for (const s of doc.styles) {
    const bytes = Buffer.byteLength(unmask(s.css, list));
    if (bytes >= STYLE_BLOCK_LIMIT_BYTES) c.html('L-05', 'critical', `A <style> block is ${bytes} bytes; Gmail honours at most ${STYLE_BLOCK_LIMIT_BYTES} bytes per block.`, { recommended_fix: 'Report to the operator: the generated theme is too large (kit/lib/theme.mjs).' });
  }
  // A-07 (automatic part) and motion policy
  const animated = rules.filter((r) => /^@keyframes/i.test(r.selector) || /(^|;|\s)(animation|transition)(-[a-z-]+)?\s*:/.test(r.body));
  for (const r of animated) if (!/prefers-reduced-motion:\s*no-preference/.test(r.media ?? '')) c.html('A-07', 'critical', `Motion (${short(r.selector, 40)}) is not inside @media (prefers-reduced-motion: no-preference).`, { recommended_fix: 'Follow skills/email-template-builder/references/motion-policy.md, or remove the motion.' });
  for (const e of elements) if (/(^|;)\s*(animation|transition)/.test(e.attrs.style ?? '')) c.html('A-07', 'critical', `Inline motion at ${describe(e, list)} cannot respect prefers-reduced-motion.`, { recommended_fix: 'Remove it.' });
  const gifs = inBody.filter((e) => e.name === 'img' && /\.gif(\?|$)/i.test(e.attrs.src ?? ''));
  const fades = inBody.filter((e) => hasClass(e, 'ek-motion-fade'));
  if (ec.planEntry) {
    const fix = 'Motion is decided in the plan (email-strategy-planner). Follow skills/email-template-builder/references/motion-policy.md, or remove it.';
    if (gifs.length > 1) c.html('TIER-03', 'warning', `${gifs.length} animated GIFs; the motion policy allows at most one per email.`, { recommended_fix: fix });
    else if (gifs.length && (ec.motion !== 'gif' || !['T2', 'T3'].includes(ec.tier))) c.html('TIER-03', 'warning', `The template contains a GIF, but the plan says motion: ${ec.motion} for this ${ec.tier} email.`, { recommended_fix: fix });
    if (fades.length && (ec.motion !== 'css' || ec.tier !== 'T3')) c.html('TIER-03', 'warning', `The template uses the motion-fade class, but the plan says motion: ${ec.motion} for this ${ec.tier} email (CSS motion is for T3 heroes only).`, { recommended_fix: fix });
  }
  return { rules, inBody, width };
}

function checkTypographyAndColour(doc, sc, ec, t, c, ctx) {
  const { elements, list } = doc;
  // T-01
  const stacks = new Map();
  const addStack = (v, where) => { const k = v.trim(); if (k && k !== 'inherit' && !stacks.has(k)) stacks.set(k, where); };
  for (const e of elements) { if (e.style.get('font-family')) addStack(e.style.get('font-family'), describe(e, list)); if (e.name === 'font' && e.attrs.face) addStack(e.attrs.face, '<font>'); }
  for (const x of doc.msoTokens) if (x.type === 'open' && x.attrs.style) { const f = parseStyle(x.attrs.style).get('font-family'); if (f) addStack(f, short(unmask(x.raw, list), 60)); }
  for (const r of ctx.rules) { if (/^@font-face/i.test(r.selector)) continue; const f = parseStyle(r.body).get('font-family'); if (f) addStack(f, `<style> ${short(r.selector, 40)}`); }
  for (const [stack, where] of stacks) {
    const fonts = stack.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '').toLowerCase()).filter(Boolean);
    const last = fonts[fonts.length - 1];
    if (!GENERIC_FONTS.has(last)) c.html('T-01', 'critical', `Font stack does not end in a generic family: ${short(stack, 70)} (${where}).`, { recommended_fix: 'Font stacks come from the theme; fix the font tokens (design-system-extractor) and regenerate the theme.', owner_skill: 'design-system-extractor' });
    else if (!fonts.slice(0, -1).some((f) => SYSTEM_FONTS.has(f)) && fonts.length > 1) c.html('T-01', 'critical', `Font stack has no system font before the generic family: ${short(stack, 70)} (${where}).`, { recommended_fix: 'Font stacks come from the theme; fix the font tokens (design-system-extractor) and regenerate the theme.', owner_skill: 'design-system-extractor' });
  }

  // Effective style of every visible text node
  const texts = visibleText(doc).map((n) => {
    const size = px(inheritedStyle(n.el, 'font-size'));
    const lhRaw = inheritedStyle(n.el, 'line-height');
    const lh = px(lhRaw) ?? (/%$/.test(lhRaw ?? '') && size ? (parseFloat(lhRaw) / 100) * size : /^\d*\.?\d+$/.test(lhRaw ?? '') && size ? Number(lhRaw) * size : null);
    const ek = [];
    for (let p = n.el; p && p.name !== '#root'; p = p.parent) ek.push(...p.classes.filter((k) => /^ek-/.test(k)));
    return { ...n, size, lh, color: inheritedStyle(n.el, 'color'), family: inheritedStyle(n.el, 'font-family'), weight: inheritedStyle(n.el, 'font-weight'), bg: backgroundOf(n.el), ek };
  });
  const isButtonLink = (e) => e.name === 'a' && e.style.get('display') === 'inline-block' && (e.style.get('background') || e.style.get('background-color'));
  const SMALL = ['ek-small', 'ek-label', 'ek-footer-text', 'ek-note', 'ek-footer-link'];

  // L-07 (static part), L-09
  for (const n of texts) {
    const missing = [!n.size && 'font-size', !n.color && 'color', !n.family && 'font-family'].filter(Boolean);
    if (missing.length) c.html('L-07', 'critical', `Text "${short(unmask(n.text, list), 40)}" has no inline ${missing.join(', ')}; with the <style> block removed it would fall back to client defaults.`, { recommended_fix: 'Put text in mj-text / mj-button / mj-table with an mj-class, or give raw HTML an ek- class from the theme.' });
    else if (!n.bg) c.html('L-09', 'warning', `Text "${short(unmask(n.text, list), 40)}" sets a colour but no ancestor sets a background colour.`, { recommended_fix: 'Place the content in a section with a section mj-class so both colours are explicit.' });
  }
  // T-03
  for (const n of texts) {
    if (n.size === null || n.ek.some((k) => SMALL.includes(k)) || closest(n.el, isButtonLink) || closest(n.el, (e) => /^h[1-6]$/.test(e.name))) continue;
    if (n.size < 14) c.html('T-03', 'warning', `Body text "${short(unmask(n.text, list), 40)}" is ${n.size} px; the minimum is 14 px (16 px recommended).`, { recommended_fix: 'Use the text or lead mj-class. If the theme itself is too small, the size tokens need fixing (design-system-extractor).' });
    else if (n.lh && n.ek.some((k) => ['ek-text', 'ek-lead', 'ek-muted'].includes(k)) && (n.lh / n.size < 1.35 || n.lh / n.size > 1.75)) c.html('T-03', 'warning', `Body text line height is ${(n.lh / n.size).toFixed(2)} (${n.lh}px on ${n.size}px); about 1.5 is expected.`, { recommended_fix: 'Line heights come from the theme; fix the lineHeight tokens (design-system-extractor).', owner_skill: 'design-system-extractor' });
  }
  // A-03 (static): text against its nearest explicit background; buttons against their surroundings
  const seen = new Set();
  for (const n of texts) {
    if (!n.color || !n.bg?.value) continue;
    const fg = parseColor(n.color); const bg = parseColor(n.bg.value);
    if (!fg || !bg) continue;
    const ratio = wcagContrast(fg, bg);
    const bold = /^(bold|[7-9]00)$/.test(String(n.weight ?? ''));
    const need = n.size !== null && (n.size >= 24 || (n.size >= 18.66 && bold)) ? 3 : 4.5;
    const key = `${n.color}|${n.bg.value}|${need}`;
    if (ratio + 1e-9 < need && !seen.has(key)) {
      seen.add(key);
      c.html('A-03', 'critical', `Contrast ${ratio.toFixed(2)}:1 for ${n.color} on ${n.bg.value} ("${short(unmask(n.text, list), 30)}"); at least ${need}:1 is required.`, { recommended_fix: 'Colours come from the theme: fix the colour tokens (design-system-extractor) and regenerate the theme. If the source combines classes oddly (for example muted text on a band), use the intended pairing.', owner_skill: 'design-system-extractor' });
    }
  }
  for (const a of elements.filter(isButtonLink)) {
    const fill = parseColor((a.style.get('background-color') ?? a.style.get('background') ?? '').split(/\s+/)[0]);
    const cell = a.parent?.name === 'td' ? a.parent : a;
    const around = backgroundOf(cell.parent ?? cell);
    const outer = around?.value ? parseColor(around.value) : null;
    if (!fill || !outer) continue;
    const border = /(#[0-9a-f]{3,8})/i.exec(cell.style.get('border') ?? '')?.[1];
    const best = Math.max(wcagContrast(fill, outer), border && parseColor(border) ? wcagContrast(parseColor(border), outer) : 0);
    if (best + 1e-9 < 3) c.html('A-03', 'critical', `Button boundary contrast is ${best.toFixed(2)}:1 against its background; interface components need at least 3:1.`, { recommended_fix: 'Fix the action colour tokens (design-system-extractor) and regenerate the theme.', owner_skill: 'design-system-extractor' });
  }
  // D-03
  if (sc.tokens?.color) {
    const flat = (o) => (o && typeof o === 'object' ? ('$value' in o ? [String(o.$value).toLowerCase()] : Object.values(o).flatMap(flat)) : []);
    const palette = new Set(flat(sc.tokens.color));
    const isWhite = (v) => /^(#fff|#ffffff|white)$/i.test(v ?? '');
    const isBlack = (v) => /^(#000|#000000|black)$/i.test(v ?? '');
    for (const e of elements) {
      if (hidesContent(e)) continue;
      const bg = e.style.get('background-color') ?? e.attrs.bgcolor;
      if (isWhite(bg) && !palette.has('#ffffff')) c.html('D-03', 'info', `Pure white background at ${describe(e, list)} although the palette has an off-white surface.`);
      if (isBlack(e.style.get('color')) && !palette.has('#000000')) c.html('D-03', 'info', `Pure black text at ${describe(e, list)} although the palette has a near-black text colour.`);
    }
  }
  // D-01, D-02
  const darkRules = ctx.rules.filter((r) => /prefers-color-scheme:\s*dark/.test(r.media ?? ''));
  const d = sc.tokens?.color?.dark;
  const darkCss = darkRules.map((r) => r.body.toLowerCase()).join(' ');
  if (!darkRules.length) c.html('D-01', 'warning', 'No @media (prefers-color-scheme: dark) overrides.', { recommended_fix: `They come from the theme: regenerate ${THEME_REL} and rebuild.` });
  else if (d && (!darkCss.includes(String(tok(d.surface?.content)).toLowerCase()) || !darkCss.includes(String(tok(d.text?.body)).toLowerCase()))) c.html('D-01', 'warning', 'The dark-mode overrides do not use the derived dark palette from the email tokens.', { recommended_fix: `Regenerate ${THEME_REL} from the current tokens and rebuild.` });
  if (!ctx.rules.some((r) => /\[data-ogsc\]/.test(r.selector)) || !ctx.rules.some((r) => /\[data-ogsb\]/.test(r.selector))) c.html('D-02', 'info', 'No Outlook.com attribute-selector duplicates ([data-ogsc], [data-ogsb]) of the dark-mode overrides.');
  return { texts, isButtonLink };
}

function checkImagesLinksA11y(doc, sc, ec, t, c, ctx) {
  const { elements, list } = doc;
  const { inBody, isButtonLink, texts } = ctx;
  const domains = allowList(sc);
  const content = ec.content;
  const single = (v) => /^\s*\d+\s*$/.test(v ?? '');

  // I-01 … I-04
  const imageRefs = [];
  for (const e of elements) {
    if (e.name === 'img') imageRefs.push({ src: e.attrs.src ?? '', el: e, where: describe(e, list) });
    if (e.attrs.background) imageRefs.push({ src: e.attrs.background, where: describe(e, list) });
    for (const m of (e.attrs.style ?? '').matchAll(/url\(\s*['"]?([^'")]+)/g)) imageRefs.push({ src: m[1], where: describe(e, list) });
  }
  for (const x of doc.msoTokens) if (x.type === 'open' && ['v:image', 'v:fill', 'v:imagedata'].includes(x.name) && x.attrs.src) imageRefs.push({ src: x.attrs.src, where: short(unmask(x.raw, list), 60) });
  for (const r of ctx.rules) for (const m of r.body.matchAll(/url\(\s*['"]?([^'")]+)/g)) imageRefs.push({ src: m[1], where: `<style> ${short(r.selector, 40)}` });
  for (const im of imageRefs) {
    const src = im.src.trim();
    if (!single(src)) {
      const staticPart = src.split('')[0];
      if (/^data:/i.test(src)) c.html('I-01', 'critical', `Embedded (base64) image at ${im.where}.`, { recommended_fix: 'Reference a hosted HTTPS image instead.' });
      else if (!/^https:\/\//i.test(staticPart)) c.html('I-01', 'critical', `Image source is not an absolute HTTPS URL or a URL placeholder: "${short(unmask(src, list), 60)}" at ${im.where}.`, { recommended_fix: 'Use the hosted HTTPS URL, or a placeholder such as {{ item.image_url | url }}. The logo comes from the logo mj-class; if no hosted logo exists, use the text wordmark header.' });
      else if (!onAllowList(hostOf(staticPart), domains)) c.html('I-01', 'critical', `Image is on a host outside the profile's allow-list (${hostOf(staticPart)}): ${im.where}.`, { recommended_fix: `Use an image hosted on: ${domains.join(', ') || '(no link_domains in the profile)'}.` });
      const ext = /\.([a-z0-9]{3,4})(?:[?#]|$)/i.exec(staticPart.replace(/^https:\/\/[^/]+/i, ''))?.[1]?.toLowerCase();
      if (ext && ['svg', 'webp', 'avif'].includes(ext)) c.html('I-04', 'critical', `Image format .${ext} is not supported across email clients: ${im.where}.`, { recommended_fix: 'Use PNG, JPEG or GIF.' });
    }
    if (im.el) {
      if (!/^\d+$/.test(im.el.attrs.width ?? '')) c.html('I-02', 'warning', `Image without an explicit width attribute: ${im.where}.`, { recommended_fix: 'Set width on the mj-image (the thumb and logo classes already carry one).' });
      else if (im.el.style.get('display') !== 'block' && !closest(im.el.parent, (p) => ['p', 'span'].includes(p.name))) c.html('I-02', 'warning', `Layout image without display:block: ${im.where}.`, { recommended_fix: 'Use mj-image rather than a raw <img>.' });
      if (!('alt' in im.el.attrs)) c.html('I-03', 'critical', `Image without an alt attribute: ${im.where}.`, { recommended_fix: 'Add alt text; use alt="" for a decorative image.' });
    }
  }
  const imgs = inBody.filter((e) => e.name === 'img');
  if (ec.tier && imgs.length > TIER_IMAGES[ec.tier]) c.html('TIER-01', 'warning', `${imgs.length} images in a ${ec.tier} email; the tier allows ${ec.tier === 'T4' ? 'none (an optional signature image at most)' : `at most ${TIER_IMAGES[ec.tier]}`}.`, { recommended_fix: 'Remove images in the order given in skills/email-template-builder/references/tier-layouts.md.' });

  // I-05: the message is readable as live text
  const bodyText = norm(unmask(texts.map((n) => n.text).join(''), list)).toLowerCase();
  const bodyTextSpaced = norm(unmask(texts.map((n) => n.text).join(' '), list)).toLowerCase();
  for (const item of contentTexts(content)) {
    const want = norm(item.text).toLowerCase();
    if (!bodyText.includes(want) && !bodyTextSpaced.includes(want)) c.html('I-05', 'critical', `The ${item.kind} "${short(item.text, 60)}" from the content file is not present as live text, so the message would be incomplete with images blocked.`, { recommended_fix: 'Place the text exactly as written in the content file (placeholders included) in an mj-text, mj-button or table cell.' });
  }
  if (!bodyText.replace(/\{[{%].*?[}%]\}/g, '').trim()) c.html('I-05', 'critical', 'The email has no live text at all.');

  // Links: K-01, K-02, K-04, K-05, A-04
  const links = elements.filter((e) => e.name === 'a' && 'href' in e.attrs).map((e) => ({ href: e.attrs.href, el: e, where: describe(e, list) }));
  for (const x of doc.msoTokens) if (x.type === 'open' && x.attrs.href !== undefined && x.name !== 'link') links.push({ href: x.attrs.href, where: short(unmask(x.raw, list), 60) });
  for (const l of links) {
    const href = l.href.trim();
    const shown = short(unmask(href, list), 70);
    let host = null;
    if (single(href)) { /* a whole-URL placeholder: P-03 checks it */ } else if (/^mailto:/i.test(href)) {
      const dom = /@([^?>\s]+)/.exec(href)?.[1]?.toLowerCase();
      if (!href.includes('') && !onAllowList(dom, domains)) c.html('K-01', 'critical', `mailto link to an address outside the allow-list: ${shown}.`, { recommended_fix: `Use an address on: ${domains.join(', ')}.` });
    } else if (/^tel:/i.test(href)) { /* allowed */ } else {
      const staticPart = href.split('')[0];
      host = hostOf(staticPart);
      if (!/^https:\/\//i.test(staticPart) || !host || (href.includes('') && !/^https:\/\/[^/]+\//i.test(staticPart))) c.html('K-01', 'critical', `Link is not an absolute HTTPS URL or a whole-URL placeholder: "${shown}" at ${l.where}.`, { recommended_fix: 'Use the href exactly as given in the content file.' });
      else if (SHORTENERS.has(host.replace(/^www\./, ''))) c.html('K-02', 'critical', `URL shortener in a link: ${shown}.`, { recommended_fix: 'Link to the final destination on the store\'s own domain.' });
      else if (!onAllowList(host, domains)) c.html('K-01', 'critical', `Link to a domain outside the profile's allow-list (${host}): ${shown}.`, { recommended_fix: `Static links must be on: ${domains.join(', ') || '(no link_domains in the profile)'}. A new domain is added in the profile by business-discovery, not here.` });
    }
    if (!l.el) continue;
    const imgAlt = elements.filter((e) => e.name === 'img' && closest(e, (p) => p === l.el)).map((e) => e.attrs.alt ?? '').join(' ');
    const text = squash(decodeEntities(unmask(textOf(l.el), list)));
    const label = text || squash(unmask(imgAlt, list)) || l.el.attrs['aria-label'] || '';
    if (!label) c.html('A-04', 'warning', `Link without text: ${l.where}.`, { recommended_fix: 'Give the link text, or its image a descriptive alt.' });
    else if (VAGUE_LINK.test(label)) c.html('A-04', 'warning', `Link text "${label}" does not describe its destination.`, { recommended_fix: 'Use the label from the content file; if the content says "click here", the copy needs rewording (email-copywriter).' });
    if (text && !isButtonLink(l.el) && !hasClass(l.el, 'ek-wordmark') && /none/.test(l.el.style.get('text-decoration') ?? '') && closest(l.el.parent, (p) => ['p', 'li', 'td', 'div'].includes(p.name) && squash(stripMasks(textOf(p))).length > squash(stripMasks(textOf(l.el))).length + 3)) {
      c.html('A-04', 'warning', `Link "${short(label, 40)}" inside running text is distinguishable only by colour (no underline).`, { recommended_fix: 'Use class="ek-link" (or ek-footer-link) on the link; do not remove the underline.' });
    }
    // K-04
    const shownText = stripMasks(textOf(l.el)).trim();
    const shownDomain = (/(?:https?:\/\/|www\.)((?:[a-z0-9-]+\.)+[a-z]{2,})/i.exec(shownText)?.[1] ?? new RegExp(`\\b((?:[a-z0-9-]+\\.)+(?:${COMMON_TLDS}))(?=[/?#\\s]|$)`, 'i').exec(shownText)?.[1])?.toLowerCase();
    if (shownDomain && host && !/@/.test(text)) {
      const a = shownDomain.replace(/^www\./, ''); const b = host.replace(/^www\./, '');
      if (a !== b && !b.endsWith(`.${a}`) && !a.endsWith(`.${b}`)) c.html('K-04', 'critical', `Link text shows ${shownDomain} but the link goes to ${host}.`, { recommended_fix: 'Make the visible text match the destination, or use descriptive words instead of a URL.' });
    }
  }
  // K-05
  if (ec.legalClass === 'commercial') {
    const unsubVars = FOOTER_VARIABLES.unsubscribe_link;
    const ok = links.some((l) => l.el && !closest(l.el, hidesContent) && squash(textOf(l.el)) && maskIds(l.href).some((i) => unsubVars.some((v) => new RegExp(`\\{\\{\\s*${v.replace(/\./g, '\\.')}\\b`).test(list[i]))));
    if (!ok) c.html('K-05', 'critical', 'A commercial email must contain a visible unsubscribe link placeholder in the footer.', { recommended_fix: 'Use the commercial footer snippet: <a class="ek-footer-link" href="{{ unsubscribe_url | url }}">…</a>.' });
  }

  // A-01
  for (const e of inBody.filter((x) => x.name === 'table')) {
    const data = elements.some((x) => x.name === 'th' && closest(x, (p) => p.name === 'table') === e);
    if (!data && !['presentation', 'none'].includes(e.attrs.role)) c.html('A-01', 'critical', `Layout table without role="presentation": ${describe(e, list)}.`, { recommended_fix: 'Add role="presentation" (mj-table accepts the attribute). A real data table needs <th> header cells instead.' });
  }
  for (const x of doc.msoTokens) if (x.type === 'open' && x.name === 'table' && !['presentation', 'none'].includes(x.attrs.role)) c.html('A-01', 'critical', 'Layout table inside an Outlook conditional comment without role="presentation".', { location: short(unmask(x.raw, list), 60) });
  // A-02
  const heads = inBody.filter((e) => /^h[1-6]$/.test(e.name)).map((e) => Number(e.name[1]));
  const h1s = heads.filter((h) => h === 1).length;
  if (h1s !== 1) c.html('A-02', 'warning', `The email has ${h1s} <h1> elements; exactly one is expected.`, { recommended_fix: 'Wrap the main heading in <h1> inside its mj-text; use <h2>/<h3> for the others.' });
  else if (heads[0] !== 1) c.html('A-02', 'warning', 'The first heading is not the <h1>.', { recommended_fix: 'Put the <h1> first.' });
  for (let i = 1; i < heads.length; i++) if (heads[i] > heads[i - 1] + 1) { c.html('A-02', 'warning', `Heading level jumps from h${heads[i - 1]} to h${heads[i]}.`, { recommended_fix: 'Do not skip heading levels.' }); break; }
  // A-06
  for (const e of elements) if (/justify/.test(e.style.get('text-align') ?? '') || e.attrs.align === 'justify') { c.html('A-06', 'warning', `Justified text at ${describe(e, list)}.`, { recommended_fix: 'Remove the alignment; the text classes are left-aligned.' }); break; }
  const bodyCells = inBody.filter((e) => e.name === 'td' && e.classes.some((k) => ['ek-text', 'ek-lead', 'ek-muted'].includes(k)));
  const centred = bodyCells.filter((e) => /^(center|right)$/.test(e.attrs.align ?? '') && squash(textOf(e)).length > 0 && (content?.dir ?? 'ltr') === 'ltr');
  if (centred.length) c.html('A-06', 'warning', `${centred.length} body text block(s) are not left-aligned.`, { recommended_fix: 'Body text alignment comes from the layout tokens; long text should be left-aligned.' });
  const bare = bodyCells.filter((e) => { const div = e.children.find((x) => isElement(x) && x.name === 'div'); return div && div.children.some((x) => !isElement(x) && x.text.trim()); });
  if (bare.length) c.html('A-06', 'warning', `${bare.length} body text block(s) are not wrapped in <p>.`, { recommended_fix: 'Inside mj-text, wrap each paragraph in <p>…</p>.' });

  // L-08, A-05 (static estimate)
  const buttons = elements.filter(isButtonLink);
  for (const a of buttons) {
    const size = px(a.style.get('font-size')) ?? 16;
    const lhRaw = a.style.get('line-height') ?? '120%';
    const lh = px(lhRaw) ?? (/%$/.test(lhRaw) ? (parseFloat(lhRaw) / 100) * size : Number(lhRaw) * size || size * 1.2);
    const pad = (a.style.get('padding') ?? '0').split(/\s+/).map((v) => px(v) ?? 0);
    const padY = (pad[0] ?? 0) + (pad[2] ?? pad[0] ?? 0);
    if (a.parent?.name !== 'td' || (!a.style.get('padding') && !a.parent.style.get('padding'))) c.html('L-08', 'warning', `Button is not table-cell based with padding on the cell or link: ${describe(a, list)}.`, { recommended_fix: 'Use mj-button with a btn- class, or the VML button snippet.' });
    const h = lh + padY;
    if (h < 44) c.html('A-05', 'warning', `Button "${short(unmask(textOf(a), list), 30)}" is about ${Math.round(h)} px high; primary actions need at least 44 px.`, { recommended_fix: 'Button padding comes from the theme; fix the button tokens (design-system-extractor).', owner_skill: 'design-system-extractor' });
  }
  // Tier limits on calls to action (PRD §12.4)
  if (ec.tier) {
    const primary = inBody.filter((e) => e.name === 'td' && hasClass(e, 'ek-btn-primary')).length + doc.msoTokens.filter((x) => x.type === 'open' && x.name === 'v:roundrect').length;
    const secondary = inBody.filter((e) => e.name === 'td' && hasClass(e, 'ek-btn-secondary')).length;
    if (ec.tier === 'T4' ? primary + secondary > 0 : primary > 1) c.html('TIER-02', 'warning', ec.tier === 'T4' ? 'A T4 letter uses one text link or a "just reply" line, not a button.' : `${primary} primary buttons; a ${ec.tier} email has one primary call to action.`, { recommended_fix: 'See skills/email-template-builder/references/tier-layouts.md.' });
    else if (ec.tier !== 'T4' && secondary > TIER_SECONDARY[ec.tier]) c.html('TIER-02', 'warning', `${secondary} secondary buttons; a ${ec.tier} email allows ${TIER_SECONDARY[ec.tier]}.`, { recommended_fix: 'Turn extra actions into text links, or remove them in the tier\'s removal order.' });
  }
  // SEC-10
  const security = hasBlock(content, 'code') || SECURITY_SCENARIOS.has(ec.scenario);
  if (security) {
    if (ec.tier && ec.tier !== 'T1') c.html('SEC-10', 'critical', `One-time codes and reset links appear only in T1 templates; this email is planned as ${ec.tier}.`, { recommended_fix: 'The tier is set in the plan (email-strategy-planner).', owner_skill: 'email-strategy-planner' });
    const target = inBody.find((e) => e.name === 'td' && (hasClass(e, 'ek-code') || hasClass(e, 'ek-btn-primary')));
    const before = target ? links.filter((l) => l.el && l.el.index < target.index) : [];
    if (before.length) c.html('SEC-10', 'warning', `${before.length} link(s) appear above the one-time code or reset link and compete with it.`, { recommended_fix: 'Remove links above the code or reset button (an unlinked logo is fine).' });
  }
  // TPL-11: header vs logo token
  const logoSrc = tok(sc.tokens?.logo?.src);
  if (sc.tokens?.logo && ec.tier && ec.tier !== 'T4' && /^https:\/\//.test(logoSrc ?? '') && !imgs.some((e) => e.attrs.src === logoSrc) && elements.some((e) => hasClass(e, 'ek-wordmark'))) {
    c.html('TPL-11', 'warning', 'A hosted logo now exists in the email tokens, but the header still shows the text wordmark.', { recommended_fix: 'Replace the wordmark header with the logo header snippet.' });
  }
  return { links, imgs };
}

/** P-03, P-04 on the compiled HTML, and the variable sets needed for X-04. */
function checkPlaceholderContexts(html, doc, ec, c) {
  const { list } = doc;
  const { nodes } = parsePlaceholders(html);
  const { refs } = resolvePlaceholders(nodes);
  const refByRawIndex = new Map(refs.map((r) => [r.node.index, r]));
  // offsets of each masked placeholder in the original html, in order
  const offsets = [];
  { const re = /\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g; let m; while ((m = re.exec(html))) offsets.push(m.index); }
  const usage = new Map(); // top-level variable → Set of 'body' | 'image' | 'subject'
  const note = (ref, where) => { const top = ref.registryPath.split('[]')[0]; if (!usage.has(top)) usage.set(top, new Set()); usage.get(top).add(where); };
  const p04 = (what) => c.html('P-04', 'critical', `Placeholder ${what}.`, { recommended_fix: 'Placeholders may appear only in text and in attribute values. Put block logic in mj-raw between sections.' });
  if (/<\/?\s*/.test(doc.masked)) p04('used as an HTML tag name');

  const check = (id, ctx, where, place) => {
    const ref = refByRawIndex.get(offsets[id]);
    if (!ref) return;
    note(ref, place);
    if (ref.node.kind !== 'output') return;
    const hit = lookupVariable(ec.variables, ref.registryPath);
    if (!hit) return;
    const spec = hit.item ?? hit.variable;
    const declared = spec.context ?? (hit.item ? (spec.type === 'url' ? ['url'] : ['html_text', 'html_attr', 'subject']) : null);
    const hasUrlFilter = ref.node.filters.some((f) => f.name === 'url');
    const fixCtx = 'Use the variable only where the registry allows it; a different use needs the workflow\'s variable registry changed (email-workflow-generator).';
    if (ctx === 'css') { c.html('P-03', 'critical', `${ref.node.raw} is used inside a style attribute at ${where}; no variable may appear in CSS.`, { recommended_fix: 'Remove it.' }); return; }
    if (ctx === 'url') {
      if (!hasUrlFilter) c.html('P-03', 'critical', `${ref.node.raw} is used as a URL at ${where} without the url filter.`, { recommended_fix: `Write {{ ${ref.path} | url }}.` });
      if (declared && !declared.includes('url')) c.html('P-03', 'critical', `${ref.node.raw} is used as a URL at ${where}, but the registry does not allow "${ref.registryPath}" in the url context.`, { recommended_fix: fixCtx });
      return;
    }
    if (!declared) return;
    const allowed = ctx === 'subject' ? declared.includes('subject') || declared.includes('html_text') : declared.includes(ctx);
    if (!allowed) c.html('P-03', 'critical', `${ref.node.raw} is used in the ${ctx} context at ${where}, but the registry allows "${ref.registryPath}" only in: ${declared.join(', ') || 'no display context'}.`, { recommended_fix: fixCtx });
  };

  for (const n of textNodes(doc.root)) {
    if (!['table', 'tbody', 'thead', 'tfoot', 'tr'].includes(n.el.name)) continue;
    const logic = maskIds(n.text).map((i) => list[i]).filter((raw) => raw.startsWith('{%'));
    if (logic.length) c.html('TPL-12', 'warning', `${logic[0]} sits directly inside a <${n.el.name}> (between rows or cells), where HTML allows no text; a platform that re-parses the HTML may move it.`, { recommended_fix: 'Put block logic in <mj-raw> between sections (each item or branch is a whole mj-section), or inside the text of a cell. See skills/email-template-builder/references/placeholder-syntax.md.' });
  }
  for (const x of doc.tokens) {
    if (x.type === 'text') {
      const ids = maskIds(x.text);
      if (!ids.length) continue;
      if (x.rawText === 'style') { p04('inside a <style> block'); continue; }
      for (const id of ids) check(id, x.rawText === 'title' ? 'subject' : 'html_text', 'text', x.rawText === 'title' ? 'subject' : 'body');
    } else if (x.type === 'open') {
      let inValues = 0;
      for (const a of x.attrOrder) {
        if (maskIds(a).length) { p04(`used as an attribute name on <${x.name}>`); continue; }
        const ids = maskIds(x.attrs[a]);
        inValues += ids.length;
        const subject = a === 'aria-label' && x.attrs.role === 'article';
        const ctx = URL_ATTRS.has(a) ? 'url' : a === 'style' ? 'css' : subject ? 'subject' : 'html_attr';
        const place = subject ? 'subject' : x.name === 'img' && ['src', 'alt', 'title', 'srcset'].includes(a) ? 'image' : 'body';
        for (const id of ids) check(id, ctx, `<${x.name} ${a}>`, place);
      }
      if (maskIds(x.raw).length > inValues && !x.attrOrder.some((a) => maskIds(a).length)) p04(`placed inside the <${x.name}> tag outside an attribute value`);
    }
  }
  return usage;
}

function checkSize(html, ec, c) {
  const bytes = Buffer.byteLength(html);
  if (bytes > HTML_HARD_LIMIT_BYTES) c.html('S-01', 'critical', `Compiled HTML is ${bytes} bytes; above ${HTML_HARD_LIMIT_BYTES} bytes Gmail clips the message, which can hide the unsubscribe link.`, { recommended_fix: 'Remove optional modules in the order given in skills/email-template-builder/references/tier-layouts.md. Never drop the footer or the call to action.' });
  else if (ec.tier && bytes > TIER_BUDGET_BYTES[ec.tier]) c.html('S-01', 'warning', `Compiled HTML is ${bytes} bytes; the ${ec.tier} budget is ${TIER_BUDGET_BYTES[ec.tier]} bytes.`, { recommended_fix: 'Remove optional modules in the order given in skills/email-template-builder/references/tier-layouts.md.' });
  return bytes;
}

function checkPlainText(sc, ec, t, htmlUsage, c) {
  const file = path.join(sc.root, t.txt);
  if (!fs.existsSync(file)) { c.txt('X-01', 'critical', 'The plain-text part email.txt does not exist.', { recommended_fix: `Run: node kit/cli.mjs template build --store ${sc.store} --email ${t.emailId}` }); return; }
  const txt = fs.readFileSync(file, 'utf8');
  const content = ec.content;
  if (content?.plain_text && txt !== renderPlainText(content, ec.variables)) c.txt('TPL-02', 'critical', 'email.txt is not the current rendering of plain_text in the content file (stale or edited by hand).', { recommended_fix: `Run: node kit/cli.mjs template build --store ${sc.store} --email ${t.emailId}` });
  const copyFix = 'email.txt is rendered from plain_text in the content file; the wording is fixed there (email-copywriter), then rebuilt.';
  // X-02
  const flat = norm(txt);
  for (const href of ctaHrefs(content)) if (!flat.includes(norm(href))) c.txt('X-02', 'critical', `The plain text does not contain the call-to-action URL ${short(href, 60)}.`, { recommended_fix: copyFix, owner_skill: 'email-copywriter' });
  const used = new Set(variablesUsed(txt));
  if (ec.legalClass === 'commercial') {
    for (const [element, label] of [['unsubscribe_link', 'the unsubscribe link'], ['sender_identity', 'the sender identity line'], ['postal_address', 'the postal address line']]) {
      const vars = FOOTER_VARIABLES[element];
      if (vars.length && !vars.every((v) => used.has(v))) c.txt('X-02', 'critical', `The plain text of a commercial email must contain ${label} (${vars.map((v) => `{{ ${v} }}`).join(', ')}).`, { recommended_fix: copyFix, owner_skill: 'email-copywriter' });
    }
  }
  // X-03
  if (/<\/?(?:html|body|table|tr|td|div|span|p|a|br|img|h[1-6]|strong|em|b|i|ul|ol|li)\b[^>]*>/i.test(txt)) c.txt('X-03', 'warning', 'The plain text contains HTML tags; it must be written as text.', { recommended_fix: copyFix, owner_skill: 'email-copywriter' });
  const tooLong = txt.split('\n').filter((line) => line.length > TEXT_WIDTH + 2 && !/\{\{|\{%/.test(line) && line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '').split(/\s+/).length > 1);
  if (tooLong.length) c.txt('X-03', 'warning', `${tooLong.length} line(s) are longer than ${TEXT_WIDTH} characters.`, { recommended_fix: `Rebuild: node kit/cli.mjs template build --store ${sc.store} --email ${t.emailId}` });
  // X-04
  if (htmlUsage) {
    const htmlVars = new Set([...htmlUsage].filter(([, places]) => places.has('body')).map(([v]) => v));
    const missing = [...htmlVars].filter((v) => !used.has(v));
    const extra = [...used].filter((v) => !htmlUsage.has(v));
    if (missing.length) c.txt('X-04', 'warning', `Variables shown in the HTML but absent from the plain text: ${missing.join(', ')}.`, { recommended_fix: copyFix, owner_skill: 'email-copywriter' });
    if (extra.length) c.txt('X-04', 'warning', `Variables in the plain text that the HTML does not use: ${extra.join(', ')}.`, { recommended_fix: 'Add the missing content to the source, exactly as in the content file.' });
  }
}

// ───────────────────────────── fixture renders (P-07, P-08) ─────────────────────────────

/**
 * Render the compiled HTML with the three fixtures and run the checks that need no browser.
 * @returns {Promise<{normal?:string, missing?:string, adversarial?:string}>} rendered documents for the browser checks and previews
 */
export async function renderAndCheck(html, sc, ec, t, c) {
  const opts = { lang: ec.content?.lang ?? t.lang, currency: sc.profile?.currency?.value ?? sc.profile?.currency ?? 'USD' };
  if (typeof opts.currency !== 'string' || !/^[A-Z]{3}$/.test(opts.currency)) opts.currency = 'USD';
  const out = {};
  for (const kind of ['normal', 'missing', 'adversarial']) {
    const r = await renderFixture(html, ec.variables, kind, opts);
    if (!r.ok) { c.html(kind === 'missing' ? 'P-08' : 'P-07', 'critical', `Rendering with the ${kind} fixture failed: ${short(r.error, 160)}`, { recommended_fix: 'Fix the placeholder syntax (see skills/email-template-builder/references/placeholder-syntax.md).' }); continue; }
    out[kind] = r.output;
  }
  if (out.adversarial) {
    const count = (h) => parseHtml(h).tokens.filter((x) => x.type === 'open' && (x.name === 'script' || x.attrOrder.some((a) => /^on[a-z]+$/.test(a)))).length;
    const raw = ['<script>alert("ek-xss")', '<img src=x onerror', '</td></tr></table> Lorem'].some((needle) => out.adversarial.includes(needle));
    if (raw || count(out.adversarial) > count(out.normal ?? html)) c.html('P-07', 'critical', 'The adversarial fixture produced unescaped markup: a hostile value (a <script> element, an event handler or closing table tags) reached the output as HTML.', { recommended_fix: 'Output variables only through {{ … }} in text or quoted attribute values. A variable is HTML only if the registry declares trusted_html; do not rely on that to make markup work.' });
  }
  if (out.missing) {
    const doc = parseHtml(out.missing);
    const body = doc.elements.find((e) => e.name === 'body');
    const problems = [];
    for (const e of doc.elements) {
      if (!body || !closest(e, (p) => p === body) || closest(e, hidesContent)) continue;
      if (e.name === 'a' && 'href' in e.attrs && (!e.attrs.href.trim() || e.attrs.href.trim() === '#')) problems.push(`a link has an empty href (${short(textOf(e), 30)})`);
      if (e.name === 'img' && !(e.attrs.src ?? '').trim()) problems.push('an image has an empty src');
      if (/^(h[1-6]|p|a|li)$/.test(e.name) && !e.style.get('border-top') && !squash(textOf(e)) && !doc.elements.some((x) => x.name === 'img' && closest(x, (p) => p === e))) problems.push(`an empty <${e.name}> element`);
    }
    const normalText = out.normal ? squash(visibleText(parseHtml(out.normal)).map((n) => n.text).join(' ')) : '';
    const missingText = squash(visibleText(doc).map((n) => n.text).join(' '));
    for (const re of [/\s[,;!?](?:\s|$)/, /\(\s*\)/, /\b(?:undefined|NaN|null)\b/, /\[object Object\]/]) {
      const m = re.exec(missingText);
      if (m && !re.test(normalText)) problems.push(`text reads "…${missingText.slice(Math.max(0, m.index - 20), m.index + 12)}…"`);
    }
    if (!missingText) problems.push('no text is left');
    for (const p of [...new Set(problems)].slice(0, 4)) c.html('P-08', 'critical', `With all optional variables absent, ${p}.`, { recommended_fix: 'Give the optional variable a default from the content file, or wrap the whole block in {% if %} … {% endif %}.' });
  }
  return out;
}

// ───────────────────────────── entry point ─────────────────────────────

/**
 * Lint one email (static rules). Returns the findings plus what the browser checks and previews need.
 * @returns {Promise<{findings:object[], html?:string, renders?:object, bytes?:number, ec:object, add:object}>}
 */
export async function lintEmailStatic(sc, t) {
  const c = collector(t);
  const ec = loadEmailContext(sc, t);
  if (!ec.content) c.source('TPL-03', 'critical', `The content file ${t.content} is missing or unreadable; content-dependent checks cannot run.`, { recommended_fix: 'Run the copy stage for this email first (email-copywriter).', owner_skill: 'email-copywriter' });
  if (!ec.planEntry) c.source('TPL-03', 'critical', `plan/email-plan.json has no entry for ${t.emailId}; tier, legal class and motion are unknown.`, { recommended_fix: 'Only planned emails get templates (email-strategy-planner).', owner_skill: 'email-strategy-planner' });
  else if (!ec.workflow) c.source('TPL-03', 'critical', `The workflow ${ec.planEntry.workflow_id} is missing, so the variable registry is unknown.`, { recommended_fix: 'Run the workflows stage first (email-workflow-generator).', owner_skill: 'email-workflow-generator' });
  if (ec.content && ec.content.lang !== t.lang) c.source('TPL-03', 'critical', `The template directory is for language "${t.lang}" but the content file says "${ec.content.lang}".`);

  const compiled = await compileSource(sc, t);
  c.list.push(...compiled.findings);
  checkSourceIndirection(compiled.source, sc, c);
  checkSourcePlaceholders(compiled.source, ec, c);
  let htmlUsage = null;
  let renders = null;
  let bytes;
  if (compiled.ok) {
    const html = compiled.html;
    const onDisk = path.join(sc.root, t.html);
    const fixBuild = `Run: node kit/cli.mjs template build --store ${sc.store} --email ${t.emailId}`;
    if (!fs.existsSync(onDisk)) c.html('TPL-02', 'critical', 'email.html does not exist.', { recommended_fix: fixBuild });
    else if (fs.readFileSync(onDisk, 'utf8') !== html) c.html('TPL-02', 'critical', 'email.html is not the current compiled output of source.mjml and the theme (stale, or edited by hand).', { recommended_fix: `${fixBuild}. Never edit email.html.` });
    const doc = parseHtml(html);
    const ctx = checkStructure(doc, sc, ec, t, c);
    Object.assign(ctx, checkLayoutAndCss(doc, sc, ec, t, c, ctx));
    Object.assign(ctx, checkTypographyAndColour(doc, sc, ec, t, c, ctx));
    checkImagesLinksA11y(doc, sc, ec, t, c, ctx);
    htmlUsage = checkPlaceholderContexts(html, doc, ec, c);
    // P-06
    const want = [...blankComments(compiled.source).matchAll(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g)].map((m) => m[0]).sort();
    const got = [...blankComments(html).matchAll(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g)].map((m) => m[0]);
    // the subject placeholder appears twice in MJML output (title and the generated aria-label)
    const titleRaw = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? '';
    for (const m of titleRaw.matchAll(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g)) { const i = got.indexOf(m[0]); if (i >= 0) got.splice(i, 1); }
    got.sort();
    if (want.join('\n') !== got.join('\n')) {
      const lost = want.filter((p) => !got.includes(p));
      const added = got.filter((p) => !want.includes(p));
      c.html('P-06', 'critical', `Placeholders in email.html differ from source.mjml${lost.length ? `; missing or altered: ${short(lost.slice(0, 3).join(' '), 120)}` : ''}${added.length ? `; unexpected: ${short(added.slice(0, 3).join(' '), 120)}` : ''}${!lost.length && !added.length ? ' (different counts)' : ''}.`, { recommended_fix: 'Move the placeholder into mj-raw or plain text content, use single quotes inside attribute values, and rebuild.' });
    }
    bytes = checkSize(html, ec, c);
    if (ec.workflow) renders = await renderAndCheck(html, sc, ec, t, c);
    checkPlainText(sc, ec, t, htmlUsage, c);
    return { findings: c.list, html, renders, bytes, ec, add: c };
  }
  checkPlainText(sc, ec, t, null, c);
  return { findings: c.list, ec, add: c };
}

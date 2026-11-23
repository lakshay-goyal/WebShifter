// Template stage core (PRD §14.2): discovery of templates, per-email context, MJML build and the plain-text renderer.
// The model writes templates/<email_id>/<lang>/source.mjml; everything here is mechanical.
//
// Theme value references. Raw HTML inside mj-raw cannot receive mj-class attributes (VML attributes for Outlook
// are the practical case), so a source may write `ek-theme(<key>)` there; the build replaces it with the value the
// generated theme publishes in its `ek-theme-values` comment (kit/lib/theme.mjs). The source therefore still carries
// no literal design value, and a theme change rebuilds the email without touching the source (PRD §14.3).
// Anything that compiles a source must go through compileSource() below, not compileMjml() directly.
import fs from 'node:fs';
import path from 'node:path';
import { storeDir, globStore, readJson } from './paths.mjs';
import { compileMjml, THEME_INCLUDE } from './mjml.mjs';
import { finding } from './findings.mjs';
import { parsePlaceholders, resolvePlaceholders, lookupVariable } from './placeholders.mjs';

export const OWNER = 'email-template-builder';
export const THEME_REL = 'design/theme.mjml';
export const THEME_REF_RE = /ek-theme\(([a-z0-9.-]+)\)/g;
const EMAIL_ID_RE = /^em_[a-z0-9_]{3,60}$/;

export const tfinding = (f) => finding({ area: 'template', owner_skill: OWNER, ...f });

/**
 * Templates present in a store (one per templates/<email_id>/<lang>/source.mjml), optionally limited to email IDs.
 * @returns {{emailId:string, lang:string, dir:string, source:string, html:string, txt:string, content:string}[]} store-relative POSIX paths
 */
export function listTemplates(store, only = null) {
  const root = storeDir(store);
  return globStore(root, 'templates/*/*/source.mjml')
    .map((rel) => {
      const [, emailId, lang] = rel.split('/');
      const dir = `templates/${emailId}/${lang}`;
      return { emailId, lang, dir, source: rel, html: `${dir}/email.html`, txt: `${dir}/email.txt`, content: `content/${emailId}.${lang}.content.json` };
    })
    .filter((t) => EMAIL_ID_RE.test(t.emailId) && (!only?.length || only.includes(t.emailId)));
}

const tryJson = (file) => { try { return readJson(file); } catch { return null; } };

/** Store-level inputs shared by every email: plan, profile, tokens, theme text, workflows by id. */
export function loadStoreContext(store) {
  const root = storeDir(store);
  const workflows = {};
  for (const rel of globStore(root, 'workflows/*.workflow.json')) {
    const wf = tryJson(path.join(root, rel));
    if (wf?.workflow_id) workflows[wf.workflow_id] = wf;
  }
  const themeFile = path.join(root, THEME_REL);
  return {
    store, root,
    plan: tryJson(path.join(root, 'plan/email-plan.json')),
    profile: tryJson(path.join(root, 'business-profile.json')),
    tokens: tryJson(path.join(root, 'design/email.tokens.json')),
    theme: fs.existsSync(themeFile) ? fs.readFileSync(themeFile, 'utf8') : null,
    workflows,
  };
}

/** Per-email inputs: content file, plan entry (tier, legal class, motion) and the workflow's variable registry. */
export function loadEmailContext(sc, t) {
  const content = tryJson(path.join(sc.root, t.content));
  const planEntry = sc.plan?.emails?.[t.emailId] ?? null;
  const workflow = planEntry ? sc.workflows[planEntry.workflow_id] ?? null : null;
  return {
    content, planEntry, workflow,
    variables: workflow?.variables ?? [],
    tier: planEntry?.presentation_tier ?? null,
    legalClass: planEntry?.legal_class ?? workflow?.legal_class ?? null,
    scenario: workflow?.scenario ?? sc.plan?.workflows?.[planEntry?.workflow_id]?.scenario ?? null,
    motion: planEntry?.motion ?? 'none',
  };
}

/** Values the theme publishes for raw HTML (see header). → Map key → value */
export function themeValues(themeText) {
  const m = /<!--\s*ek-theme-values\s+(\{[\s\S]*?\})\s*-->/.exec(themeText ?? '');
  if (!m) return {};
  try { return JSON.parse(m[1]); } catch { return {}; }
}

/** mj-class names the theme defines. */
export function themeClasses(themeText) {
  return new Set([...String(themeText ?? '').matchAll(/<mj-class\s+name="([^"]+)"/g)].map((m) => m[1]));
}

/** Replace ek-theme(<key>) references (not those inside ordinary comments). Unknown keys are left in place and reported. */
export function resolveThemeRefs(source, values) {
  const unknown = [];
  const comments = [...source.matchAll(/<!--(?!\[if |<!\[endif\])[\s\S]*?-->/g)].map((m) => [m.index, m.index + m[0].length]);
  const text = source.replace(THEME_REF_RE, (raw, key, offset) => {
    if (comments.some(([from, to]) => offset >= from && offset < to)) return raw;
    if (Object.hasOwn(values, key)) return String(values[key]);
    unknown.push({ key, offset });
    return raw;
  });
  return { text, unknown };
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/**
 * Compile one source in strict mode against the store's theme.
 * @returns {Promise<{ok:boolean, html?:string, source:string, findings:object[]}>} findings name the source line.
 */
export async function compileSource(sc, t) {
  const file = path.join(sc.root, t.source);
  const source = fs.readFileSync(file, 'utf8');
  const findings = [];
  const fail = (f) => findings.push(tfinding({ severity: 'critical', artifact: t.source, ...f }));
  if (sc.theme === null) {
    fail({ check: 'TPL-03', message: `The theme ${THEME_REL} does not exist, so the source cannot be compiled.`, recommended_fix: `Generate it first: node kit/cli.mjs tokens theme --store ${sc.store}` });
    return { ok: false, source, findings };
  }
  if (!source.includes(THEME_INCLUDE)) {
    fail({ check: 'TPL-04', message: 'The source does not include the theme with the exact line every source uses.', recommended_fix: `Put ${THEME_INCLUDE} inside <mj-head>.` });
  }
  const { text, unknown } = resolveThemeRefs(source, themeValues(sc.theme));
  for (const { key, offset } of unknown) {
    fail({ check: 'TPL-09', location: `line ${lineOf(source, offset)}`, message: `ek-theme(${key}) is not a value the theme publishes.`, recommended_fix: 'Use a key listed in skills/email-template-builder/references/tier-layouts.md (theme values), or an mj-class.' });
  }
  if (findings.length) return { ok: false, source, findings };
  const res = await compileMjml(text, { filePath: file, designDir: path.join(sc.root, 'design') });
  if (!res.ok) {
    for (const e of res.errors.slice(0, 25)) {
      fail({ check: 'TPL-01', location: e.line ? `line ${e.line}` : '', message: `MJML strict mode: ${e.tag ? `<${e.tag}> ` : ''}${e.message}`.slice(0, 400), recommended_fix: 'Fix the source at this line and rebuild. Only documented MJML attributes are accepted.' });
    }
    return { ok: false, source, findings };
  }
  return { ok: true, html: res.html, source, findings };
}

// ───────────────────────────── plain text (PRD §20.9) ─────────────────────────────

export const TEXT_WIDTH = 78;

/**
 * How wide each placeholder is likely to print: logic tags print nothing; an output prints about as much as its
 * registry example (or 12 characters when unknown). Wrapping by the raw template text would break lines in the wrong
 * place, for example in the middle of a loop row.
 */
function printedWidths(text, variables) {
  const widths = new Map();
  const { nodes } = parsePlaceholders(text);
  for (const ref of resolvePlaceholders(nodes).refs) {
    if (ref.node.kind !== 'output' || widths.has(ref.node.raw)) continue;
    const hit = lookupVariable(variables ?? [], ref.registryPath);
    const spec = hit?.item ?? hit?.variable;
    const example = spec?.example;
    const fallback = ref.node.filters.find((f) => f.name === 'default')?.arg;
    const len = example === undefined || example === null || typeof example === 'object' ? 12 : String(example).length + (spec.type === 'money' ? 3 : 0);
    widths.set(ref.node.raw, Math.max(len, typeof fallback === 'string' ? fallback.length : 0));
  }
  return (raw) => (raw.startsWith('{%') ? 0 : widths.get(raw) ?? 12);
}

/** Split a line into words, keeping every placeholder ({{ … }} / {% … %}) and every URL as one unbreakable word. */
function words(line, widthOf) {
  const out = [];
  const re = /\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\s+|[^\s{]+|\{/g;
  let cur = { text: '', width: 0 };
  let m;
  while ((m = re.exec(line))) {
    if (/^\s+$/.test(m[0])) { if (cur.text) out.push(cur); cur = { text: '', width: 0 }; } else {
      cur.text += m[0];
      cur.width += /^\{[{%]/.test(m[0]) && m[0].length > 1 ? widthOf(m[0]) : m[0].length;
    }
  }
  if (cur.text) out.push(cur);
  return out;
}

/**
 * The plain-text part, from the content file's `plain_text` (written as text, never derived from the HTML).
 * Lines are wrapped at about 78 printed characters; a placeholder or URL is never broken, list items get a hanging
 * indent, and nothing but whitespace changes.
 * @param {object} content parsed content file  @param {object[]} [variables] the workflow's variable registry (for widths)
 */
export function renderPlainText(content, variables = [], width = TEXT_WIDTH) {
  const source = String(content?.plain_text ?? '').replace(/\r\n?/g, '\n');
  const widthOf = printedWidths(source, variables);
  const out = [];
  for (const raw of source.split('\n')) {
    const line = raw.replace(/[ \t]+$/, '');
    const lead = /^(\s*(?:[-*•]\s+|\d+[.)]\s+)?)/.exec(line)[1];
    const list = words(line.slice(lead.length), widthOf);
    if (lead.length + list.reduce((n, w) => n + w.width + 1, -1) <= width) { out.push(line); continue; }
    const hang = ' '.repeat(lead.length);
    let cur = lead;
    let used = lead.length;
    let fresh = true;
    for (const w of list) {
      if (!fresh && used + 1 + w.width > width) { out.push(cur); cur = hang + w.text; used = hang.length + w.width; } else { cur += (fresh ? '' : ' ') + w.text; used += (fresh ? 0 : 1) + w.width; }
      fresh = false;
    }
    out.push(cur);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  while (out.length && out[0] === '') out.shift();
  return out.join('\n') + '\n';
}

// ───────────────────────────── build ─────────────────────────────

/**
 * Build one email: compile source.mjml → email.html (never minified) and render email.txt from the content file.
 * Writes only inside the email's own template directory.
 * @returns {Promise<{emailId, lang, built:boolean, bytes?:number, wrote:string[], findings:object[]}>}
 */
export async function buildEmail(sc, t) {
  const ec = loadEmailContext(sc, t);
  const res = await compileSource(sc, t);
  const findings = [...res.findings];
  const wrote = [];
  const writeIfChanged = (rel, text) => {
    const abs = path.join(sc.root, rel);
    if (fs.existsSync(abs) && fs.readFileSync(abs, 'utf8') === text) return;
    fs.writeFileSync(abs, text);
    wrote.push(rel);
  };
  if (res.ok) writeIfChanged(t.html, res.html);
  if (ec.content?.plain_text) writeIfChanged(t.txt, renderPlainText(ec.content, ec.variables));
  else findings.push(tfinding({ check: 'TPL-03', severity: 'critical', artifact: t.txt, message: `The content file ${t.content} is missing or has no plain_text, so email.txt cannot be rendered.`, recommended_fix: 'Run the copy stage for this email (email-copywriter), then rebuild.', owner_skill: 'email-copywriter' }));
  return { emailId: t.emailId, lang: t.lang, built: res.ok, bytes: res.ok ? Buffer.byteLength(res.html) : undefined, wrote, findings };
}

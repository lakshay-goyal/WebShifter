// Deterministic content checks behind `validate content` and `content lint` (one rule set; blueprint §3.6 checklist).
// Rules the PRD numbers keep their PRD IDs (P-01, P-02, P-03, P-05, SEC-5, SEC-6, SEC-9, SEC-10, X-02, X-03); the
// rest are CNT-01 … CNT-12. Every ID is documented in skills/email-copywriter/references/lint-checks.md.
// The pattern scans are English word lists plus language-neutral number, currency and percentage patterns: they can
// say that something looks like an uncited claim, never that a text is free of one. Rules are pure: read only.
import { finding } from '../findings.mjs';
import { globStore } from '../paths.mjs';
import { parsePlaceholders, resolvePlaceholders, lookupVariable, runtimeSyntaxProblems } from '../placeholders.mjs';
import { FOOTER_VARIABLES, COPY_ALLOWED_STATUSES } from '../reserved.mjs';
import { requiredFooter } from '../workflow-compliance.mjs';

const OWNER = 'email-copywriter';

// ---------------------------------------------------------------------------------------------------------------
// Patterns
// ---------------------------------------------------------------------------------------------------------------
const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
const SPELLED = 'two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty|sixty|ninety';
const UNIT = 'seconds?|minutes?|mins?|hours?|hrs?|days?|nights?|weeks?|months?|years?';

/** Statements about elapsed time (PRD §17.4). Allowed only when the content file sets timing_sensitive: true. */
const ELAPSED_RE = new RegExp([
  `\\b(?:${NUM}|an?|one|${SPELLED}|a few|few|several|a couple of|some)\\s+(?:${UNIT})\\s+ago\\b`,
  '\\b(?:a (?:little )?while ago|a moment ago|moments ago|a short time ago|just now|earlier today|yesterday|last (?:night|week|month|year)|this morning|the other day)\\b',
  `\\bit(?:['’]s| is| has)? been\\s+(?:${NUM}|an?|${SPELLED}|a few|several|some|so long|too long)\\b`,
  `\\b(?:${NUM}|an?|${SPELLED}|a few|several)\\s+(?:${UNIT})\\s+since\\b`,
  '\\bsince you(?:r| last|[’\']ve)?\\s+(?:left|visited|last|placed|ordered|signed|joined|been)\\b',
].join('|'), 'gi');

/** Protected statements (PRD §9.4): a match outside a cited block is a critical finding (CNT-04). */
const PROTECTED = [
  { label: 'price or currency amount', re: new RegExp(`[$€£¥₹]\\s?${NUM}|\\b${NUM}\\s?(?:USD|EUR|GBP|CAD|AUD|dollars?|euros?|pounds?|cents?)\\b|\\b(?:USD|EUR|GBP|CAD|AUD)\\s?${NUM}`, 'gi') },
  { label: 'percentage', re: new RegExp(`\\b${NUM}\\s?(?:%|percent\\b|per cent\\b)|\\bhalf(?:[- ]price| off)\\b`, 'gi') },
  { label: 'duration or delivery time', re: new RegExp([
    `\\b(?:${NUM}|${SPELLED})(?:\\s*(?:-|–|to)\\s*(?:${NUM}|${SPELLED}))?[\\s-]+(?:business |working |calendar )?(?:${UNIT})\\b`,
    `\\b(?:within|in|under|after|every|up to|takes?|for)\\s+(?:an?|one)\\s+(?:business |working )?(?:hour|day|night|week|month|year)\\b`,
    '\\b(?:24\\/7|overnight|next[- ]day|same[- ]day|next business day)\\b',
  ].join('|'), 'gi') },
  { label: 'offer, guarantee or stock statement', re: new RegExp([
    '\\bfree (?:shipping|delivery|returns?|gifts?|samples?|exchanges?)\\b', '\\bmoney[- ]back\\b', '\\bguarantee[ds]?\\b', '\\bwarrant(?:y|ies)\\b',
    '\\b(?:discount|coupon|voucher)s?\\b', '\\bpromo(?:tional)? codes?\\b', `\\bonly\\s+${NUM}\\s+left\\b`, '\\b(?:low|limited) stock\\b', '\\bselling (?:out|fast)\\b',
    '\\bwhile (?:stocks?|supplies) last\\b', `\\b${NUM}\\+?\\s*[km]?\\s+(?:5-star |five-star )?(?:reviews|ratings|happy customers|customers|orders|sold)\\b`,
  ].join('|'), 'gi') },
  { label: 'deadline or expiry', re: /\b(?:expir(?:es|ed|ing|y)|valid until|until midnight|last chance|limited[- ]time|today only|final hours?|ends (?:today|tonight|tomorrow|soon|in|at|on)\b|hurry)\b/gi },
];
/** Softer signals: a match outside a cited block is a warning (CNT-05). */
const SOFT = [
  { label: 'superlative', re: /\b(?:best(?!\s+(?:regards|wishes))|fastest|cheapest|lowest|highest|finest|greatest|largest|biggest|leading|top[- ]rated|award[- ]winning|world[- ]class|world['’]s|number one|unbeatable|unmatched|risk[- ]free)\b|#1\b/gi },
  { label: 'number', re: new RegExp(`\\b${NUM}\\b`, 'g') },
];
/** Promotional language; in a transactional email it is a critical finding (SEC-6 in the subject, CNT-07 elsewhere). */
const PROMO_RE = new RegExp([
  `\\b${NUM}\\s?% off\\b`, '\\b(?:on )?sale\\b', '\\bdiscounts?\\b', '\\bcoupons?\\b', '\\bpromo(?:tion|tional)?(?: codes?)?s?\\b', '\\bvouchers?\\b',
  '\\b(?:special|exclusive) offers?\\b', '\\blimited[- ]time\\b', '\\b(?:shop|buy) now\\b', '\\bshop (?:the|our)\\b', '\\bnew arrivals?\\b', '\\bbest[- ]sellers?\\b',
  '\\byou (?:may|might) also like\\b', '\\brecommended for you\\b', '\\bcomplete (?:the|your) (?:look|set)\\b', '\\brefer a friend\\b',
  '\\bfree (?:shipping|delivery|gifts?)\\b', `\\bsave (?:up to )?[$€£]?${NUM}`, '\\btreat yourself\\b', "\\bdon['’]t miss\\b",
].join('|'), 'gi');
/** Variable paths that carry a reset, verification or sign-in link (SEC-10), for example customer.reset_url. */
const SECURITY_LINK_RE = /(?:^|[._])(?:reset|verif[a-z]*|magic|otp|one_time|activation)(?:[._]|$)/;

const stripPlaceholders = (t) => String(t).replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, ' ');
const stripUrls = (t) => t.replace(/\b(?:https?:\/\/|mailto:)\S+/gi, ' ');
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const allMatches = (re, text) => [...text.matchAll(new RegExp(re.source, re.flags))].map((m) => ({ text: m[0], index: m.index }));
const blank = (text, matches) => { let t = text; for (const m of matches) t = t.slice(0, m.index) + ' '.repeat(m.text.length) + t.slice(m.index + m.text.length); return t; };

/**
 * Scan one prepared text. Elapsed-time expressions are taken out first (they are a separate rule), then the protected
 * groups, then the soft groups on what is left, so that a span is reported once.
 * @returns {{elapsed:object[], protectedHits:{label:string,text:string}[], softHits:{label:string,text:string}[]}}
 */
export function scanText(raw) {
  let text = stripUrls(stripPlaceholders(raw)).replace(/^\s*\d+[.)]\s/gm, ' ');
  const elapsed = allMatches(ELAPSED_RE, text);
  text = blank(text, elapsed);
  const protectedHits = [];
  for (const g of PROTECTED) {
    const hits = allMatches(g.re, text);
    text = blank(text, hits);
    protectedHits.push(...hits.map((h) => ({ label: g.label, text: h.text })));
  }
  const softHits = [];
  for (const g of SOFT) {
    const hits = allMatches(g.re, text);
    text = blank(text, hits);
    softHits.push(...hits.map((h) => ({ label: g.label, text: h.text })));
  }
  return { elapsed, protectedHits, softHits };
}

// ---------------------------------------------------------------------------------------------------------------
// Content walking
// ---------------------------------------------------------------------------------------------------------------
const SKIP_KEYS = new Set(['type', 'id', 'claims', 'variant', 'style', 'columns', 'source', 'if', 'blocks', 'else', 'level', 'limit', 'ordered', 'width', 'height']);

/** Strings of one block (not of nested blocks), each with its location and kind: url (href, src), attr (alt), code, text. */
function blockStrings(block, loc) {
  const out = [];
  const walk = (node, at, key) => {
    if (typeof node === 'string') out.push({ location: at, text: node, kind: key === 'href' || key === 'src' ? 'url' : key === 'alt' ? 'attr' : block.type === 'code' && key === 'value' ? 'code' : 'text' });
    else if (Array.isArray(node)) node.forEach((v, i) => walk(v, `${at}/${i}`, key));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!SKIP_KEYS.has(k)) walk(v, `${at}/${k}`, k);
  };
  walk(block, loc, null);
  return out;
}

/** The `if` of a conditional block parsed with the shared placeholder parser. */
function parseIf(expr) {
  const { nodes, errors } = parsePlaceholders(`{% if ${expr} %}`);
  return errors.length || nodes[0]?.kind !== 'if' ? null : nodes[0];
}

/**
 * Flatten blocks in document order.
 * @returns {{block:object, location:string, cited:boolean, guards:string[], claims:object[]}[]}
 *   guards: variables whose presence an enclosing conditional block has tested; claims: claims in force for the block.
 */
function flattenBlocks(blocks, loc = '/blocks', ctx = { cited: false, guards: [], claims: [] }) {
  const out = [];
  (blocks ?? []).forEach((block, i) => {
    const at = `${loc}/${i}`;
    const claims = [...ctx.claims, ...(block.claims ?? [])];
    const own = { ...ctx, cited: claims.length > 0, claims };
    out.push({ block, location: at, ...own });
    if (block.type === 'conditional') {
      const node = parseIf(block.if);
      const guards = node && !node.op ? [...ctx.guards, node.path] : ctx.guards;
      out.push(...flattenBlocks(block.blocks, `${at}/blocks`, { ...own, guards }));
      out.push(...flattenBlocks(block.else, `${at}/else`, own));
    }
  });
  return out;
}

/** Upper bound of each counter over the alternatives of conditional blocks. */
function countBlocks(blocks) {
  const zero = () => ({ primary: 0, secondary_button: 0, text_link: 0, image: 0, hero: 0, product_row: 0, code: 0 });
  const total = zero();
  for (const b of blocks ?? []) {
    if (b.type === 'conditional') {
      const [x, y] = [countBlocks(b.blocks), countBlocks(b.else)];
      for (const k of Object.keys(total)) total[k] += Math.max(x[k], y[k]);
    } else if (b.type === 'button') total[b.variant === 'secondary' ? 'secondary_button' : 'primary'] += 1;
    else if (b.type === 'text_link') total.text_link += 1;
    else if (b.type === 'image') total.image += 1;
    else if (b.type === 'hero') { total.hero += 1; if (b.image) total.image += 1; } else if (b.type === 'product_row') { total.product_row += 1; total.image += b.limit ?? 4; } else if (b.type === 'code') total.code += 1;
  }
  return total;
}

// ---------------------------------------------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------------------------------------------
export async function check({ root, files, load, schemaInvalid }) {
  const workflows = {};
  for (const rel of globStore(root, 'workflows/*.workflow.json')) {
    const wf = load(rel);
    if (wf?.workflow_id) workflows[wf.workflow_id] = wf;
  }
  const docs = files.filter((rel) => !schemaInvalid.has(rel)).map((rel) => ({ rel, content: load(rel) })).filter((d) => d.content);
  return checkContents({ docs, plan: load('plan/email-plan.json'), profile: load('business-profile.json'), workflows });
}

/**
 * @param {{docs:{rel:string, content:object}[], plan:object|null, profile:object|null, workflows:Record<string,object>}} o
 * @returns {object[]} findings
 */
export function checkContents({ docs, plan, profile, workflows }) {
  const out = [];
  const usedByEmail = new Map();
  for (const { rel, content } of docs) {
    out.push(...checkContent({ rel, content, plan, profile, workflows }));
    usedByEmail.set(content.email_id, [...(usedByEmail.get(content.email_id) ?? []), { rel, lang: content.lang, used: [...(content.variables_used ?? [])].sort().join(', ') }]);
  }
  // CNT-12 — every language version of an email uses the same variables.
  for (const versions of usedByEmail.values()) {
    for (const v of versions.slice(1)) {
      if (v.used !== versions[0].used) {
        out.push(finding({ check: 'CNT-12', severity: 'warning', area: 'content', artifact: v.rel, location: '/variables_used',
          message: `Language "${v.lang}" uses different variables from "${versions[0].lang}" (${v.used || 'none'} against ${versions[0].used || 'none'}).`,
          recommended_fix: 'Write each language from the same structure and keep the placeholders identical.', owner_skill: OWNER }));
      }
    }
  }
  return out;
}

export function checkContent({ rel, content, plan, profile, workflows }) {
  const out = [];
  const add = (check, severity, location, message, recommended_fix, area = 'content') =>
    out.push(finding({ check, severity, area, artifact: rel, location, message, recommended_fix, owner_skill: OWNER }));

  // CNT-01 — the file is the planned email it says it is.
  const fileName = rel.split('/').pop();
  if (fileName !== `${content.email_id}.${content.lang}.content.json`) add('CNT-01', 'critical', '/email_id', `File name "${fileName}" does not match email_id "${content.email_id}" and lang "${content.lang}".`, `Name the file ${content.email_id}.${content.lang}.content.json.`);
  const planEmail = plan?.emails?.[content.email_id];
  const planWf = planEmail ? plan.workflows?.[planEmail.workflow_id] : null;
  const wf = planEmail ? workflows?.[planEmail.workflow_id] : null;
  if (!plan) add('CNT-01', 'critical', '', 'The email plan is missing or unreadable, so this content cannot be checked against it.', 'Run the plan stage first.');
  else if (!planEmail) add('CNT-01', 'critical', '/email_id', `Email "${content.email_id}" is not in the plan.`, 'Write content only for planned emails.');
  else {
    if (!(planEmail.languages ?? []).includes(content.lang)) add('CNT-01', 'critical', '/lang', `Language "${content.lang}" is not planned for "${content.email_id}" (planned: ${(planEmail.languages ?? []).join(', ')}).`, 'Write only the planned languages.');
    if (!wf) add('CNT-01', 'critical', '', `Workflow "${planEmail.workflow_id}" has no file yet, so the variables this email may use are unknown.`, 'Run the workflows stage first.');
  }
  const variables = wf?.variables ?? null;
  const tier = planEmail?.presentation_tier;
  const legalClass = planEmail?.legal_class;
  const transactional = legalClass === 'transactional';
  const markets = profile?.markets?.value ?? plan?.markets ?? [];

  const flat = flattenBlocks(content.blocks);
  const strings = [
    { location: '/subject', text: content.subject, kind: 'subject', cited: false, guards: [] },
    { location: '/preview_text', text: content.preview_text, kind: 'preview', cited: false, guards: [] },
    { location: '/plain_text', text: content.plain_text, kind: 'plain', cited: false, guards: [] },
    ...flat.flatMap((f) => blockStrings(f.block, f.location).map((s) => ({ ...s, cited: f.cited, guards: f.guards }))),
  ].filter((s) => typeof s.text === 'string');

  // P-01, P-02, P-03, P-05, SEC-9 — placeholders parse, resolve in the registry and are used where they may be.
  const used = new Set();
  const outputsByString = new Map();
  const resolveRef = (registryPath, location, what) => {
    if (!variables) return null;
    const hit = lookupVariable(variables, registryPath);
    if (!hit) add('P-01', 'critical', location, `${what} "${registryPath}" is not declared in the variables of workflow "${wf.workflow_id}".`, 'Use only declared variables. If the email needs a new value, the workflow generator must declare it; never invent one in copy.');
    return hit;
  };
  const runtime = !!plan?.runtime_profile;
  for (const s of strings) {
    // P-09 — the plan targets the plugin runtimes: only the runtime subset of the placeholder language.
    if (runtime) for (const message of runtimeSyntaxProblems(s.text)) add('P-09', 'critical', s.location, message, 'Use only {{ v }}, | url, | money, | date: "short"|"long", | default and the single for-loop form (see references/placeholder-syntax.md).', 'content');
    const parsed = parsePlaceholders(s.text);
    for (const e of parsed.errors) add('P-02', 'critical', s.location, e.message, 'Use only the neutral placeholder syntax (see references/placeholder-syntax.md).');
    const resolved = resolvePlaceholders(parsed.nodes);
    for (const e of resolved.errors) add('P-02', 'critical', s.location, e.message, 'Close every {% if %} and {% for %} inside the same string; nest at most two levels.');
    const outputs = [];
    for (const ref of resolved.refs) {
      used.add(ref.registryPath.split('[]')[0]);
      if (ref.node.kind === 'output') outputs.push(ref);
      const hit = resolveRef(ref.registryPath, s.location, 'Placeholder');
      if (!hit) continue;
      const decl = hit.item ?? hit.variable;
      if (ref.node.kind === 'for' && decl.type !== 'array') add('P-02', 'critical', s.location, `{% for %} loops over "${ref.registryPath}", which is of type ${decl.type}, not array.`, 'Loop only over array variables.');
      if (ref.node.kind !== 'output') continue;
      const optional = hit.item ? hit.item.required === false : hit.variable.required === false;
      const hasDefault = ref.node.filters.some((f) => f.name === 'default');
      if (optional && !hasDefault && !ref.guarded && !s.guards.includes(ref.registryPath)) {
        add('P-05', 'critical', s.location, `Optional variable "${ref.registryPath}" has no default and is not inside a conditional.`, 'Add | default: "…" or wrap the text in a conditional on that variable.');
      }
      if ((s.kind === 'subject' || s.kind === 'preview') && [hit.variable.pii, hit.item?.pii].includes('sensitive')) {
        add('SEC-9', 'critical', s.location, `Sensitive variable "${ref.registryPath}" may not appear in the subject or preview text.`, 'Remove it from the subject and preview.', 'compliance');
      }
      const context = hit.item ? hit.item.context : hit.variable.context;
      if (context) {
        const allowed = { subject: ['subject'], preview: ['subject', 'html_text'], url: ['url'], attr: ['html_attr', 'html_text'], text: ['html_text'], code: ['html_text'] }[s.kind];
        if (allowed && !allowed.some((c) => context.includes(c))) add('P-03', 'critical', s.location, `Variable "${ref.registryPath}" is not allowed in this place (its contexts: ${context.join(', ') || 'none'}; needed: ${allowed.join(' or ')}).`, 'Use the variable only where its registry entry allows.');
      }
      if (s.kind === 'url' && s.text.trim() === ref.node.raw && !ref.node.filters.some((f) => f.name === 'url')) add('P-03', 'critical', s.location, `"${ref.registryPath}" is used as a whole URL without the url filter.`, 'Write {{ … | url }}.');
    }
    outputsByString.set(s.location, outputs);
  }
  flat.forEach((f) => {
    const b = f.block;
    if (b.type === 'line_items' || b.type === 'product_row') {
      used.add(b.source);
      const hit = resolveRef(b.source, `${f.location}/source`, 'Block source');
      if (hit && hit.variable.type !== 'array') add('P-02', 'critical', `${f.location}/source`, `Block source "${b.source}" is of type ${hit.variable.type}, not array.`, 'Point the block at an array variable.');
    }
    if (b.type === 'conditional' && runtime) add('P-09', 'critical', `${f.location}/if`, 'Conditional blocks compile to {% if %}, which the plugin runtime does not execute.', 'Remove the conditional block; use | default for optional values.');
    if (b.type === 'conditional') {
      const node = parseIf(b.if);
      if (!node) add('P-02', 'critical', `${f.location}/if`, `Condition "${b.if}" is not a variable test or a single comparison to a literal.`, 'Use a variable name, or one comparison such as order.total_price >= 100.');
      else { used.add(node.path); resolveRef(node.path, `${f.location}/if`, 'Condition variable'); }
    }
  });
  for (const el of content.footer?.elements ?? []) for (const p of FOOTER_VARIABLES[el] ?? []) used.add(p);

  // CNT-02 — variables_used is exactly the computed set, and a subset of the workflow's variables.
  const declaredUsed = new Set(content.variables_used ?? []);
  const missing = [...used].filter((p) => !declaredUsed.has(p)).sort();
  const extra = [...declaredUsed].filter((p) => !used.has(p)).sort();
  if (missing.length || extra.length) {
    add('CNT-02', 'critical', '/variables_used', `variables_used does not match the content${missing.length ? `; missing: ${missing.join(', ')}` : ''}${extra.length ? `; not used: ${extra.join(', ')}` : ''}.`,
      `Set variables_used to: ${[...used].sort().join(', ') || '(empty)'}.`);
  }
  if (variables) {
    for (const p of declaredUsed) if (!lookupVariable(variables, p) && !used.has(p)) add('CNT-02', 'critical', '/variables_used', `variables_used lists "${p}", which workflow "${wf.workflow_id}" does not declare.`, 'List only declared variables.');
    for (const el of content.footer?.elements ?? []) for (const p of FOOTER_VARIABLES[el] ?? []) if (!lookupVariable(variables, p)) add('P-01', 'critical', '/footer/elements', `Footer element "${el}" needs the variable "${p}", which workflow "${wf.workflow_id}" does not declare.`, 'The workflow generator must declare it.');
  }

  // CNT-03 — every claim cites an existing fact that copy may use.
  const facts = new Map((profile?.facts ?? []).map((f) => [f.id, f]));
  flat.forEach((f) => (f.block.claims ?? []).forEach((c, i) => {
    const fact = facts.get(c.fact_id);
    const at = `${f.location}/claims/${i}`;
    if (!fact) add('CNT-03', 'critical', at, `Claim cites "${c.fact_id}", which is not a fact in the business profile.`, 'Cite an existing fact, or remove the sentence. Never invent a fact.');
    else if (!COPY_ALLOWED_STATUSES.includes(fact.status)) add('CNT-03', 'critical', at, `Claim cites "${c.fact_id}", whose status is ${fact.status}. Copy may use only user_provided or verified facts.`, 'Remove the sentence or write a neutral alternative, and add the email to the open confirmations.');
  }));

  // CNT-04, CNT-05, CNT-06, CNT-11 — pattern scans.
  const citedText = strings.filter((s) => s.cited && s.kind !== 'url');
  const excused = new Set(citedText.flatMap((s) => { const r = scanText(s.text); return [...r.protectedHits, ...r.softHits].map((h) => norm(h.text)); }));
  for (const s of strings) {
    if (s.kind === 'url' || s.kind === 'code') continue;
    const r = scanText(s.text);
    if (r.elapsed.length && content.timing_sensitive !== true) {
      add('CNT-06', 'critical', s.location, `States elapsed time (“${r.elapsed.map((m) => m.text).join('”, “')}”) but timing_sensitive is false.`, 'Rephrase without elapsed time, or set timing_sensitive: true so that the copy is revisited whenever the delay changes.');
    }
    if (s.cited) continue;
    const outsideBody = ['subject', 'preview', 'plain'].includes(s.kind);
    const open = (hits) => hits.filter((h) => !(outsideBody && excused.has(norm(h.text))));
    for (const h of open(r.protectedHits)) add('CNT-04', 'critical', s.location, `Uncited ${h.label}: “${h.text}”.`, 'State it only in a block whose claims cite a user_provided or verified fact; otherwise remove it or link to the verified policy page.');
    for (const h of open(r.softHits)) add('CNT-05', 'warning', s.location, `Uncited ${h.label}: “${h.text}”.`, 'Cite the fact that supports it, or rephrase.');
  }
  for (const f of flat) {
    if (!(f.block.claims ?? []).length) continue;
    const support = f.claims.map((c) => facts.get(c.fact_id)).filter(Boolean).map((x) => `${x.value ?? ''} ${x.url ?? ''} ${x.source?.evidence ?? ''}`).join(' ');
    const numbers = blockStrings(f.block, f.location).filter((s) => s.kind !== 'url').flatMap((s) => stripUrls(stripPlaceholders(s.text)).match(/\d[\d,]*(?:\.\d+)?/g) ?? []);
    for (const n of new Set(numbers)) if (support && !support.includes(n)) add('CNT-11', 'warning', f.location, `The number “${n}” does not appear in the fact(s) this block cites.`, 'Use the figure exactly as the cited fact states it.');
  }

  // SEC-6, CNT-07 — nothing promotional in a transactional email, as far as patterns can tell.
  if (transactional) {
    for (const s of strings) {
      if (s.kind === 'url' || s.kind === 'code') continue;
      const hits = allMatches(PROMO_RE, stripUrls(stripPlaceholders(s.text)));
      if (!hits.length) continue;
      const words = hits.map((h) => h.text).join('”, “');
      if (s.kind === 'subject') add('SEC-6', 'critical', s.location, `The subject of a transactional email reads as promotional (“${words}”).`, 'Name the transaction in the subject and nothing else.', 'compliance');
      else add('CNT-07', 'critical', s.location, `Promotional wording in a transactional email (“${words}”).`, 'Remove it. If the operator wants promotion here, the planner must reclassify the email as commercial.', 'compliance');
    }
    for (const f of flat) if (f.block.type === 'product_row') add('CNT-07', 'critical', f.location, 'A product_row block is a promotional block; transactional emails contain none.', 'Remove the block. If the operator wants it, the planner must reclassify the email as commercial.', 'compliance');
  }

  // CNT-08, CNT-09 — subject and preview.
  const rendered = (s) => {
    const refs = outputsByString.get(s.location) ?? [];
    let t = String(s.text);
    for (const ref of refs) {
      const hit = variables ? lookupVariable(variables, ref.registryPath) : null;
      const example = (hit?.item ?? hit?.variable)?.example;
      t = t.replace(ref.node.raw, typeof example === 'string' || typeof example === 'number' ? String(example) : String(ref.node.filters.find((f) => f.name === 'default')?.arg ?? 'xxxxxxxx'));
    }
    return stripPlaceholders(t).replace(/\s+/g, ' ').trim();
  };
  const subjectLength = [...rendered(strings[0])].length;
  const previewLength = [...rendered(strings[1])].length;
  if (subjectLength > 50) add('CNT-08', 'warning', '/subject', `The subject is about ${subjectLength} characters with example values; aim for under 50.`, 'Shorten the subject.');
  if (previewLength < 40 || previewLength > 90) add('CNT-08', 'warning', '/preview_text', `The preview text is about ${previewLength} characters with example values; aim for 40 to 90.`, 'Adjust the preview text.');
  if (/^\s*(?:re|fwd?|aw|wg)\s*:/i.test(content.subject)) add('CNT-09', 'critical', '/subject', 'The subject starts with a reply or forward prefix, which misrepresents the email.', 'Remove the prefix.', 'compliance');

  // SEC-5 — footer elements for the legal class and markets.
  const footer = content.footer?.elements ?? [];
  let needFooter = [];
  if (planEmail) {
    needFooter = requiredFooter({ legalClass, markets, planFooter: planWf?.footer_requirements ?? [], workflowFooter: wf?.consent?.footer_requirements ?? [] });
    const lacking = needFooter.filter((e) => !footer.includes(e));
    if (lacking.length) add('SEC-5', 'critical', '/footer/elements', `The footer lacks ${lacking.join(', ')} (required for a ${legalClass} email in ${markets.join(', ') || 'the target markets'}).`, 'Add the elements; see references/footer-requirements.md.', 'compliance');
    if (footer.includes('postal_address') && profile && !COPY_ALLOWED_STATUSES.includes(profile.sender?.postal_address?.status)) {
      add('SEC-5', 'warning', '/footer/elements', `The footer shows the postal address, but the profile's sender.postal_address is ${profile.sender?.postal_address?.status ?? 'missing'}.`, 'Ask the operator for the postal address; the email cannot be released without it.', 'compliance');
    }
  }

  // X-02, X-03 — the plain-text version carries every call to action and the required footer lines, as text.
  const plainOutputs = new Set((outputsByString.get('/plain_text') ?? []).map((r) => r.registryPath));
  const squash = (t) => String(t).replace(/\{\{\s*([\s\S]*?)\s*\}\}/g, (m, body) => `{{${body.replace(/\s+/g, '')}}}`);
  const plainSquashed = squash(content.plain_text);
  for (const f of flat) {
    if (!['button', 'text_link'].includes(f.block.type)) continue;
    const href = String(f.block.href ?? '');
    const refs = outputsByString.get(`${f.location}/href`) ?? [];
    const target = href.replace(/^mailto:/i, '').split('?')[0];
    const present = refs.length === 1 && href.trim() === refs[0].node.raw ? plainOutputs.has(refs[0].registryPath) : plainSquashed.includes(squash(target));
    if (!present) add('X-02', 'critical', '/plain_text', `The plain text does not contain the call-to-action URL of "${f.block.label}" (${href}).`, 'Write the URL out in the plain text, using the same placeholder.');
  }
  for (const el of footer) {
    const lacking = (FOOTER_VARIABLES[el] ?? []).filter((p) => !plainOutputs.has(p));
    if (!lacking.length) continue;
    const must = ['unsubscribe_link', 'sender_identity'].includes(el) && needFooter.includes(el);
    add('X-02', must ? 'critical' : 'warning', '/plain_text', `The plain text has no line for footer element "${el}" (${lacking.map((p) => `{{ ${p} }}`).join(', ')}).`, 'Add the line to the plain text.', must ? 'compliance' : 'content');
  }
  if (/<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?>/i.test(stripPlaceholders(content.plain_text))) add('X-03', 'warning', '/plain_text', 'The plain text contains markup.', 'Write the plain text as text in its own right, with no tags.');

  // CNT-10 — block types and counts within the tier's constraints (PRD §12.4).
  if (tier) {
    const c = countBlocks(content.blocks);
    const secondary = c.secondary_button + c.text_link;
    const over = (message, fix) => add('CNT-10', 'critical', '/blocks', `${tier}: ${message}`, fix);
    if (tier === 'T1') {
      if (c.hero || c.image || c.product_row) over('a T1 email carries no hero, image or product row (logo only; order item thumbnails come from line_items).', 'Remove the block.');
      if (c.primary > 1 || secondary > 0) over(`one primary call to action and no secondary ones (found ${c.primary} primary, ${secondary} secondary).`, 'Keep the single action the reader must take.');
    } else if (tier === 'T2') {
      if (c.primary > 1 || secondary > 1) over(`at most one primary and one secondary call to action (found ${c.primary} primary, ${secondary} secondary).`, 'Remove the extra calls to action.');
      if (c.product_row > 1 || flat.some((f) => f.block.type === 'product_row' && !(f.block.limit <= 2))) over('at most one product row, of two products.', 'Keep one product_row with limit 2 or less.');
      if (c.image > 3) over(`at most 3 images (found up to ${c.image}, counting a hero image and each product in a product row).`, 'Remove images.');
    } else if (tier === 'T3') {
      if (c.primary > 1 || secondary > 3) over(`at most one primary and three secondary calls to action (found ${c.primary} primary, ${secondary} secondary).`, 'Remove the extra calls to action.');
      if (c.image > 8) over(`at most 8 images (found up to ${c.image}, counting a hero image and each product in a product row).`, 'Remove images.');
    } else if (tier === 'T4') {
      if (c.hero || c.image || c.product_row) over('a T4 email reads as a message from a person: no hero, image or product row.', 'Remove the block; say it in prose.');
      if (c.primary || c.secondary_button || c.text_link > 1) over(`one text link or "just reply", and no buttons (found ${c.primary + c.secondary_button} button(s), ${c.text_link} text link(s)).`, 'Use a single text_link, or ask for a reply.');
      if (flat.some((f) => f.block.type === 'line_items' && !(Array.isArray(f.block.columns) && !f.block.columns.includes('image')))) over('line items may not show images.', 'Set columns without "image".');
    }
  }

  // SEC-10 — one-time codes and reset links only in T1, with no other link above them.
  const actions = flat.filter((f) => ['button', 'text_link', 'code'].includes(f.block.type));
  actions.forEach((f, i) => {
    const hrefRefs = outputsByString.get(`${f.location}/href`) ?? [];
    const isCode = f.block.type === 'code';
    const isSecurityLink = hrefRefs.some((r) => SECURITY_LINK_RE.test(r.registryPath));
    if (!isCode && !isSecurityLink) return;
    const what = isCode ? 'A one-time code' : 'A reset or verification link';
    if (tier && tier !== 'T1') add('SEC-10', 'critical', f.location, `${what} may appear only in a T1 email (this one is ${tier}).`, 'Security emails are T1; the planner must classify the email accordingly.', 'compliance');
    if (actions.slice(0, i).some((p) => p.block.type !== 'code')) add('SEC-10', 'critical', f.location, `${what} has another link above it.`, 'Put the code or the security link first; nothing may compete with it.', 'compliance');
  });

  return out;
}

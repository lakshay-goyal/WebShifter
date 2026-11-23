// Row builders for the workbook sheets that list files and registries (PRD §19.2 sheets 3, 5, 6, 7, 8).
// Each takes the context from loadContext() in workbook-model.mjs and returns rows whose keys are the column keys.
import fs from 'node:fs';
import path from 'node:path';
import { globStore, readJson } from './paths.mjs';
import { cmp, humanise, sentence, eventLabel, cellText } from './workbook-text.mjs';

export const REVIEW_STATUS = ['Not reviewed', 'Approved', 'Changes requested', 'Rejected'];
export const RESOLUTION = ['Open', 'Fixed', 'Accepted risk', 'Not applicable'];
export const INTEGRATION_STATUS = ['Not started', 'In progress', 'Done', 'Not applicable'];
export const OWNERS = ['Not assigned', 'Store operator', 'Developer or integrator', 'Email platform admin'];

export const legalClass = (v) => sentence(humanise(v));
const tryJson = (file) => { try { return readJson(file); } catch { return null; } };
const fileLink = (ctx, rel, text = path.posix.basename(rel)) => (ctx.exists(rel) ? { text, path: `../${rel}` } : '');

/** Availability and platform source of an event on the profile's commerce platform, from the catalogue. */
export function eventSupport(ctx, name) {
  const e = ctx.events[name];
  const p = e?.platforms?.[ctx.platform];
  return { availability: p?.availability ?? e?.default_availability ?? 'unknown', source: p?.source ?? '', derived: e?.derived ?? null };
}

// ---- Email Inventory ---------------------------------------------------------------------------------------------------

/** Every block of a content file, including blocks nested in conditionals and columns. */
function* walkBlocks(blocks) {
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || typeof b !== 'object') continue;
    yield b;
    for (const v of Object.values(b)) if (Array.isArray(v) && v.some((x) => x && typeof x === 'object' && x.type)) yield* walkBlocks(v);
  }
}

function previewLink(ctx, id, lang) {
  let names = [];
  try { names = fs.readdirSync(path.join(ctx.root, 'previews', id)).filter((n) => /\.(png|jpe?g|webp)$/i.test(n)).sort(cmp); } catch { /* no previews */ }
  const name = names.find((n) => n.split(/[._-]/).includes(lang)) ?? names[0];
  return name ? { text: name, path: `../previews/${id}/${name}` } : '';
}

/** One row per email per language. @returns {{rows:object[], firstRow:Record<string,number>}} firstRow: email → index of its first row */
export function emailInventory(ctx, tallies) {
  const rows = [];
  const firstRow = {};
  for (const id of ctx.ent.emails) {
    const planned = ctx.plan.emails?.[id] ?? {};
    for (const lang of [...ctx.emailLangs(id)].sort(cmp)) {
      firstRow[id] ??= rows.length;
      const content = ctx.content(id, lang);
      const dir = `templates/${id}/${lang}`;
      const html = path.join(ctx.root, dir, 'email.html');
      const hasHtml = fs.existsSync(html);
      const blocks = [...walkBlocks(content?.blocks)];
      const facts = [...new Set(blocks.flatMap((b) => (Array.isArray(b.claims) ? b.claims.map((c) => c?.fact_id) : [])).filter(Boolean))].sort(cmp);
      const t = tallies.emails[id] ?? { critical: 0, warning: 0 };
      rows.push({
        email_id: id,
        workflow: ctx.ent.workflowOf[id] ?? planned.workflow_id ?? '',
        purpose: planned.purpose ?? '',
        legal_class: legalClass(planned.legal_class),
        presentation_tier: planned.presentation_tier ?? '',
        tier_rule_applied: planned.tier_rule_applied === undefined ? '' : cellText(planned.tier_rule_applied),
        language: lang,
        subject: content?.subject ?? '',
        preview_text: content?.preview_text ?? '',
        primary_cta: blocks.find((b) => b.type === 'button')?.label ?? '',
        html_file: fileLink(ctx, `${dir}/email.html`),
        text_file: fileLink(ctx, `${dir}/email.txt`),
        preview_image: previewLink(ctx, id, lang),
        html_size_kb: hasHtml ? Math.round((fs.statSync(html).size / 1024) * 10) / 10 : '',
        facts_cited: facts.join(', '),
        validation: !content && !hasHtml ? '' : t.critical ? `Critical (${t.critical})` : t.warning ? `Warnings (${t.warning})` : 'Pass',
        review_status: REVIEW_STATUS[0],
        reviewer_notes: '',
      });
    }
  }
  return { rows, firstRow };
}

// ---- Personalization Variables -----------------------------------------------------------------------------------------

/**
 * Target platform names from handoff/<target>/variable-mapping.json, when a handoff has produced one. Read defensively:
 * an array of entries, an object holding one under `variables` / `mappings` / `entries`, or an object keyed by canonical path.
 * @returns {Map<string, Map<string,string>>} canonical path → target → name
 */
function targetNames(ctx) {
  const names = new Map();
  const put = (target, canonical, name) => {
    if (typeof canonical !== 'string' || typeof name !== 'string' || !name) return;
    if (!names.has(canonical)) names.set(canonical, new Map());
    names.get(canonical).set(target, name);
  };
  for (const rel of globStore(ctx.root, 'handoff/*/variable-mapping.json')) {
    const target = rel.split('/')[1];
    const doc = tryJson(path.join(ctx.root, rel));
    const body = Array.isArray(doc) ? doc : doc?.variables ?? doc?.mappings ?? doc?.entries ?? doc;
    const entries = Array.isArray(body) ? body
      : body && typeof body === 'object' ? Object.entries(body).map(([k, v]) => (typeof v === 'string' ? { canonical: k, target: v } : v && typeof v === 'object' ? { canonical: k, ...v } : null))
        : [];
    for (const e of entries) {
      if (!e || typeof e !== 'object') continue;
      put(target, e.canonical ?? e.canonical_path ?? e.path ?? e.variable, e.target_name ?? e.target ?? e.platform_name ?? e.name ?? e.expression);
    }
  }
  return names;
}

function exampleValue(v) {
  if (v.example !== undefined) return cellText(v.example);
  const item = Object.fromEntries((Array.isArray(v.items) ? v.items : []).filter((i) => i?.example !== undefined).map((i) => [i.path, i.example]));
  return Object.keys(item).length ? JSON.stringify([item]) : '';
}

/** One row per variable per workflow. */
export function variableRows(ctx) {
  const mapped = targetNames(ctx);
  const usedBy = {};
  for (const id of ctx.ent.emails) {
    usedBy[id] = new Set(ctx.emailLangs(id).flatMap((lang) => ctx.content(id, lang)?.variables_used ?? []));
  }
  const rows = [];
  for (const wfId of ctx.ent.workflows) {
    const wf = ctx.workflows[wfId];
    const emails = ctx.ent.emails.filter((e) => ctx.ent.workflowOf[e] === wfId);
    const vars = (Array.isArray(wf?.variables) ? wf.variables : []).map((v, i) => ({ v, i })).sort((a, b) => cmp(String(a.v?.path), String(b.v?.path)) || a.i - b.i);
    for (const { v } of vars) {
      const targets = new Map([...Object.entries(v?.platform_map ?? {}).filter(([, n]) => typeof n === 'string'), ...(mapped.get(v?.path) ?? [])]);
      const names = [...targets].sort((a, b) => cmp(a[0], b[0]));
      rows.push({
        workflow_id: wfId,
        variable: v?.path ?? '',
        type: v?.type ?? '',
        required: v?.required === true ? 'Yes' : 'No',
        fallback: v?.fallback ?? '',
        data_source: humanise(v?.source),
        personal_data: v?.pii ?? '',
        used_in: emails.filter((e) => usedBy[e]?.has(v?.path)).join(', '),
        target_platform_name: names.length === 1 ? names[0][1] : names.map(([t, n]) => `${t}: ${n}`).join('; '),
        example: exampleValue(v ?? {}),
      });
    }
  }
  return rows;
}

// ---- Brand Design Tokens -----------------------------------------------------------------------------------------------

/** Every token (an object with `$value`) of a token file as { path, node }, sorted by path. */
export function tokenLeaves(tokens) {
  const out = [];
  const visit = (node, at) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    if ('$value' in node) { out.push({ path: at, node }); return; }
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) visit(v, at ? `${at}.${k}` : k);
  };
  visit(tokens, '');
  return out.sort((a, b) => cmp(a.path, b.path));
}

function tokenValue(v) {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.map(tokenValue).join(', ');
  if (typeof v !== 'object') return String(v);
  if ('value' in v && 'unit' in v) return `${v.value}${v.unit}`;
  if (typeof v.hex === 'string') return v.colorSpace && v.colorSpace !== 'srgb' ? `${v.hex} (${v.colorSpace})` : v.hex;
  return JSON.stringify(v);
}

/** One row per email token. Status is "Needs confirmation" for low-confidence values and for contrast below the required ratio. */
export function tokenRows(ctx) {
  const brand = new Map(tokenLeaves(ctx.brandTokens).map((t) => [t.path, t.node]));
  return tokenLeaves(ctx.emailTokens).map(({ path: at, node }) => {
    const ext = node.$extensions?.['dev.emailkit'] ?? {};
    const from = typeof ext.derived_from === 'string' ? ext.derived_from : '';
    const c = ext.contrast;
    return {
      token: at,
      group: at.split('.')[0],
      email_value: tokenValue(node.$value),
      swatch: node.$type === 'color' && /^#[0-9a-fA-F]{6}$/.test(node.$value) ? node.$value.toLowerCase() : '',
      website_value: from ? `${from}${brand.has(from) ? `: ${tokenValue(brand.get(from).$value)}` : ''}` : '',
      transformation: ext.transform ?? '',
      contrast_ratio: c ? `${c.ratio}:1 against ${c.against} (minimum ${c.required}:1)` : '',
      confidence: ext.confidence ?? '',
      status: ext.confidence === 'low' || (c && c.ratio < c.required) ? 'Needs confirmation' : 'OK',
    };
  });
}

// ---- Integration Requirements ------------------------------------------------------------------------------------------

const taskText = (e) => (typeof e === 'string' ? e : e?.description ?? e?.item ?? e?.name ?? JSON.stringify(e));

/** Distinct requirements as keys (`event:…`, `capability:…`, `task:…`): the entity count for the consistency check. */
export function requirementKeys(ctx) {
  const keys = new Set();
  for (const wf of Object.values(ctx.workflows)) {
    if (!wf) continue;
    if (wf.trigger?.event) keys.add(`event:${wf.trigger.event}`);
    for (const e of wf.integration?.required_events ?? []) keys.add(`event:${e}`);
    for (const e of wf.integration?.custom_events ?? []) keys.add(`event:${e}`);
    for (const c of wf.integration?.required_capabilities ?? []) keys.add(`capability:${c}`);
    if (wf.integration?.notes) keys.add(`task:${wf.integration.notes}`);
  }
  for (const e of Array.isArray(ctx.plan.operator_supplies) ? ctx.plan.operator_supplies : []) keys.add(`task:${taskText(e)}`);
  return keys;
}

const EVENT_WORK = {
  native: () => 'None — available on the platform',
  derivable: (d, events) => `Derive it from existing platform events${d?.from ? `: "${eventLabel(events, d.from)}"${d.absent ? ` without "${eventLabel(events, d.absent)}"` : ''}` : ''}`,
  custom: () => 'Custom event: the store or an integration must send it to the email platform',
  unknown: () => 'Confirm availability on the target platform',
};
const CAPABILITY_WORK = {
  native: 'None — supported by the platform', custom: 'Not supported natively: needs an app, a plugin or a custom integration', unknown: 'Confirm with the target platform',
};

/** One row per required event, capability and manual task, with the workflows that need it. */
export function requirementRows(ctx) {
  const needs = new Map();
  const need = (kind, name, wfId) => {
    const key = `${kind}:${name}`;
    if (!needs.has(key)) needs.set(key, { kind, name, workflows: new Set() });
    if (wfId) needs.get(key).workflows.add(wfId);
  };
  for (const wfId of ctx.ent.workflows) {
    const wf = ctx.workflows[wfId];
    if (!wf) continue;
    for (const e of [wf.trigger?.event, ...(wf.integration?.required_events ?? []), ...(wf.integration?.custom_events ?? [])]) if (e) need('event', e, wfId);
    for (const c of wf.integration?.required_capabilities ?? []) need('capability', c, wfId);
    if (wf.integration?.notes) need('task', wf.integration.notes, wfId);
  }
  for (const e of Array.isArray(ctx.plan.operator_supplies) ? ctx.plan.operator_supplies : []) {
    const text = taskText(e);
    need('task', text, null);
    for (const wfId of [e?.workflow_id, ...(Array.isArray(e?.workflow_ids) ? e.workflow_ids : [])]) if (wfId) need('task', text, wfId);
  }
  const rows = [...needs.values()].map(({ kind, name, workflows }) => {
    const base = { needed_by: [...workflows].sort(cmp).join(', '), owner: OWNERS[0], status: INTEGRATION_STATUS[0] };
    if (kind === 'event') {
      const s = eventSupport(ctx, name);
      return { requirement: `Event: ${name} — ${eventLabel(ctx.events, name)}`, ...base, availability: s.availability, platform_source: s.source,
        work_required: (EVENT_WORK[s.availability] ?? EVENT_WORK.unknown)(s.derived, ctx.events) };
    }
    if (kind === 'capability') {
      const value = ctx.capabilities[ctx.platform]?.[name];
      const availability = typeof value !== 'string' ? 'unknown' : /^yes\b/i.test(value) ? 'native' : /^no\b/i.test(value) ? 'custom' : 'unknown';
      return { requirement: `Capability: ${name}`, ...base, availability, platform_source: typeof value === 'string' ? value : '', work_required: CAPABILITY_WORK[availability] };
    }
    return { requirement: `Manual task: ${name}`, ...base, availability: '', platform_source: '', work_required: 'To be done by the owner before launch' };
  });
  const order = ['requirement', 'needed_by', 'availability', 'platform_source', 'work_required', 'owner', 'status'];
  return rows.sort((a, b) => cmp(a.requirement, b.requirement)).map((r) => Object.fromEntries(order.map((k) => [k, r[k]])));
}

// ---- Validation Results ------------------------------------------------------------------------------------------------

/** One row per finding of the validation report, sorted by finding ID. */
export function findingRows(ctx) {
  return [...ctx.findings].sort((a, b) => cmp(String(a.id), String(b.id))).map((f) => ({
    finding_id: f.id ?? '',
    check_id: f.check ?? '',
    severity: f.severity ?? '',
    area: f.area ?? '',
    artifact: f.artifact ? fileLink(ctx, f.artifact, f.artifact) || f.artifact : '',
    what: `${f.message ?? ''}${f.location ? ` (at ${f.location})` : ''}`,
    fix: f.recommended_fix ?? '',
    blocks_deployment: f.blocks_deployment === true ? 'Yes' : 'No',
    resolution_status: RESOLUTION[0],
  }));
}

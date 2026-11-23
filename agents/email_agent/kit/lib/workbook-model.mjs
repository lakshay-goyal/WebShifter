// Review workbook model (PRD §19): canonical JSON → reports/workbook-model.json, flat rows per sheet.
// Deterministic: no clock, no model calls, rows sorted by ID (timeline in path order). Every content decision is made
// here; kit/workbook/build_workbook.py only lays the model out. A cell value is a string, a number, or a link:
// { text, sheet, cell } (inside the workbook) or { text, path } (a file, relative to the reports/ directory).
import fs from 'node:fs';
import path from 'node:path';
import { KIT_DIR, storeDir, readJson } from './paths.mjs';
import { loadEntities, tally, REPORT_JSON } from './audit.mjs';
import {
  waitAmount, addAmount, amountWeight, humanAmount, humanDuration, humanise, sentence, eventLabel, renderCondition,
  conditionEvents, timingBasis, consentByMarket, audienceSummary, triggerRule, reentryRule, suppressionRule, frequencyRule,
  sendWindowRule,
} from './workbook-text.mjs';
import {
  emailInventory, variableRows, tokenRows, requirementRows, findingRows, tokenLeaves, requirementKeys, eventSupport, legalClass,
  REVIEW_STATUS, RESOLUTION, INTEGRATION_STATUS, OWNERS,
} from './workbook-sheets.mjs';

export const MODEL_REL = 'reports/workbook-model.json';
export const xlsxRel = (storeId) => `reports/${storeId}-email-automation.xlsx`;
export const MODEL_SCHEMA_VERSION = '1-0-0';
export const SPEC_VERSION = 'PRD §19 (workbook model 1-0-0)';
export const VISIBLE_SHEETS = ['Cover', 'Automation Overview', 'Sequence Timeline', 'Email Inventory', 'Triggers and Conditions',
  'Personalization Variables', 'Brand Design Tokens', 'Integration Requirements', 'Validation Results'];
export const META_SHEET = '_meta';

export { REVIEW_STATUS, RESOLUTION, INTEGRATION_STATUS, OWNERS };

/** Status colours (PRD §19.3). The script turns each entry into a conditional format; the cover legend lists them. */
const STATUS_STYLES = [
  ['Readiness', 'Ready', 'equals', 'green'], ['Readiness', 'Ready with warnings', 'equals', 'amber'], ['Readiness', 'Blocked', 'equals', 'red'],
  ['Validation', 'Pass', 'equals', 'green'], ['Validation', 'Warnings', 'begins_with', 'amber'], ['Validation', 'Critical', 'begins_with', 'red'],
  ['Review status', 'Approved', 'equals', 'green'], ['Review status', 'Changes requested', 'equals', 'amber'], ['Review status', 'Rejected', 'equals', 'red'],
  ['Token status', 'OK', 'equals', 'green'], ['Token status', 'Needs confirmation', 'equals', 'amber'],
  ['Finding severity', 'warning', 'equals', 'amber'], ['Finding severity', 'critical', 'equals', 'red'],
  ['Finding resolution', 'Fixed', 'equals', 'green'], ['Finding resolution', 'Accepted risk', 'equals', 'amber'],
  ['Integration status', 'Done', 'equals', 'green'], ['Integration status', 'In progress', 'equals', 'amber'],
  ['Legal class', 'Commercial', 'equals', 'blue'],
].map(([field, value, match, tone]) => ({ field, value, match, tone }));
const TONE = { green: 'Green', amber: 'Amber', red: 'Red', blue: 'Blue tint' };

const READINESS = { ready: 'Ready', ready_with_warnings: 'Ready with warnings', blocked: 'Blocked' };
const tryJson = (file) => { try { return readJson(file); } catch { return null; } };
const col = (key, header, width, kind = 'text', extra = {}) => ({ key, header, width, kind, editable: false, ...extra });
const review = (key, header, width, validation) => ({ key, header, width, kind: 'review', editable: true, ...(validation ? { validation } : {}) });
const sheet = (name, table, columns, rows, extra = {}) => ({ name, table, hidden: false, freeze_first_column: false, ...extra, columns, rows });
const cellRef = (index, column = 'A') => `${column}${index + 2}`;

/** Everything the sheets read, loaded once. */
export function loadContext(store) {
  const root = storeDir(store);
  const ent = loadEntities(root);
  const profile = tryJson(path.join(root, 'business-profile.json'));
  const report = tryJson(path.join(root, REPORT_JSON)) ?? {};
  const workflows = Object.fromEntries(ent.workflows.map((id) => [id, tryJson(path.join(root, `workflows/${id}.workflow.json`))]));
  const emailLangs = (id) => (ent.langs[id]?.length ? ent.langs[id] : ent.plan?.languages ?? ['en']);
  return {
    store, root, ent, profile, report, workflows, emailLangs,
    plan: ent.plan ?? {},
    manifest: tryJson(path.join(root, 'manifest.json')) ?? {},
    emailTokens: tryJson(path.join(root, 'design/email.tokens.json')),
    brandTokens: tryJson(path.join(root, 'design/brand.tokens.json')),
    events: tryJson(path.join(KIT_DIR, 'catalogue', 'events.json'))?.events ?? {},
    capabilities: tryJson(path.join(KIT_DIR, 'catalogue', 'capabilities.json'))?.targets ?? {},
    platform: profile?.platform?.commerce?.value ?? ent.plan?.platform?.commerce ?? null,
    findings: Array.isArray(report.findings) ? report.findings : [],
    content: (id, lang) => tryJson(path.join(root, `content/${id}.${lang}.content.json`)),
    exists: (rel) => fs.existsSync(path.join(root, rel)),
  };
}

// ---- Sequence Timeline: steps in path order, branch alternatives as 3a, 3b -------------------------------------------

const nextsOf = (s) => (s.type === 'branch' ? [...(s.cases ?? []).map((c) => c.next), s.default] : s.next ? [s.next] : []);

/** Steps of a workflow in path order with their order label, time from trigger and (for a branch alternative) its condition. */
export function orderSteps(wf, events = {}) {
  const steps = Array.isArray(wf?.steps) ? wf.steps.filter((s) => s?.id) : [];
  const byId = new Map(steps.map((s) => [s.id, s]));
  const seen = new Set();
  const out = [];
  const reach = (id, acc = new Set()) => {
    if (!byId.has(id) || acc.has(id)) return acc;
    acc.add(id);
    for (const n of nextsOf(byId.get(id))) reach(n, acc);
    return acc;
  };
  const walk = (start, startPos, suffix, startElapsed, startCond, stop) => {
    let [id, pos, elapsed, cond, maxPos] = [start, startPos, startElapsed, startCond, startPos - 1];
    while (id && byId.has(id) && !seen.has(id) && !stop.has(id)) {
      const s = byId.get(id);
      seen.add(id);
      if (s.type === 'wait') elapsed = addAmount(elapsed, waitAmount(s.duration, s.calendar));
      const row = { step: s, order: `${pos}${suffix}`, elapsed, condition: cond };
      out.push(row);
      cond = '';
      maxPos = Math.max(maxPos, pos);
      if (s.type !== 'branch') { id = s.next; pos += 1; continue; }
      const alts = [...(s.cases ?? []).map((c) => ({ next: c.next, cond: `If ${renderCondition(c.when, events)}` })), { next: s.default, cond: 'Otherwise' }];
      row.condition = [row.condition, alts.map((a) => `${a.cond} → ${a.next}`).join('; ')].filter(Boolean).join(' — ');
      const reaches = alts.map((a) => reach(a.next));
      const common = new Set([...byId.keys()].filter((k) => reaches.filter((r) => r.has(k)).length > 1));
      let longest = elapsed;
      alts.forEach((a, i) => {
        const done = walk(a.next, pos + 1, `${suffix}${String.fromCharCode(97 + (i % 26))}`, elapsed, a.cond, new Set([...stop, ...common]));
        maxPos = Math.max(maxPos, done.maxPos);
        if (amountWeight(done.elapsed) > amountWeight(longest)) longest = done.elapsed;
      });
      // The alternatives meet again at the first step more than one of them reaches; the path continues from there.
      id = reaches.flatMap((r) => [...r]).find((k) => common.has(k)) ?? null;
      pos = maxPos + 1;
      elapsed = longest;
    }
    return { maxPos, elapsed };
  };
  walk(wf?.start_at ?? steps[0]?.id, 1, '', { sec: 0, bdays: 0 }, '', new Set());
  for (const s of steps) if (!seen.has(s.id)) out.push({ step: s, order: '–', elapsed: null, condition: 'Not reachable from the first step' });
  return out;
}

/** Waiting time along the longest path from the first step. */
export function longestPath(wf) {
  const byId = new Map((Array.isArray(wf?.steps) ? wf.steps : []).filter((s) => s?.id).map((s) => [s.id, s]));
  const zero = { sec: 0, bdays: 0 };
  const visit = (id, onPath) => {
    const s = byId.get(id);
    if (!s || onPath.has(id)) return zero;
    const here = s.type === 'wait' ? waitAmount(s.duration, s.calendar) : zero;
    const inner = new Set(onPath).add(id);
    let best = zero;
    for (const n of nextsOf(s)) { const d = visit(n, inner); if (amountWeight(d) > amountWeight(best)) best = d; }
    return addAmount(here, best);
  };
  return visit(wf?.start_at ?? [...byId.keys()][0], new Set());
}

const STEP_TYPE = { send_email: 'send' };

function timelineRows(ctx, inventoryIndex) {
  const rows = [];
  const firstRow = {};
  for (const id of ctx.ent.workflows) {
    const wf = ctx.workflows[id];
    const planned = ctx.plan.workflows?.[id]?.timings ?? [];
    for (const { step, order, elapsed, condition } of orderSteps(wf, ctx.events)) {
      firstRow[id] ??= rows.length;
      const emailId = step.type === 'send_email' ? step.email_id ?? '' : '';
      const lang = emailId ? ctx.emailLangs(emailId)[0] : null;
      const plannedTiming = planned.find((t) => t.id === step.id);
      const basis = step.type !== 'wait' ? '' : timingBasis(step.timing_source ?? (plannedTiming ? { kind: plannedTiming.basis, evidence: plannedTiming.evidence, confirmed: plannedTiming.confirmed } : null));
      rows.push({
        workflow_id: id, order, step_id: step.id, step_type: STEP_TYPE[step.type] ?? step.type ?? '',
        delay_before: step.type === 'wait' ? humanDuration(step.duration, step.calendar) : '',
        cumulative: elapsed ? humanAmount(elapsed) : '',
        condition: condition || (step.type === 'exit' ? `Ends the workflow: ${humanise(step.outcome)}` : ''),
        email_id: emailId && inventoryIndex[emailId] !== undefined ? { text: emailId, sheet: 'Email Inventory', cell: cellRef(inventoryIndex[emailId]) } : emailId,
        subject: emailId ? ctx.content(emailId, lang)?.subject ?? '' : '',
        timing_basis: basis,
      });
    }
  }
  return { rows, firstRow };
}

function overviewRows(ctx, timelineFirstRow) {
  return ctx.ent.workflows.map((id) => {
    const wf = ctx.workflows[id];
    const planned = ctx.plan.workflows?.[id] ?? {};
    const event = wf?.trigger?.event ?? planned.trigger_event ?? '';
    const steps = Array.isArray(wf?.steps) ? wf.steps : [];
    return {
      workflow_id: timelineFirstRow[id] !== undefined ? { text: id, sheet: 'Sequence Timeline', cell: cellRef(timelineFirstRow[id]) } : id,
      name: wf?.name ?? planned.name ?? '',
      purpose: wf?.objective ?? '',
      audience: audienceSummary(wf?.audience, ctx.events),
      legal_class: legalClass(wf?.legal_class ?? planned.legal_class),
      trigger: event ? eventLabel(ctx.events, event) : '',
      emails: wf ? steps.filter((s) => s?.type === 'send_email').length : (planned.email_ids ?? []).length,
      total_duration: wf ? humanAmount(longestPath(wf), 'Immediate (no waiting steps)') : '',
      stops_when: (wf?.exit_conditions ?? []).map((x) => x.description).filter(Boolean).join('; '),
      consent_basis: consentByMarket(wf?.consent?.by_market ?? planned.consent_by_market),
      platform_support: event ? eventSupport(ctx, event).availability : '',
      readiness: READINESS[ctx.report.readiness?.workflows?.[id]] ?? '',
      review_status: REVIEW_STATUS[0],
      reviewer_notes: '',
    };
  });
}

function ruleRows(ctx) {
  const rows = [];
  for (const id of ctx.ent.workflows) {
    const wf = ctx.workflows[id];
    if (!wf) continue;
    const add = (rule_type, rule_plain, canonical, events, evaluated) => rows.push({
      workflow_id: id, rule_type, rule_plain, rule_canonical: canonical === undefined ? '' : JSON.stringify(canonical), events_involved: events.join(', '), evaluated,
    });
    const t = wf.trigger;
    if (t) add('Trigger', triggerRule(t, ctx.events), t, [...new Set([t.event, t.derivation?.from, t.derivation?.absent].filter(Boolean))], 'Once at entry');
    if (wf.entry?.filter) add('Entry filter', sentence(renderCondition(wf.entry.filter, ctx.events)), wf.entry.filter, conditionEvents(wf.entry.filter), 'Once at entry');
    if (wf.guard) add('Guard', sentence(renderCondition(wf.guard, ctx.events)), wf.guard, conditionEvents(wf.guard), 'Before every send');
    for (const x of wf.exit_conditions ?? []) {
      const rendered = sentence(renderCondition(x.when, ctx.events));
      add('Exit', `${x.description ?? ''}${rendered ? ` — ${rendered}` : ''}${x.outcome ? ` (outcome: ${humanise(x.outcome)})` : ''}`.trim(), x, conditionEvents(x.when), 'Before every step');
    }
    if (wf.suppression) add('Suppression', suppressionRule(wf.suppression), wf.suppression, [], 'Before every send');
    if (wf.entry?.reentry) add('Re-entry', reentryRule(wf.entry, t?.subject), { dedupe_key: wf.entry.dedupe_key, reentry: wf.entry.reentry }, [], 'Once at entry');
    if (wf.frequency) add('Frequency', frequencyRule(wf.frequency), wf.frequency, [], 'Before every send');
    if (wf.send_window) add('Send window', sendWindowRule(wf.send_window), wf.send_window, [], 'Before every send');
  }
  return rows;
}

function coverRows(ctx, meta) {
  const c = meta.counts;
  const rows = [
    ['Package', 'Store', meta.store_name], ['Package', 'Store ID', meta.store_id], ['Package', 'Generated', meta.generated_date],
    ['Package', 'Package revision', meta.package_revision], ['Package', 'Commerce platform', ctx.platform ?? ''],
    ['Package', 'Email platform', ctx.profile?.platform?.email?.value ?? ctx.plan.platform?.email ?? ''],
    ['Counts', 'Workflows', c.workflows], ['Counts', 'Emails', c.emails], ['Counts', 'Email versions (emails × languages)', c.email_versions],
    ['Counts', 'Findings — critical', c.critical], ['Counts', 'Findings — warning', c.warning], ['Counts', 'Findings — info', c.info],
    ['Counts', 'Deployment ready', ctx.report.summary?.deployment_ready === true ? 'Yes' : ctx.report.summary ? 'No' : ''],
    ...STATUS_STYLES.map((s) => ['Legend', `${s.field} — ${TONE[s.tone]}`, s.match === 'begins_with' ? `${s.value} (n)` : s.value]),
    ['Legend', 'Legal class — neutral', 'Transactional'],
    ['How to review', 'Step 1', 'Start with Automation Overview, then Sequence Timeline and Email Inventory. Open the linked template files and previews.'],
    ['How to review', 'Step 2', 'Set "Review status" for every workflow and every email, and write requested changes in "Reviewer notes".'],
    ['How to review', 'Step 3', 'On Validation Results set "Resolution status". "Accepted risk" is for warnings only: a critical finding must be fixed.'],
    ['How to review', 'Step 4', 'Only review, owner and status columns can be edited. All other cells are derived from the package and are locked.'],
    ['How to review', 'Step 5', 'Save the file and return it. Review values are imported as data; nobody edits the package from this workbook.'],
    ['Disclaimer', 'Compliance', 'Consent, legal classification and footer requirements in this workbook are drafts for human review, not legal advice. Compliance items require review by a qualified person before anything is sent.'],
  ];
  return rows.map(([section, item, value]) => ({ section, item, value }));
}

/** Entity counts read straight from the canonical files, independently of the row builders (the consistency check). */
export function entityCounts(ctx) {
  const wfs = Object.values(ctx.workflows).filter(Boolean);
  return {
    workflows: ctx.ent.workflows.length,
    steps: wfs.reduce((n, wf) => n + (Array.isArray(wf.steps) ? wf.steps.filter((s) => s?.id).length : 0), 0),
    emails: ctx.ent.emails.length,
    email_versions: ctx.ent.emails.reduce((n, id) => n + ctx.emailLangs(id).length, 0),
    variables: wfs.reduce((n, wf) => n + (Array.isArray(wf.variables) ? wf.variables.length : 0), 0),
    tokens: tokenLeaves(ctx.emailTokens).length,
    requirements: requirementKeys(ctx).size,
    findings: ctx.findings.length,
  };
}

/** Sheet → entity whose count its row count must equal. */
export const COUNTED = {
  'Automation Overview': 'workflows', 'Sequence Timeline': 'steps', 'Email Inventory': 'email_versions', 'Personalization Variables': 'variables',
  'Brand Design Tokens': 'tokens', 'Integration Requirements': 'requirements', 'Validation Results': 'findings',
};

/** Row counts against entity counts. @returns {{ok:boolean, checks:{sheet:string, entity:string, rows:number|null, expected:number}[]}} */
export function consistency(model, counts) {
  const checks = Object.entries(COUNTED).map(([name, entity]) => {
    const s = (model?.sheets ?? []).find((x) => x.name === name);
    return { sheet: name, entity, rows: Array.isArray(s?.rows) ? s.rows.length : null, expected: counts[entity] };
  });
  return { ok: checks.every((c) => c.rows === c.expected), checks };
}

/** Build the workbook model for a store from its canonical files. */
export function buildModel(store) {
  const ctx = loadContext(store);
  const sev = (s) => ctx.findings.filter((f) => f.severity === s).length;
  const recorded = ctx.manifest.stages?.audit?.recorded_at;
  const inventory = emailInventory(ctx, tally(ctx.findings, ctx.ent));
  const timeline = timelineRows(ctx, inventory.firstRow);
  const meta = {
    store_id: ctx.store,
    store_name: ctx.profile?.identity?.business_name?.value ?? ctx.store,
    package_revision: ctx.manifest.package_revision ?? ctx.report.package_revision ?? 0,
    generated_date: /^\d{4}-\d{2}-\d{2}/.test(recorded ?? '') ? recorded.slice(0, 10) : 'not recorded',
    spec_version: SPEC_VERSION,
    counts: { ...entityCounts(ctx), critical: sev('critical'), warning: sev('warning'), info: sev('info') },
  };
  const reviewCols = [review('review_status', 'Review status', 18, REVIEW_STATUS), review('reviewer_notes', 'Reviewer notes', 40)];
  const sheets = [
    sheet('Cover', 'Cover', [col('section', 'Section', 16), col('item', 'Item', 36), col('value', 'Value', 90, 'status')], coverRows(ctx, meta)),
    sheet('Automation Overview', 'AutomationOverview', [
      col('workflow_id', 'Workflow ID', 28, 'link'), col('name', 'Name', 28), col('purpose', 'Purpose', 44), col('audience', 'Audience', 34),
      col('legal_class', 'Legal class', 14, 'status'), col('trigger', 'Trigger (plain language)', 30), col('emails', 'Emails', 8, 'number'),
      col('total_duration', 'Total duration', 18), col('stops_when', 'Stops when', 40), col('consent_basis', 'Consent basis by market', 34),
      col('platform_support', 'Platform support', 16), col('readiness', 'Readiness', 20, 'status'), ...reviewCols,
    ], overviewRows(ctx, timeline.firstRow), { freeze_first_column: true }),
    sheet('Sequence Timeline', 'SequenceTimeline', [
      col('workflow_id', 'Workflow ID', 28), col('order', 'Order', 8), col('step_id', 'Step ID', 14), col('step_type', 'Step type', 10),
      col('delay_before', 'Delay before this step', 20), col('cumulative', 'Cumulative time from trigger', 24), col('condition', 'Condition (plain language)', 44),
      col('email_id', 'Email ID', 30, 'link'), col('subject', 'Subject line', 40), col('timing_basis', 'Timing basis', 30),
    ], timeline.rows, { freeze_first_column: true }),
    sheet('Email Inventory', 'EmailInventory', [
      col('email_id', 'Email ID', 30), col('workflow', 'Workflow', 28), col('purpose', 'Purpose', 40), col('legal_class', 'Legal class', 14, 'status'),
      col('presentation_tier', 'Presentation tier', 12), col('tier_rule_applied', 'Tier rule applied', 12), col('language', 'Language', 10),
      col('subject', 'Subject', 40), col('preview_text', 'Preview text', 44), col('primary_cta', 'Primary call to action', 24),
      col('html_file', 'Template: HTML', 14, 'link'), col('text_file', 'Template: plain text', 14, 'link'), col('preview_image', 'Template: preview image', 16, 'link'),
      col('html_size_kb', 'HTML size (KB)', 10, 'number'), col('facts_cited', 'Facts cited', 28), col('validation', 'Validation', 16, 'status'), ...reviewCols,
    ], inventory.rows, { freeze_first_column: true }),
    sheet('Triggers and Conditions', 'TriggersAndConditions', [
      col('workflow_id', 'Workflow ID', 28), col('rule_type', 'Rule type', 14), col('rule_plain', 'Rule (plain language)', 60),
      col('rule_canonical', 'Rule (canonical)', 60), col('events_involved', 'Events involved', 30), col('evaluated', 'Evaluated', 18),
    ], ruleRows(ctx), { freeze_first_column: true }),
    sheet('Personalization Variables', 'PersonalizationVariables', [
      col('workflow_id', 'Workflow ID', 28), col('variable', 'Variable', 30), col('type', 'Type', 10), col('required', 'Required', 10), col('fallback', 'Fallback', 16),
      col('data_source', 'Data source', 18), col('personal_data', 'Personal data', 14), col('used_in', 'Used in (email IDs)', 34),
      col('target_platform_name', 'Target platform name', 30), col('example', 'Example value', 40),
    ], variableRows(ctx), { freeze_first_column: true }),
    sheet('Brand Design Tokens', 'BrandDesignTokens', [
      col('token', 'Token', 30), col('group', 'Group', 12), col('email_value', 'Email value', 34), col('swatch', 'Swatch', 10, 'swatch'),
      col('website_value', 'Website value', 40), col('transformation', 'Transformation', 44), col('contrast_ratio', 'Contrast ratio', 36),
      col('confidence', 'Confidence', 12), col('status', 'Status', 20, 'status'),
    ], tokenRows(ctx), { freeze_first_column: true }),
    sheet('Integration Requirements', 'IntegrationRequirements', [
      col('requirement', 'Requirement', 50), col('needed_by', 'Needed by (workflows)', 34), col('availability', 'Availability on target', 18),
      col('platform_source', 'Platform source', 44), col('work_required', 'Work required', 50),
      review('owner', 'Owner', 24, OWNERS), review('status', 'Status', 16, INTEGRATION_STATUS),
    ], requirementRows(ctx), { freeze_first_column: true }),
    sheet('Validation Results', 'ValidationResults', [
      col('finding_id', 'Finding ID', 34), col('check_id', 'Check ID', 12), col('severity', 'Severity', 12, 'status'), col('area', 'Area', 14),
      col('artifact', 'Artifact', 44, 'link'), col('what', 'What was found', 60), col('fix', 'Recommended fix', 60), col('blocks_deployment', 'Blocks deployment', 12),
      { ...review('resolution_status', 'Resolution status', 18, RESOLUTION), validation_by: { key: 'severity', values: { critical: RESOLUTION.filter((v) => v !== 'Accepted risk') } } },
    ], findingRows(ctx), { freeze_first_column: true }),
    sheet(META_SHEET, 'PackageMeta', [col('key', 'Key', 24), col('value', 'Value', 70)], [
      { key: 'store_id', value: meta.store_id }, { key: 'package_revision', value: meta.package_revision },
      { key: 'model_schema', value: `urn:emailkit:workbook-model@${MODEL_SCHEMA_VERSION}` }, { key: 'generated_date', value: meta.generated_date },
      { key: 'model_sha256', value: '' }, // filled by build_workbook.py with the SHA-256 of this file's bytes
    ], { hidden: true }),
  ];
  return { schema: 'urn:emailkit:workbook-model', schema_version: MODEL_SCHEMA_VERSION, meta, status_styles: STATUS_STYLES, sheets };
}

/** Rows per sheet, for summaries. */
export const sheetCounts = (model) => (model?.sheets ?? []).map((s) => ({ name: s.name, rows: s.rows.length, hidden: s.hidden === true }));

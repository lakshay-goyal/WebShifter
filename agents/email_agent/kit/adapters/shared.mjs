// Helpers shared by every platform adapter (PRD §18.10). An adapter is a deterministic module: it reads canonical
// workflow and template data that the caller hands it and returns data and file contents. Nothing in kit/adapters
// reads the network, calls a model or writes a file; kit/lib/handoff.mjs does the writing.
//
// makeAdapter(spec) builds the five contract functions from a declarative spec, so that an adapter states only what
// the PRD records for its target. A value the PRD does not record is `null` or 'unknown', never a guess.
import path from 'node:path';
import { KIT_DIR, readJson } from '../lib/paths.mjs';
import { parseDuration } from '../lib/workflow-graph.mjs';
import { transpileEmail, TEMPLATE_EXTENSION, TARGET_NAME_RE } from '../lib/transpile.mjs';

export const UNMAPPED = 'unmapped — integrator to supply';
export const VERIFIED_ON = '2026-11-11';
/** SchemaVer MODEL numbers of the workflow schema that the adapters read. */
export const SCHEMA_MODELS = [1];
export const GAP_AVAILABILITY = ['custom', 'unknown', 'derivable'];

let catalogue;
/** kit/catalogue/events.json (cached). */
export function eventCatalogue() { return (catalogue ??= readJson(path.join(KIT_DIR, 'catalogue', 'events.json'))); }

/** Availability and recorded source of a canonical event on one catalogue platform column (null = no column). */
export function eventOn(event, platform) {
  const e = eventCatalogue().events[event];
  if (!e) return { known: false, label: null, availability: 'unknown', source: null, evidence: null };
  const p = platform ? e.platforms?.[platform] : null;
  return { known: true, label: e.label ?? null, availability: p?.availability ?? e.default_availability ?? 'unknown', source: p?.source ?? null, evidence: p?.evidence ?? null };
}

/** Every `event` named inside a condition tree. */
export function conditionEvents(node, acc = []) {
  if (Array.isArray(node)) node.forEach((n) => conditionEvents(n, acc));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'event' && typeof v === 'string') acc.push(v);
      else conditionEvents(v, acc);
    }
  }
  return acc;
}

/** Events a workflow depends on, with the roles each one plays. Sorted by name. */
export function workflowEvents(workflow) {
  const roles = new Map();
  const add = (event, role) => { if (event) roles.set(event, [...new Set([...(roles.get(event) ?? []), role])]); };
  add(workflow.trigger?.event, 'trigger');
  add(workflow.trigger?.derivation?.from, 'derivation_from');
  add(workflow.trigger?.derivation?.absent, 'derivation_absent');
  for (const x of workflow.exit_conditions ?? []) for (const e of conditionEvents(x.when)) add(e, `exit:${x.id}`);
  for (const e of workflow.integration?.required_events ?? []) add(e, 'required');
  return [...roles.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([event, r]) => ({ event, roles: r }));
}

/**
 * Variable mappings of one workflow for one target. Order of authority: `variables[].platform_map[target]`, then a name
 * the PRD records for the target (spec.prd_names), otherwise the canonical path is kept and marked UNMAPPED.
 * Array item fields are listed as `<array>[].<field>`; their target name is relative to the loop item.
 */
export function variableMappings(workflow, target, prdNames = {}) {
  const out = [];
  const one = (v, canonical, fallbackName) => {
    const own = v.platform_map?.[target];
    const prd = prdNames[canonical];
    const base = { canonical, type: v.type, ...(v.source ? { source: v.source } : {}), ...(v.required !== undefined ? { required: v.required } : {}) };
    if (typeof own === 'string' && own) out.push({ ...base, target_name: own, status: 'platform_map' });
    else if (prd) out.push({ ...base, target_name: prd.name, status: `PRD ${prd.evidence}` });
    else out.push({ ...base, target_name: fallbackName, status: UNMAPPED });
  };
  for (const v of workflow.variables ?? []) {
    one(v, v.path, v.path);
    for (const item of v.items ?? []) one(item, `${v.path}[].${item.path}`, item.path);
  }
  return out;
}

/** registry path → target name for the transpiler: mapped variables only. */
export function targetNames(mappings) {
  const names = {};
  for (const m of mappings) if (m.status !== UNMAPPED && TARGET_NAME_RE.test(m.target_name)) names[m.canonical] = m.target_name;
  return names;
}

const model = (schemaVersion) => Number(String(schemaVersion ?? '').split('-')[0]);

/**
 * @param {object} spec
 *   name, label, fallback?            identity; fallback marks the generic adapter used for an unknown target
 *   syntax                            template syntax id of kit/lib/transpile.mjs
 *   events_platform                   column of kit/catalogue/events.json, or null when the catalogue has none
 *   event_source                      'commerce_platform': the target receives the store's events from its commerce platform
 *                                     (ctx.commerce), so availability and source are read from that catalogue column; the
 *                                     name on the target itself stays UNMAPPED. Applies only to the platforms listed in
 *   event_source_platforms            whose integration the PRD records; event_source_evidence is the PRD source tag
 *   step_types                        { wait, send_email, branch, exit } → 'yes' | 'no' | 'unknown'
 *   max_delay, max_delay_evidence     ISO 8601 duration or null (not recorded)
 *   workflow_api                      null, or { flows: {method,path,evidence,note}, templates: {…} }
 *   escapes_by_default, escaping_note true | false | 'unknown'
 *   prd_names                         { '<canonical path>': { name, evidence } } — only names the PRD itself records
 *   sources                           PRD source IDs behind the values above
 *   workarounds                       { wait_cap, business_days, branch, trigger, exit_condition, template_construct } → text | null
 *   emit(workflow, ctx, adapter)      → { files: [{ path, content }], build_notes: string[] }
 */
export function makeAdapter(spec) {
  const target = (ctx) => ctx?.target ?? spec.name;
  const viaCommerce = spec.event_source === 'commerce_platform';
  /** Catalogue column that says whether the target receives an event (null: none). */
  const column = (ctx) => (viaCommerce ? ((spec.event_source_platforms ?? []).includes(ctx?.commerce) ? ctx.commerce : null) : spec.events_platform ?? null);
  const adapter = {
    name: spec.name,
    fallback: spec.fallback === true,

    capabilities() {
      return {
        adapter: spec.name, label: spec.label, fallback: spec.fallback === true,
        step_types: { ...spec.step_types },
        max_delay: spec.max_delay ?? null,
        max_delay_evidence: spec.max_delay ? spec.max_delay_evidence ?? null : 'not recorded in the PRD [U]',
        events_catalogue_column: spec.events_platform ?? null,
        template_syntax: spec.syntax, template_extension: TEMPLATE_EXTENSION[spec.syntax],
        workflow_api: spec.workflow_api ?? null,
        escapes_by_default: spec.escapes_by_default, escaping_note: spec.escaping_note ?? null,
        schema_models: [...SCHEMA_MODELS], verified_on: VERIFIED_ON, sources: [...(spec.sources ?? [])],
      };
    },

    /**
     * Canonical features of this workflow that the target cannot be shown to express.
     * @param {object} workflow
     * @param {{target?:string, emails?:{email_id:string, lang:string, result:{errors:object[]}}[]}} [ctx]
     * @returns {{feature:string, detail:string, workaround:string|null}[]}
     */
    check(workflow, ctx = {}) {
      const gaps = [];
      const w = spec.workarounds ?? {};
      const gap = (feature, detail, workaround) => gaps.push({ feature, detail, workaround: workaround ?? null });
      if (!SCHEMA_MODELS.includes(model(workflow.schema_version))) gap('schema_model', `Workflow schema version ${workflow.schema_version} is outside the MODEL versions this adapter reads (${SCHEMA_MODELS.join(', ')}).`, 'Migrate the workflow with `migrate` before building the handoff.');
      const col = column(ctx);
      const avail = eventOn(workflow.trigger.event, col);
      if (GAP_AVAILABILITY.includes(avail.availability)) {
        const why = col ? `the event catalogue records it as ${avail.availability} on ${col}${viaCommerce ? `, the store's commerce platform, whose integration supplies ${target(ctx)} with events ${spec.event_source_evidence ?? ''}`.trimEnd() : ''}` : `the event catalogue has no column for ${target(ctx)}, so its availability there is ${avail.availability} (catalogue default)`;
        gap('trigger_availability', `Trigger event ${workflow.trigger.event}: ${why}. The workflow declares it ${workflow.trigger.availability} on the store's own platform.`, w.trigger);
      }
      const cap = spec.max_delay ? parseDuration(spec.max_delay) : null;
      for (const step of workflow.steps ?? []) {
        if (step.type === 'wait') {
          const d = parseDuration(step.duration);
          if (cap?.ok && d.ok && d.seconds > cap.seconds) gap('wait_exceeds_max_delay', `Step ${step.id} waits ${step.duration}; the target's maximum delay is ${spec.max_delay}${spec.max_delay_evidence ? ` ${spec.max_delay_evidence}` : ''}.`, w.wait_cap);
          if (step.calendar === 'business_days') gap('business_day_wait', `Step ${step.id} waits ${step.duration} counted in business days; no business-day delay is recorded for the target.`, w.business_days);
        } else if (step.type === 'branch' && spec.step_types.branch !== 'yes') {
          gap('branch_step', `Step ${step.id} is a branch with ${step.cases.length} case(s); branch support on the target is ${spec.step_types.branch === 'no' ? 'absent' : 'not recorded'}.`, w.branch);
        }
      }
      for (const x of workflow.exit_conditions ?? []) gap('exit_condition', `Exit condition ${x.id} (${JSON.stringify(x.when)} → ${x.outcome}) must be expressed on the target; the adapter does not configure it.`, w.exit_condition);
      for (const e of ctx.emails ?? []) {
        for (const err of e.result?.errors ?? []) gap('template_construct', `${e.email_id}/${e.lang} (${err.part}, ${err.construct}): ${err.message}`, w.template_construct);
      }
      return gaps;
    },

    /**
     * Event and variable mappings. Nothing is written into the canonical workflow.
     * @param {object} workflow
     * @param {{target?:string, commerce?:string|null}} [ctx] commerce: the store's commerce platform (a catalogue column), for reference
     */
    mapEvents(workflow, ctx = {}) {
      const events = workflowEvents(workflow).map(({ event, roles }) => {
        const col = column(ctx);
        const on = eventOn(event, col);
        const row = viaCommerce
          ? { canonical: event, label: on.label, roles, availability: on.availability, platform_name: UNMAPPED, evidence: null, origin: col ? `${col} integration` : null, origin_evidence: col ? spec.event_source_evidence ?? null : null }
          : { canonical: event, label: on.label, roles, availability: on.availability, platform_name: on.source ?? UNMAPPED, evidence: on.evidence };
        if (ctx.commerce && ctx.commerce !== spec.events_platform) {
          const c = eventCatalogue().events[event]?.platforms?.[ctx.commerce];
          if (c) row.commerce_source = { platform: ctx.commerce, availability: c.availability, source: c.source, evidence: c.evidence };
        }
        return row;
      });
      const variables = variableMappings(workflow, target(ctx), spec.prd_names);
      return { workflow_id: workflow.workflow_id, trigger: { event: workflow.trigger.event, declared_availability: workflow.trigger.availability, ...(workflow.trigger.derivation ? { derivation: workflow.trigger.derivation } : {}) }, events, variables };
    },

    /**
     * Transpile one email. Fails (ok: false, errors) rather than approximating.
     * @param {{html:string, text:string, subject?:string, preview_text?:string}} template
     * @param {{workflow:object, target?:string}} ctx
     */
    transpile(template, ctx) {
      const names = targetNames(variableMappings(ctx.workflow, target(ctx), spec.prd_names));
      const r = transpileEmail(template, { syntax: spec.syntax, variables: ctx.workflow.variables ?? [], names });
      return { ...r, syntax: spec.syntax, extension: TEMPLATE_EXTENSION[spec.syntax] };
    },

    /**
     * Target-specific files for one workflow, relative to handoff/<target>/, and notes for its build-guide section.
     * @param {object} workflow
     * @param {{target?:string, gaps:object[], mapping:object, emails:{email_id:string, lang:string, result:object}[]}} ctx
     */
    emit(workflow, ctx) {
      const out = spec.emit ? spec.emit(workflow, ctx, adapter) : {};
      return { files: out.files ?? [], build_notes: out.build_notes ?? [] };
    },
  };
  return adapter;
}

/** Stable, readable JSON for emitted files. */
export const jsonFile = (value) => JSON.stringify(value, null, 2) + '\n';

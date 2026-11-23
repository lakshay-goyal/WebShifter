// Semantic rules behind `validate workflows`: WF-01 … WF-14 exactly as in PRD §18.6 (same IDs and severities), plus
// WFX-01 … WFX-11 for requirements the PRD and blueprint state without numbering them. Every ID is documented in
// skills/email-workflow-generator/references/validation-rules.md. Rules are pure: read only, no writes.
import { finding } from '../findings.mjs';
import { BUILTIN_FACTS, FOOTER_VARIABLES } from '../reserved.mjs';
import {
  analyseGraph, conditionDepth, conditionLeaves, conjuncts, deriveSequenceSummary, longestWaitSeconds, parseDuration,
  sendsWithoutWait, workflowConditions, MAX_DURATION_SECONDS,
} from '../workflow-graph.mjs';
import { eventAvailability, eventCatalogue, requiredFooter, COMMERCIAL_FOOTER } from '../workflow-compliance.mjs';

const OWNER = 'email-workflow-generator';
const PLAN = 'plan/email-plan.json';

/** Types of the built-in facts (PRD §18.5). */
const BUILTIN_TYPES = { 'run.step_count': 'number', 'run.elapsed': 'duration', 'consent.marketing_email': 'boolean', 'recipient.suppressed': 'boolean' };
/** JavaScript type of the literal each variable type is compared with. */
const LITERAL_TYPE = { string: 'string', url: 'string', date: 'string', duration: 'string', number: 'number', money: 'number', boolean: 'boolean' };
/** Platform and vendor names that may not appear in a workflow file (PRD §18.1). "segment" and "resend" are ordinary words and are not scanned. */
export const PLATFORM_NAMES = ['shopify', 'woocommerce', 'automatewoo', 'klaviyo', 'omnisend', 'brevo', 'mailchimp', 'customer.io', 'activecampaign',
  'sendgrid', 'postmark', 'mailgun', 'amazon ses', 'bigcommerce', 'magento', 'hubspot', 'inngest', 'trigger.dev'];
const PLATFORM_RE = new RegExp(`(^|[^a-z0-9])(${PLATFORM_NAMES.map((n) => n.replace(/[.]/g, '\\.')).join('|')})(?![a-z0-9])`, 'i');
/** Roots a variable sourced from the customer profile may have. */
const PROFILE_ROOTS = ['customer', 'company', 'lead'];
/** Values of trigger.subject in the workflow schema. */
const SUBJECTS = ['customer', 'checkout', 'cart', 'order', 'fulfillment', 'refund', 'payment', 'product', 'company', 'invoice', 'quote', 'inquiry', 'lead', 'subscription'];
const RESERVED_VARIABLES = new Set(Object.values(FOOTER_VARIABLES).flat());

let zoneCache = null;
/** A valid IANA time-zone identifier, checked against the runtime's zone database (PRD §18.4). */
export function isIanaTimeZone(tz) {
  if (typeof tz !== 'string' || !tz) return false;
  zoneCache = zoneCache ?? new Set([...Intl.supportedValuesOf('timeZone'), 'UTC']);
  if (zoneCache.has(tz)) return true;
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+$/.test(tz)) return false; // offsets and abbreviations are not IANA identifiers
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } // link names such as Asia/Calcutta
}

/** Why an operator cannot be applied to a fact of this type with this literal; null when it can. */
export function operatorProblem(type, op, value) {
  const has = value !== undefined;
  if (op === 'exists' || op === 'not_exists') return has ? `"${op}" takes no value` : null;
  if (!has) return `"${op}" needs a value`;
  const lit = Array.isArray(value) ? 'array' : typeof value;
  const scalar = LITERAL_TYPE[type];
  if (['eq', 'neq'].includes(op)) {
    if (!scalar) return `"${op}" cannot be applied to a variable of type ${type}`;
    return lit === scalar ? null : `"${op}" compares a ${type} with a ${lit} literal`;
  }
  if (['gt', 'gte', 'lt', 'lte'].includes(op)) {
    if (!['number', 'money', 'date', 'duration'].includes(type)) return `"${op}" cannot be applied to a variable of type ${type}`;
    if (lit !== scalar) return `"${op}" compares a ${type} with a ${lit} literal`;
    if (type === 'duration' && !parseDuration(value).ok) return `"${op}" on a duration needs an ISO 8601 duration literal`;
    return null;
  }
  if (['in', 'not_in'].includes(op)) {
    if (lit !== 'array') return `"${op}" needs an array literal`;
    if (!scalar) return `"${op}" cannot be applied to a variable of type ${type}`;
    return value.every((v) => typeof v === scalar) ? null : `"${op}" list holds literals that are not ${scalar}s`;
  }
  if (op === 'contains') {
    if (lit === 'array') return '"contains" needs a single literal';
    if (type === 'array') return null;
    if (type === 'string' || type === 'url') return lit === 'string' ? null : `"contains" compares a ${type} with a ${lit} literal`;
    return `"contains" cannot be applied to a variable of type ${type}`;
  }
  return `unknown operator "${op}"`;
}

/** True when two entry filters can be shown not to overlap: both require the same fact to equal different literals, or one requires eq and the other neq of the same literal. */
function provablyDisjoint(a, b) {
  const ca = conjuncts(a);
  const cb = conjuncts(b);
  for (const x of ca) {
    for (const y of cb) {
      if (x.fact !== y.fact) continue;
      if (x.op === 'eq' && y.op === 'eq' && x.value !== y.value) return true;
      if ((x.op === 'eq' && y.op === 'neq' && x.value === y.value) || (x.op === 'neq' && y.op === 'eq' && x.value === y.value)) return true;
    }
  }
  return false;
}

const stringsOf = (node, loc, out = []) => {
  if (typeof node === 'string') out.push({ location: loc, text: node });
  else if (Array.isArray(node)) node.forEach((v, i) => stringsOf(v, `${loc}/${i}`, out));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (k !== 'platform_map') stringsOf(v, `${loc}/${k}`, out);
  return out;
};

export async function check({ files, load, schemaInvalid }) {
  const docs = files.filter((rel) => !schemaInvalid.has(rel)).map((rel) => ({ rel, wf: load(rel) })).filter((d) => d.wf);
  return checkWorkflows({ docs, plan: load(PLAN), profile: load('business-profile.json') });
}

/**
 * @param {{docs:{rel:string, wf:object}[], plan:object|null, profile?:object|null}} o
 * @returns {object[]} findings
 */
export function checkWorkflows({ docs, plan, profile = null }) {
  const out = [];
  const events = eventCatalogue().events;
  const eventObjects = new Set(Object.keys(events).map((e) => e.split('.')[0]));
  const knownRoots = new Set([...SUBJECTS, ...eventObjects]);
  const markets = profile?.markets?.value ?? plan?.markets ?? [];
  const platform = profile?.platform?.commerce?.value ?? plan?.platform?.commerce;
  const planEmails = plan?.emails ?? {};
  const planWorkflows = plan?.workflows ?? {};

  if (!plan && docs.length) {
    out.push(finding({ check: 'WF-03', severity: 'critical', area: 'workflow', artifact: PLAN, message: 'The email plan is missing or unreadable, so workflows cannot be checked against it.',
      recommended_fix: 'Run the plan stage (email-strategy-planner) and have the plan approved first.', owner_skill: 'email-strategy-planner' }));
  }

  // Cross-file indexes.
  const idOwners = new Map(); // workflow_id → files
  const emailRefs = new Map(); // email_id → [{rel, step, index}]
  for (const { rel, wf } of docs) {
    idOwners.set(wf.workflow_id, [...(idOwners.get(wf.workflow_id) ?? []), rel]);
    (wf.steps ?? []).forEach((s, i) => {
      if (s.type === 'send_email') emailRefs.set(s.email_id, [...(emailRefs.get(s.email_id) ?? []), { rel, step: s.id, index: i }]);
    });
  }

  for (const { rel, wf } of docs) {
    const add = (check, severity, location, message, recommended_fix, area = 'workflow') =>
      out.push(finding({ check, severity, area, artifact: rel, location, message, recommended_fix, owner_skill: OWNER }));
    const commercial = wf.legal_class === 'commercial';
    const variables = wf.variables ?? [];
    const varByPath = new Map(variables.map((v) => [v.path, v]));
    const factType = (p) => BUILTIN_TYPES[p] ?? varByPath.get(p)?.type;
    const declared = (p) => BUILTIN_FACTS.includes(p) || varByPath.has(p);
    const g = analyseGraph(wf);
    const planWf = planWorkflows[wf.workflow_id];

    // WF-01 — identifiers are unique; the file name matches workflow_id.
    const fileName = rel.split('/').pop();
    if (fileName !== `${wf.workflow_id}.workflow.json`) add('WF-01', 'critical', '/workflow_id', `File name "${fileName}" does not match workflow_id "${wf.workflow_id}".`, `Rename the file to ${wf.workflow_id}.workflow.json or correct workflow_id.`);
    if (idOwners.get(wf.workflow_id).length > 1) add('WF-01', 'critical', '/workflow_id', `workflow_id "${wf.workflow_id}" is used by ${idOwners.get(wf.workflow_id).length} files (${idOwners.get(wf.workflow_id).join(', ')}).`, 'Give every workflow its own ID.');
    for (const id of new Set(g.duplicates)) add('WF-01', 'critical', '/steps', `Step ID "${id}" is used more than once.`, 'Give every step its own ID.');
    const exitIds = (wf.exit_conditions ?? []).map((e) => e.id);
    for (const id of new Set(exitIds.filter((x, i) => exitIds.indexOf(x) !== i))) add('WF-01', 'critical', '/exit_conditions', `Exit condition ID "${id}" is used more than once.`, 'Give every exit condition its own ID.');
    const paths = variables.map((v) => v.path);
    for (const p of new Set(paths.filter((x, i) => paths.indexOf(x) !== i))) add('WF-01', 'critical', '/variables', `Variable path "${p}" is declared more than once.`, 'Declare each variable once.');

    // WF-02 — start_at and next references resolve; every step is reachable; every path ends in an exit; no cycles.
    if (g.startMissing) add('WF-02', 'critical', '/start_at', `start_at "${wf.start_at}" is not a step.`, 'Point start_at at the first step.');
    for (const d of g.dangling) add('WF-02', 'critical', d.location, `Step "${d.from}" points to "${d.to}", which does not exist, so that path never reaches an exit step.`, 'Point it at an existing step; end every path in an exit step.');
    if (g.cycle) add('WF-02', 'critical', '/steps', `Steps form a cycle: ${g.cycle.join(' → ')}.`, 'Remove the loop; a workflow is a finite sequence that ends in an exit step.');
    for (const id of g.unreachable) add('WF-02', 'critical', `/steps/${g.index.get(id)}`, `Step "${id}" cannot be reached from start_at.`, 'Connect the step or remove it.');
    if (!g.startMissing && !g.dangling.length && !g.cycle && !g.hasExit) add('WF-02', 'critical', '/steps', 'No exit step is reachable.', 'End every path in a step of type exit.');

    // WF-03 — every send references a plan email, each referenced by exactly one step across all workflows.
    (wf.steps ?? []).forEach((s, i) => {
      if (s.type !== 'send_email') return;
      const at = `/steps/${i}/email_id`;
      const refs = emailRefs.get(s.email_id);
      if (plan && !planEmails[s.email_id]) add('WF-03', 'critical', at, `Step "${s.id}" sends "${s.email_id}", which is not in the plan.`, 'Use an email ID from plan/email-plan.json; new emails are added by the planner.');
      else if (plan && planEmails[s.email_id].workflow_id !== wf.workflow_id) add('WF-03', 'critical', at, `Email "${s.email_id}" belongs to workflow "${planEmails[s.email_id].workflow_id}" in the plan, not "${wf.workflow_id}".`, 'Send each email from the workflow the plan assigns it to.');
      if (refs.length > 1 && (refs[0].rel !== rel || refs[0].step !== s.id)) add('WF-03', 'critical', at, `Email "${s.email_id}" is sent by more than one step (${refs.map((r) => `${r.rel.split('/').pop()}#${r.step}`).join(', ')}).`, 'Reference each email from exactly one send step.');
    });
    if (planWf) {
      for (const eid of planWf.email_ids ?? []) {
        if (!emailRefs.has(eid)) add('WF-03', 'critical', '/steps', `Plan email "${eid}" of this workflow is not sent by any step.`, `Add a send_email step for ${eid}, or ask the planner to remove the email.`);
      }
    }

    // WF-04 — the trigger and all referenced events exist in the catalogue.
    const eventRefs = [{ at: '/trigger/event', name: wf.trigger?.event }];
    if (wf.trigger?.derivation?.from) eventRefs.push({ at: '/trigger/derivation/from', name: wf.trigger.derivation.from });
    if (wf.trigger?.derivation?.absent) eventRefs.push({ at: '/trigger/derivation/absent', name: wf.trigger.derivation.absent });
    (wf.integration?.required_events ?? []).forEach((n, i) => eventRefs.push({ at: `/integration/required_events/${i}`, name: n }));
    (wf.integration?.custom_events ?? []).forEach((n, i) => eventRefs.push({ at: `/integration/custom_events/${i}`, name: n }));
    const conditions = workflowConditions(wf);
    const leaves = conditions.flatMap((c) => conditionLeaves(c.condition, c.location));
    for (const l of leaves) if (l.kind === 'event') eventRefs.push({ at: `${l.location}/event`, name: l.node.event });
    for (const r of eventRefs) {
      if (!events[r.name]) add('WF-04', 'critical', r.at, `Event "${r.name}" is not in the event catalogue.`, 'Use a catalogue event (kit/catalogue/events.json). If none fits, stop for this workflow and report the gap; do not invent an event.');
    }

    // WF-05 — condition facts are declared or built in; operators match types.
    for (const l of leaves) {
      if (l.kind === 'fact') {
        const { fact, op, value } = l.node;
        if (!declared(fact)) { add('WF-05', 'critical', l.location, `Condition uses "${fact}", which is neither declared in variables nor a built-in fact (${BUILTIN_FACTS.join(', ')}).`, 'Declare the variable with its type and source, or use a declared one.'); continue; }
        const problem = operatorProblem(factType(fact), op, value);
        if (problem) add('WF-05', 'critical', l.location, `Condition on "${fact}" (${factType(fact)}): ${problem}.`, 'Use an operator and literal that fit the variable type.');
      } else {
        for (const [key, v] of Object.entries(l.node.match ?? {})) {
          if (typeof v === 'string' && v.startsWith('$') && !declared(v.slice(1))) add('WF-05', 'critical', `${l.location}/match/${key}`, `Event match refers to "${v}", which is not a declared variable.`, 'Declare the variable or match on a declared one.');
        }
      }
    }

    // WF-06 — commercial: a consent basis for every target market and a guard on consent.marketing_email.
    const byMarket = wf.consent?.by_market ?? [];
    const marketNames = byMarket.map((c) => c.market);
    for (const m of new Set(marketNames.filter((x, i) => marketNames.indexOf(x) !== i))) add('WF-06', 'critical', '/consent/by_market', `Market ${m} appears more than once in consent.by_market.`, 'Keep one entry per market.', 'compliance');
    const guardFacts = conjuncts(wf.guard);
    const consentGuard = guardFacts.some((c) => c.fact === 'consent.marketing_email' && c.op === 'eq' && c.value === true);
    if (commercial) {
      for (const m of markets) {
        const entry = byMarket.find((c) => c.market === m);
        if (!entry) add('WF-06', 'critical', '/consent/by_market', `Commercial workflow has no consent basis for target market ${m}.`, 'Copy the basis, evidence and review flag for this market from the plan.', 'compliance');
        else if (entry.basis === 'not_required') add('WF-06', 'critical', '/consent/by_market', `Commercial workflow records "not_required" for market ${m}.`, 'Copy the consent basis from the plan.', 'compliance');
      }
      if (!consentGuard) add('WF-06', 'critical', '/guard', 'Commercial workflow has no guard requiring consent.marketing_email to be true.', 'Add { "fact": "consent.marketing_email", "op": "eq", "value": true } to the guard as a condition that must always hold.', 'compliance');
    }
    for (const entry of byMarket) {
      const planned = planWf?.consent_by_market?.[entry.market];
      if (!planned) continue;
      if (planned.basis !== entry.basis) add('WF-06', 'critical', '/consent/by_market', `Market ${entry.market}: consent basis "${entry.basis}" differs from the plan's "${planned.basis}".`, 'Copy the basis from the approved plan.', 'compliance');
      if (planned.review_required && !entry.review_required) add('WF-06', 'critical', '/consent/by_market', `Market ${entry.market} is flagged review_required in the plan but not in the workflow.`, 'Carry review_required: true into the workflow.', 'compliance');
    }

    // WF-07 — abandonment and reminder triggers need an exit condition.
    if (events[wf.trigger?.event]?.requires_exit && !(wf.exit_conditions ?? []).length) {
      add('WF-07', 'critical', '/exit_conditions', `Trigger "${wf.trigger.event}" is a ${events[wf.trigger.event].class} event, so the workflow needs at least one exit condition.`, 'Add the exit condition the scenario library names (for example, the order was placed).');
    }

    // WF-09 — commercial: re-entry policy and deduplication key.
    const sev09 = commercial ? 'critical' : 'warning';
    if (wf.entry?.dedupe_key && !varByPath.has(wf.entry.dedupe_key)) add('WF-09', sev09, '/entry/dedupe_key', `Deduplication key "${wf.entry.dedupe_key}" is not a declared variable.`, 'Use the path of a declared variable that identifies the trigger subject (for example checkout.id).');
    if (wf.entry?.reentry?.policy === 'after_interval' && !wf.entry.reentry.min_interval) add('WF-09', sev09, '/entry/reentry', 'Re-entry policy after_interval needs min_interval.', 'Add min_interval as an ISO 8601 duration, or choose another policy.');

    // WF-10 — a wait precedes any second send; total duration within max_duration.
    if (g.ok) {
      for (const p of sendsWithoutWait(wf, g)) add('WF-10', 'warning', `/steps/${g.index.get(p.to)}`, `"${p.to}" can follow "${p.from}" with no wait in between.`, 'Put a wait step before any second or later send on the same path.');
      const max = parseDuration(wf.max_duration);
      if (max.ok) {
        const total = longestWaitSeconds(wf, g);
        if (total > max.seconds) add('WF-10', 'warning', '/max_duration', `The longest path waits ${Math.round(total / 3600)} hours in total, more than max_duration ${wf.max_duration}.`, 'Shorten the delays or raise max_duration.');
      }
    }

    // WF-11 — every required variable has a source the trigger event or the profile can supply.
    variables.forEach((v, i) => {
      if (!v.required) return;
      const root = v.path.split('.')[0];
      const at = `/variables/${i}`;
      if (v.source === 'store' && root !== 'store') add('WF-11', 'critical', at, `Required variable "${v.path}" has source "store" but is not a store.* value, so the profile cannot supply it.`, 'Use a store.* path, or correct the source.');
      else if (v.source === 'customer_profile' && !PROFILE_ROOTS.includes(root)) add('WF-11', 'critical', at, `Required variable "${v.path}" has source "customer_profile" but is not a ${PROFILE_ROOTS.join('/')} value.`, 'Correct the source, or use a customer profile path.');
      else if (v.source === 'event' && !knownRoots.has(root)) add('WF-11', 'critical', at, `Required variable "${v.path}" has source "event", but "${root}" is not an object any catalogue event carries.`, 'Declare only values the trigger event can supply; otherwise make the variable optional with a fallback and record the need in integration.notes.');
      else if (v.source === 'computed' && !RESERVED_VARIABLES.has(v.path) && !v.description) add('WF-11', 'critical', at, `Required variable "${v.path}" is computed, but nothing says how; neither the trigger event nor the profile supplies it.`, 'Add a description of how it is computed, or make it optional with a fallback.');
    });

    // WF-12 — no send window or frequency cap on a transactional workflow.
    if (!commercial && wf.send_window) add('WF-12', 'critical', '/send_window', 'A transactional workflow must not declare a send window.', 'Remove send_window; transactional email is sent at once.');
    if (!commercial && wf.frequency) add('WF-12', 'critical', '/frequency', 'A transactional workflow must not declare a frequency cap.', 'Remove frequency.');

    // WF-13 — durations are valid, positive ISO 8601 (at most one year); time zones are IANA identifiers.
    const durations = [
      ['/max_duration', wf.max_duration], ['/trigger/derivation/window', wf.trigger?.derivation?.window], ['/entry/reentry/min_interval', wf.entry?.reentry?.min_interval],
      ['/frequency/min_gap_between_marketing_emails', wf.frequency?.min_gap_between_marketing_emails],
      ['/error_handling/send_failure/retry/initial', wf.error_handling?.send_failure?.retry?.initial], ['/error_handling/late_wake/max_lateness', wf.error_handling?.late_wake?.max_lateness],
      ...(wf.steps ?? []).map((s, i) => (s.type === 'wait' ? [`/steps/${i}/duration`, s.duration] : null)).filter(Boolean),
      ...leaves.filter((l) => l.kind === 'event' && !['run_start', 'trigger_time'].includes(l.node.since)).map((l) => [`${l.location}/since`, l.node.since]),
    ];
    for (const [at, value] of durations) {
      if (value === undefined) continue;
      const d = parseDuration(value);
      if (!d.ok) add('WF-13', 'critical', at, `"${value}" is not a valid ISO 8601 duration.`, 'Write the duration as, for example, PT1H or P3D.');
      else if (d.negative || d.seconds <= 0) add('WF-13', 'critical', at, `Duration "${value}" must be positive.`, 'Use a positive duration; for an immediate send, leave the wait step out.');
      else if (d.seconds > MAX_DURATION_SECONDS) add('WF-13', 'critical', at, `Duration "${value}" is longer than one year.`, 'Use a duration of at most one year.');
    }
    if (wf.trigger?.offset !== undefined) {
      const d = parseDuration(wf.trigger.offset);
      if (!d.ok) add('WF-13', 'critical', '/trigger/offset', `"${wf.trigger.offset}" is not a valid ISO 8601 duration.`, 'Write the offset as, for example, -P3D or -P0D.');
      else if (d.seconds > MAX_DURATION_SECONDS) add('WF-13', 'critical', '/trigger/offset', `Offset "${wf.trigger.offset}" is longer than one year.`, 'Use an offset of at most one year.');
    }
    if (wf.send_window && !isIanaTimeZone(wf.send_window.fallback_timezone)) add('WF-13', 'critical', '/send_window/fallback_timezone', `"${wf.send_window.fallback_timezone}" is not an IANA time-zone identifier.`, 'Use an identifier such as America/Toronto.');

    // WF-14 — assumed timings are confirmed after Gate 2.
    const plannedTimings = new Map((planWf?.timings ?? []).map((t) => [t.id, t]));
    const waitIds = new Set();
    (wf.steps ?? []).forEach((s, i) => {
      if (s.type !== 'wait') return;
      waitIds.add(s.id);
      const ts = s.timing_source;
      const planned = plannedTimings.get(s.id);
      if (ts?.kind === 'assumption' && ts.confirmed !== true) add('WF-14', 'warning', `/steps/${i}/timing_source`, `Wait "${s.id}" (${s.duration}) is an assumed timing that is not marked confirmed.`, 'Have the operator confirm the timing at Gate 2, then set "confirmed": true; or record the operator\'s own value with kind "operator".');
      else if (ts?.kind === 'assumption' && planned && planned.basis === 'assumption' && !planned.confirmed) add('WF-14', 'warning', `/steps/${i}/timing_source`, `Wait "${s.id}" is marked confirmed, but the plan still lists this assumed timing as unconfirmed.`, 'Confirm the timing in the plan at Gate 2 before marking it confirmed here.');
    });
    for (const t of planWf?.timings ?? []) {
      if (t.basis === 'assumption' && !t.confirmed && !waitIds.has(t.id)) add('WF-14', 'warning', '/steps', `The plan lists the assumed timing "${t.id}" (${t.value}) for this workflow as unconfirmed.`, 'Have the operator confirm it at Gate 2 and record the confirmation in the plan.');
    }

    // WFX-01 — every wait says where its timing comes from.
    (wf.steps ?? []).forEach((s, i) => {
      if (s.type !== 'wait') return;
      if (!s.timing_source) add('WFX-01', 'critical', `/steps/${i}`, `Wait "${s.id}" has no timing_source.`, 'Add timing_source with kind vendor_recommendation (and the source ID), assumption, or operator.');
      else if (s.timing_source.kind === 'vendor_recommendation' && !s.timing_source.evidence) add('WFX-01', 'critical', `/steps/${i}/timing_source`, `Wait "${s.id}" is called a vendor recommendation but cites no source.`, 'Add the source ID from the scenario library as evidence, or change the kind to assumption.');
    });

    // WFX-02 — conditions nest at most three combinators deep.
    for (const c of conditions) {
      const depth = conditionDepth(c.condition);
      if (depth > 3) add('WFX-02', 'critical', c.location, `Condition nests ${depth} levels of all/any/not; the limit is 3.`, 'Flatten the condition, or split the logic into a branch step.');
    }

    // WFX-03 — no platform names in a workflow file.
    for (const s of stringsOf(wf, '')) {
      const m = PLATFORM_RE.exec(s.text);
      if (m) add('WFX-03', 'critical', s.location, `Workflow files are platform-agnostic; "${m[2]}" names a platform or vendor.`, 'Describe the need in neutral terms. Platform mapping belongs to the event catalogue and the handoff output.');
    }

    // WFX-04 — business-day waits are whole days and need a business calendar in the profile.
    (wf.steps ?? []).forEach((s, i) => {
      if (s.type !== 'wait' || s.calendar !== 'business_days') return;
      const d = parseDuration(s.duration);
      if (d.ok && (d.hasTime || d.seconds % 86400 !== 0)) add('WFX-04', 'warning', `/steps/${i}/duration`, `Wait "${s.id}" counts business days but its duration "${s.duration}" is not a whole number of days.`, 'Use whole days (for example P2D) with calendar business_days.');
      if (profile && !profile.business_calendar) add('WFX-04', 'warning', `/steps/${i}/calendar`, `Wait "${s.id}" counts business days, but the profile defines no business_calendar.`, 'Ask the operator for working days and time zone and have business-discovery record them in the profile.');
    });

    // WFX-05 — the guard declares suppression; WFX-06 — a transactional workflow does not depend on marketing consent.
    if (!guardFacts.some((c) => c.fact === 'recipient.suppressed' && c.op === 'eq' && c.value === false)) {
      add('WFX-05', commercial ? 'critical' : 'warning', '/guard', 'The guard does not require recipient.suppressed to be false.', 'Add { "fact": "recipient.suppressed", "op": "eq", "value": false } to the guard.', 'compliance');
    }
    if (!commercial && conditionLeaves(wf.guard).concat(conditionLeaves(wf.entry?.filter)).some((l) => l.kind === 'fact' && l.node.fact === 'consent.marketing_email')) {
      add('WFX-06', 'critical', '/guard', 'A transactional workflow must not depend on marketing consent; it would stop service email to people who unsubscribed from marketing.', 'Remove the consent.marketing_email condition.', 'compliance');
    }

    // WFX-07 — the workflow agrees with its plan entry.
    if (plan) {
      if (!planWf) add('WFX-07', 'critical', '/workflow_id', `Workflow "${wf.workflow_id}" is not in the plan.`, 'Generate workflows only for plan entries; new workflows are added by the planner.');
      else {
        if (planWf.legal_class !== wf.legal_class) add('WFX-07', 'critical', '/legal_class', `legal_class "${wf.legal_class}" differs from the plan's "${planWf.legal_class}".`, 'Copy the legal class from the plan.', 'compliance');
        if (planWf.scenario !== wf.scenario) add('WFX-07', 'critical', '/scenario', `scenario "${wf.scenario}" differs from the plan's "${planWf.scenario}".`, 'Copy the scenario from the plan.');
        if (planWf.trigger_event !== wf.trigger?.event) add('WFX-07', 'critical', '/trigger/event', `Trigger "${wf.trigger?.event}" differs from the plan's "${planWf.trigger_event}".`, 'Use the trigger event the plan records.');
      }
    }

    // WFX-08 — footer requirements for the legal class and markets, with the variables they need.
    const declaredFooter = wf.consent?.footer_requirements ?? [];
    const needFooter = requiredFooter({ legalClass: wf.legal_class, markets, planFooter: planWf?.footer_requirements ?? [] });
    const missingFooter = needFooter.filter((e) => !declaredFooter.includes(e));
    if (missingFooter.length) add('WFX-08', 'critical', '/consent/footer_requirements', `Footer requirements lack ${missingFooter.join(', ')} (needed for a ${wf.legal_class} workflow in ${markets.join(', ') || 'the target markets'}).`, `Add them. A commercial email always carries ${COMMERCIAL_FOOTER.join(', ')}.`, 'compliance');
    if (commercial && wf.consent?.unsubscribe !== 'required') add('WFX-08', 'critical', '/consent/unsubscribe', 'A commercial workflow must set consent.unsubscribe to "required".', 'Set it to "required".', 'compliance');
    for (const el of declaredFooter) {
      for (const p of FOOTER_VARIABLES[el] ?? []) if (!varByPath.has(p)) add('WFX-08', 'critical', '/variables', `Footer element "${el}" needs the variable "${p}", which is not declared.`, `Declare ${p} in variables.`);
    }

    // WFX-09 — sequence_summary is what `workflow summarize` derives.
    const derived = deriveSequenceSummary(wf);
    if (derived.ok && JSON.stringify(wf.sequence_summary ?? null) !== JSON.stringify(derived.summary)) {
      add('WFX-09', 'critical', '/sequence_summary', wf.sequence_summary ? 'sequence_summary does not match the steps.' : 'sequence_summary is missing.', 'Run: node kit/cli.mjs workflow summarize --store <store_id>. Never write sequence_summary by hand.');
    }

    // WFX-10 — trigger availability follows the catalogue; a custom trigger says what must be instrumented.
    const expected = eventAvailability(wf.trigger?.event, platform);
    if (expected && platform && wf.trigger.availability !== expected) add('WFX-10', 'warning', '/trigger/availability', `Trigger availability is "${wf.trigger.availability}"; the catalogue says "${expected}" for the profile's commerce platform.`, 'Copy the availability from the catalogue.', 'integration');
    if (['custom', 'unknown'].includes(wf.trigger?.availability) && !(wf.integration?.custom_events ?? []).includes(wf.trigger.event) && !wf.integration?.notes) {
      add('WFX-10', 'warning', '/integration', `The trigger is "${wf.trigger.availability}" on the target platform, but integration does not say what must be instrumented.`, 'List the event under integration.custom_events or describe the work in integration.notes, and set status blocked_on_integration until the operator accepts it.', 'integration');
    }

    // WFX-11 — the idempotency key pattern identifies workflow, step and subject.
    const key = wf.error_handling?.idempotency_key ?? '';
    const wanted = ['{workflow_id}', '{step_id}', `{${wf.entry?.dedupe_key}}`].filter((part) => !key.includes(part));
    if (wanted.length) add('WFX-11', 'warning', '/error_handling/idempotency_key', `Idempotency key pattern "${key}" lacks ${wanted.join(', ')}.`, 'Use "{workflow_id}:{step_id}:{<dedupe key>}".');
  }

  // WF-08 — two workflows on the same trigger with overlapping audiences need a priority or mutual exclusion.
  const byTrigger = new Map();
  for (const d of docs) byTrigger.set(d.wf.trigger?.event, [...(byTrigger.get(d.wf.trigger?.event) ?? []), d]);
  for (const group of byTrigger.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const [a, b] = [group[i], group[j]];
        const ma = a.wf.audience?.business_model;
        const mb = b.wf.audience?.business_model;
        if (!(ma === mb || ma === 'both' || mb === 'both')) continue;
        if (provablyDisjoint(a.wf.entry?.filter, b.wf.entry?.filter) || provablyDisjoint(a.wf.audience?.segment, b.wf.audience?.segment)) continue;
        const exclusive = (a.wf.mutually_exclusive_with ?? []).includes(b.wf.workflow_id) || (b.wf.mutually_exclusive_with ?? []).includes(a.wf.workflow_id);
        const ordered = Number.isInteger(a.wf.priority) && Number.isInteger(b.wf.priority) && a.wf.priority !== b.wf.priority;
        if (exclusive || ordered) continue;
        for (const [self, other] of [[a, b], [b, a]]) {
          out.push(finding({ check: 'WF-08', severity: 'warning', area: 'workflow', artifact: self.rel, location: '/trigger/event',
            message: `"${self.wf.workflow_id}" and "${other.wf.workflow_id}" share the trigger "${self.wf.trigger.event}" and their entry filters and audiences can overlap, with no priority or mutual exclusion declared.`,
            recommended_fix: 'Give both workflows a different priority, list one in the other\'s mutually_exclusive_with, or make the entry filters exclusive.', owner_skill: OWNER }));
        }
      }
    }
  }
  return out;
}

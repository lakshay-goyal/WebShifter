// Semantic rules behind `validate plan` (blueprint §3.4 validation checklist; PRD §11.3, §12.2, §12.3).
// The PRD numbers no plan rules, so the IDs are PLAN-01 … PLAN-13. Each is documented in
// skills/email-strategy-planner/references/plan-checks.md. Rules are pure: they read the plan and the profile only.
import { finding } from '../findings.mjs';
import { COPY_ALLOWED_STATUSES } from '../reserved.mjs';
import { parseDuration, MAX_DURATION_SECONDS } from '../workflow-graph.mjs';
import {
  COMMERCIAL_BASES, SCENARIO_CONSENT_RULES, inLaunchMatrix, normaliseMarket, scenarioLibrary, eventCatalogue, eventAvailability,
} from '../workflow-compliance.mjs';
import { loadRuntimeProfile } from '../runtime-profile.mjs';

const ARTIFACT = 'plan/email-plan.json';
const OWNER = 'email-strategy-planner';

/** `classification_inputs.function` values that mean a security or authentication function (legal test 1, tier rule 1). */
export const SECURITY_FUNCTIONS = ['authentication', 'verification', 'password_reset', 'security_alert', 'one_time_code'];
/** Tier each selection rule yields before modifiers (PRD §12.3). */
export const TIER_BY_RULE = { 1: 'T1', 2: 'T1', 3: 'T4', 4: 'T3', 5: 'T2' };
/** Fact categories that can back an offer (`has_offer: true`). */
export const OFFER_FACT_CATEGORIES = ['discount', 'promotion', 'coupon_code', 'free_shipping_threshold', 'price'];

const sameSet = (a, b) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
const evidenceIds = (s) => String(s ?? '').split(/[^A-Za-z0-9-]+/).filter(Boolean);

export async function check({ store, files, load, schemaInvalid }) {
  if (!files.includes(ARTIFACT) || schemaInvalid.has(ARTIFACT)) return [];
  const plan = load(ARTIFACT);
  if (!plan) return [];
  return checkPlan({ plan, profile: load('business-profile.json'), store });
}

/**
 * @param {{plan:object, profile?:object|null, store?:string, library?:object}} o
 * @returns {object[]} findings
 */
export function checkPlan({ plan, profile = null, store, library = scenarioLibrary() }) {
  const out = [];
  const add = (check, severity, location, message, recommended_fix, area = 'plan') =>
    out.push(finding({ check, severity, area, artifact: ARTIFACT, location, message, recommended_fix, owner_skill: OWNER }));

  const scenarios = plan.scenarios ?? {};
  const workflows = plan.workflows ?? {};
  const emails = plan.emails ?? {};
  const libById = new Map(library.scenarios.map((s) => [s.id, s]));
  const events = eventCatalogue().events;
  const model = plan.business_model;
  const markets = profile?.markets?.value ?? plan.markets ?? [];
  const facts = profile?.facts ?? [];
  const usableFact = (categories) => facts.some((f) => categories.includes(f.category) && COPY_ALLOWED_STATUSES.includes(f.status));

  // PLAN-01 — every library scenario has a decision and a reason.
  if (plan.scenario_library_version !== library.version) {
    add('PLAN-01', 'warning', '/scenario_library_version', `The plan records scenario library version "${plan.scenario_library_version}"; the installed library is "${library.version}".`,
      'Re-evaluate the plan against the installed scenario library and record its version.');
  }
  for (const lib of library.scenarios) {
    const s = scenarios[lib.id];
    if (!s) {
      add('PLAN-01', 'critical', '/scenarios', `Library scenario "${lib.id}" has no decision.`,
        `Add scenarios.${lib.id} with decision included, excluded or blocked_on_integration and a one-sentence reason.`);
    } else if (model === 'b2c' && lib.group === 'b2b' && s.decision === 'included') {
      add('PLAN-01', 'warning', `/scenarios/${lib.id}/decision`, `B2B scenario "${lib.id}" is included although the business model is B2C.`,
        'Exclude it with a reason, or correct the business model in the profile.');
    }
  }
  for (const id of Object.keys(scenarios)) {
    if (!libById.has(id)) {
      add('PLAN-01', 'warning', `/scenarios/${id}`, `Scenario "${id}" is not in scenario library ${library.version}; no skeleton or default exists for it.`,
        'Use a library scenario ID, or confirm with the operator that a custom scenario is intended.');
    }
  }

  // PLAN-02 — scenarios and workflows reference each other correctly.
  const listedBy = new Map();
  for (const [id, s] of Object.entries(scenarios)) {
    const ids = s.workflow_ids ?? [];
    if (s.decision === 'included' && !ids.length) {
      add('PLAN-02', 'critical', `/scenarios/${id}`, `Included scenario "${id}" lists no workflow.`, 'Add workflow_ids and the matching entries under workflows.');
    }
    if (['excluded', 'blocked_on_runtime'].includes(s.decision) && ids.length) {
      add('PLAN-02', 'critical', `/scenarios/${id}/workflow_ids`, `${s.decision === 'excluded' ? 'Excluded' : 'Runtime-blocked'} scenario "${id}" still lists workflows.`, 'Remove the workflow_ids (and the workflows) or change the decision.');
    }
    for (const wid of ids) {
      listedBy.set(wid, [...(listedBy.get(wid) ?? []), id]);
      if (!workflows[wid]) add('PLAN-02', 'critical', `/scenarios/${id}/workflow_ids`, `Scenario "${id}" lists workflow "${wid}", which is not defined under workflows.`, `Add workflows.${wid} or remove the reference.`);
      else if (workflows[wid].scenario !== id) add('PLAN-02', 'critical', `/workflows/${wid}/scenario`, `Workflow "${wid}" says it belongs to scenario "${workflows[wid].scenario}" but is listed under "${id}".`, 'Make the two agree.');
    }
  }
  for (const [wid, w] of Object.entries(workflows)) {
    const owners = listedBy.get(wid) ?? [];
    if (owners.length !== 1) {
      add('PLAN-02', 'critical', `/workflows/${wid}`, owners.length ? `Workflow "${wid}" is listed by ${owners.length} scenarios (${owners.join(', ')}).` : `Workflow "${wid}" is not listed in any scenario's workflow_ids.`,
        `List it under scenarios.${w.scenario}.workflow_ids only.`);
    }
    if (!wid.startsWith(`wf_${w.scenario}`)) {
      add('PLAN-02', 'warning', `/workflows/${wid}`, `Workflow ID "${wid}" does not start with "wf_${w.scenario}".`, 'Name workflows wf_<scenario> or wf_<scenario>_<part>.');
    }
  }

  // PLAN-03 — workflows and emails reference each other correctly; one legal class per workflow.
  const emailOwners = new Map();
  for (const [wid, w] of Object.entries(workflows)) {
    for (const eid of w.email_ids ?? []) {
      emailOwners.set(eid, [...(emailOwners.get(eid) ?? []), wid]);
      const e = emails[eid];
      if (!e) { add('PLAN-03', 'critical', `/workflows/${wid}/email_ids`, `Workflow "${wid}" lists email "${eid}", which is not defined under emails.`, `Add emails.${eid} or remove the reference.`); continue; }
      if (e.workflow_id !== wid) add('PLAN-03', 'critical', `/emails/${eid}/workflow_id`, `Email "${eid}" names workflow "${e.workflow_id}" but is listed under "${wid}".`, 'Make the two agree.');
      if (e.legal_class !== w.legal_class) {
        add('PLAN-03', 'critical', `/emails/${eid}/legal_class`, `Email "${eid}" is ${e.legal_class} but its workflow "${wid}" is ${w.legal_class}. A workflow has exactly one legal class.`,
          'Move the email to a separate workflow of its own class (a scenario with mixed classes is planned as several workflows).', 'compliance');
      }
      if (!eid.startsWith(`em_${w.scenario}_`)) add('PLAN-03', 'warning', `/emails/${eid}`, `Email ID "${eid}" does not follow em_${w.scenario}_<n>.`, 'Use em_<scenario>_<n>; never reuse an ID for a different purpose.');
    }
  }
  for (const [eid, e] of Object.entries(emails)) {
    const owners = emailOwners.get(eid) ?? [];
    if (owners.length !== 1) {
      add('PLAN-03', 'critical', `/emails/${eid}`, owners.length ? `Email "${eid}" is listed by ${owners.length} workflows (${owners.join(', ')}).` : `Email "${eid}" is not listed in any workflow's email_ids.`,
        `List it under workflows.${e.workflow_id}.email_ids only.`);
    }
    const extra = (e.languages ?? []).filter((l) => !(plan.languages ?? []).includes(l));
    if (extra.length) add('PLAN-03', 'critical', `/emails/${eid}/languages`, `Email "${eid}" plans language(s) ${extra.join(', ')} that the plan does not list.`, 'Use only the languages in the plan header.');
  }

  // PLAN-04 — trigger events exist in the catalogue, with the availability the catalogue records.
  for (const [wid, w] of Object.entries(workflows)) {
    if (!events[w.trigger_event]) {
      add('PLAN-04', 'critical', `/workflows/${wid}/trigger_event`, `Event "${w.trigger_event}" is not in the event catalogue.`,
        'Use a catalogue event (kit/catalogue/events.json). If none fits, mark the scenario blocked_on_integration and report the gap; do not invent an event.');
      continue;
    }
    const platform = plan.platform?.commerce;
    const expected = eventAvailability(w.trigger_event, platform);
    if (w.availability !== expected && !(platform === undefined && w.availability === 'unknown')) {
      add('PLAN-04', 'warning', `/workflows/${wid}/availability`, `Availability of "${w.trigger_event}" is recorded as "${w.availability}"; the catalogue says "${expected}"${platform ? ` for ${platform}` : ''}.`,
        'Copy the availability from the catalogue, or note in the workflow entry why it differs.', 'integration');
    }
    const lib = libById.get(w.scenario);
    if (lib && !lib.trigger_events.includes(w.trigger_event)) {
      add('PLAN-04', 'warning', `/workflows/${wid}/trigger_event`, `Scenario "${w.scenario}" is triggered by ${lib.trigger_events.join(' or ')} in the library, not "${w.trigger_event}".`,
        'Use the library trigger, or record the reason for the change in the workflow notes.');
    }
  }

  // PLAN-05, PLAN-06, PLAN-07 — classifications are consistent with PRD §12.2 and §12.3 wherever the inputs decide it.
  for (const [eid, e] of Object.entries(emails)) {
    const at = `/emails/${eid}`;
    const inp = e.classification_inputs ?? {};
    const security = SECURITY_FUNCTIONS.includes(inp.function);
    const lib = libById.get(workflows[e.workflow_id]?.scenario);
    const legal = (message, fix) => add('PLAN-05', 'critical', `${at}/legal_class`, message, fix, 'compliance');
    const tier = (message, fix) => add('PLAN-06', 'critical', `${at}/presentation_tier`, message, fix);

    const classOfTest = e.legal_test_applied <= 3 ? 'transactional' : 'commercial';
    if (e.legal_class !== classOfTest) legal(`Email "${eid}" is ${e.legal_class}, but legal test ${e.legal_test_applied} results in ${classOfTest}.`, 'Re-apply the decision procedure in order and record the first test that matches.');
    if (security && (e.legal_test_applied !== 1 || e.legal_class !== 'transactional')) legal(`Email "${eid}" has the security function "${inp.function}", which legal test 1 makes transactional.`, 'Set legal_class transactional and legal_test_applied 1.');
    if (inp.has_offer === true && e.legal_class === 'transactional') legal(`Email "${eid}" carries an offer (has_offer) but is classed transactional. Promotional content makes an email commercial (test 5).`, 'Remove the offer, or reclassify the email as commercial in a commercial workflow and surface the change at Gate 2.');
    if (lib?.legal_class === 'commercial' && e.legal_class === 'transactional') legal(`Email "${eid}" belongs to scenario "${lib.id}", which the library classes commercial.`, 'Class it commercial (legal test 4).');

    if (e.legal_class === 'transactional' && e.presentation_tier === 'T3') {
      add('PLAN-07', 'critical', `${at}/presentation_tier`, `Email "${eid}" is transactional with tier T3. That combination is prohibited.`, 'Use T1 (tier rule 2).');
    }
    if (e.legal_class === 'transactional' && ![1, 2].includes(e.tier_rule_applied)) tier(`Email "${eid}" is transactional, so tier rule 1 or 2 matches first; rule ${e.tier_rule_applied} is recorded.`, 'Record tier rule 2 (or 1 for a security function).');
    if (e.legal_class === 'commercial' && [1, 2].includes(e.tier_rule_applied)) tier(`Email "${eid}" is commercial; tier rules 1 and 2 apply only to security and transactional email.`, 'Re-apply tier rules 3 to 5.');
    if (security && e.tier_rule_applied !== 1) tier(`Email "${eid}" has a security function, so tier rule 1 applies.`, 'Record tier rule 1 and tier T1.');
    if (e.tier_rule_applied === 3 && (!['named_person', 'team'].includes(inp.sender_persona) || inp.needs_product_imagery === true)) {
      tier(`Email "${eid}" records tier rule 3, which needs a named person or team as sender and no product imagery.`, 'Correct the classification inputs or re-apply the rules.');
    }
    if (e.tier_rule_applied === 4 && !(inp.module_count >= 2)) tier(`Email "${eid}" records tier rule 4, which needs two or more product or visual modules (module_count is ${inp.module_count}).`, 'Correct module_count or re-apply the rules.');

    const expected = TIER_BY_RULE[e.tier_rule_applied];
    if (e.tier_override) {
      if (e.tier_override.from !== expected) add('PLAN-06', 'warning', `${at}/tier_override/from`, `tier_override.from is ${e.tier_override.from}, but tier rule ${e.tier_rule_applied} gives ${expected}.`, 'Record the tier the rules gave as "from".');
    } else if (e.presentation_tier !== expected) {
      const b2b = model === 'b2b' || model === 'both';
      const pair = `${e.tier_rule_applied}:${e.presentation_tier}`;
      const reachable = (pair === '4:T2') || (pair === '4:T4' && b2b) || (pair === '5:T4' && (b2b || inp.sequence_position >= 3));
      if (!e.tier_modifier) tier(`Email "${eid}" has tier ${e.presentation_tier}, but tier rule ${e.tier_rule_applied} gives ${expected} and no tier_modifier or tier_override is recorded.`, 'Record the modifier that changed the tier, or a tier_override with a reason for Gate 2.');
      else if (!reachable) tier(`Email "${eid}": no modifier in PRD §12.3 turns ${expected} (rule ${e.tier_rule_applied}) into ${e.presentation_tier} for these inputs.`, 'Re-apply the rules and modifiers; if the operator wants this tier anyway, record tier_override with a reason.');
    }
    if (e.presentation_tier === 'T3' && !e.tier_override) {
      if (model === 'b2b') tier(`Email "${eid}" is T3 in a B2B plan; the B2B modifier turns T3 into T2.`, 'Use T2 and record the modifier.');
      if (inp.urgency === 'high') tier(`Email "${eid}" is T3 with high urgency; high urgency caps the tier at T2.`, 'Use T2 and record the modifier.');
      if (e.tier_rule_applied !== 4) tier(`Email "${eid}" is T3, which only tier rule 4 yields.`, 'Re-apply the tier rules.');
    }
  }

  // PLAN-08 — consent basis per market; PLAN-09 — markets outside the launch matrix are flagged for review.
  const flagged = new Set((plan.compliance_flags ?? []).map((f) => `${f.workflow_id}|${f.market}`));
  for (const [wid, w] of Object.entries(workflows)) {
    const cbm = w.consent_by_market ?? {};
    for (const m of markets) {
      const c = cbm[m];
      const at = `/workflows/${wid}/consent_by_market/${m}`;
      if (!c) {
        add('PLAN-08', w.legal_class === 'commercial' ? 'critical' : 'warning', `/workflows/${wid}/consent_by_market`, `Workflow "${wid}" (${w.legal_class}) has no consent basis for market ${m}.`,
          'Look the market up in the compliance matrix and record basis, evidence and review_required.', 'compliance');
        continue;
      }
      if (c.basis === 'needs_review' && !c.review_required) add('PLAN-08', 'critical', at, `Workflow "${wid}", market ${m}: basis needs_review without review_required.`, 'Set review_required: true.', 'compliance');
      if (w.legal_class === 'commercial') {
        const key = normaliseMarket(m);
        if (c.basis === 'not_required') add('PLAN-08', 'critical', `${at}/basis`, `Commercial workflow "${wid}" records "not_required" for market ${m}. Commercial email always needs a recorded basis.`, 'Record the basis from the compliance matrix.', 'compliance');
        else if (COMMERCIAL_BASES[key] && !COMMERCIAL_BASES[key].includes(c.basis)) {
          add('PLAN-08', 'critical', `${at}/basis`, `Commercial workflow "${wid}": basis "${c.basis}" contradicts the compliance matrix for ${m} (allowed: ${COMMERCIAL_BASES[key].join(', ')}).`, 'Use a basis the matrix allows for this market.', 'compliance');
        }
        if (c.basis === 'corporate_subscriber_exempt' && model === 'b2c') add('PLAN-08', 'critical', `${at}/basis`, `Workflow "${wid}", market ${m}: the corporate-subscriber basis does not apply to a B2C audience.`, 'Use a consumer basis from the matrix.', 'compliance');
      }
      for (const rule of SCENARIO_CONSENT_RULES) {
        if (rule.scenario === w.scenario && rule.markets.includes(normaliseMarket(m)) && (c.basis !== rule.basis || c.review_required !== rule.review_required)) {
          add('PLAN-08', 'critical', at, `Workflow "${wid}" (${w.scenario}) for market ${m} must record basis ${rule.basis} with review_required: true (PRD §12.2).`, `Set basis "${rule.basis}" and review_required: true, and add a compliance flag.`, 'compliance');
        }
      }
      if (!inLaunchMatrix(m)) {
        if (!c.review_required) add('PLAN-09', 'critical', at, `Market ${m} is outside the launch compliance matrix (US, UK, CA, DE); workflow "${wid}" must carry review_required: true.`, 'Set review_required: true and add a compliance flag.', 'compliance');
        if (w.legal_class === 'commercial' && !['express_opt_in', 'needs_review'].includes(c.basis)) add('PLAN-09', 'warning', `${at}/basis`, `Market ${m} is outside the launch matrix; use the strictest known basis (express_opt_in) until a person has reviewed it.`, 'Set basis express_opt_in or needs_review.', 'compliance');
      }
      if (c.review_required && !flagged.has(`${wid}|${m}`)) add('PLAN-09', 'warning', '/compliance_flags', `Workflow "${wid}", market ${m} is flagged review_required but has no entry in compliance_flags.`, 'Add a compliance_flags entry so that Gate 2 lists it.', 'compliance');
    }
  }
  for (const [i, f] of (plan.compliance_flags ?? []).entries()) {
    if (!workflows[f.workflow_id]) add('PLAN-09', 'warning', `/compliance_flags/${i}`, `Compliance flag names workflow "${f.workflow_id}", which is not in the plan.`, 'Remove or correct the flag.', 'compliance');
  }

  // PLAN-10 — timings are listed with their basis; a vendor recommendation cites a source the library gives.
  for (const [wid, w] of Object.entries(workflows)) {
    const timings = w.timings ?? [];
    const lib = libById.get(w.scenario);
    if ((w.email_ids ?? []).length >= 2 && !timings.length) {
      add('PLAN-10', 'critical', `/workflows/${wid}/timings`, `Workflow "${wid}" has ${w.email_ids.length} emails but lists no timings.`, 'List every delay with its value and basis (vendor_recommendation with a source, assumption, or operator).');
    }
    const seen = new Set();
    timings.forEach((t, i) => {
      const at = `/workflows/${wid}/timings/${i}`;
      if (seen.has(t.id)) add('PLAN-10', 'critical', `${at}/id`, `Timing ID "${t.id}" is used twice in workflow "${wid}".`, 'Give each timing its own ID (the wait step it belongs to).');
      seen.add(t.id);
      const d = parseDuration(t.value);
      if (!d.ok || d.negative || d.seconds <= 0 || d.seconds > MAX_DURATION_SECONDS) add('PLAN-10', 'critical', `${at}/value`, `Timing "${t.id}" of workflow "${wid}" must be a positive ISO 8601 duration of at most one year (found "${t.value}").`, 'Correct the duration.');
      if (t.basis === 'vendor_recommendation') {
        const ids = evidenceIds(t.evidence);
        if (!ids.length) add('PLAN-10', 'critical', at, `Timing "${t.id}" of workflow "${wid}" is called a vendor recommendation but cites no source.`, 'Add the source ID from the scenario library as evidence, or change the basis to assumption.');
        else if (lib && (lib.timing_basis !== 'vendor_recommendation' || ids.some((id) => !lib.timing_evidence.includes(id)))) {
          add('PLAN-10', 'critical', at, lib.timing_basis === 'vendor_recommendation'
            ? `Timing "${t.id}" of workflow "${wid}" cites ${ids.join(', ')}; the library's source for "${lib.id}" is ${lib.timing_evidence.join(', ')}.`
            : `Timing "${t.id}" of workflow "${wid}" is called a vendor recommendation, but the library gives no vendor source for "${lib.id}" (its timing basis is ${lib.timing_basis}).`,
          'Record the basis the library gives. An assumed timing stays an assumption until the operator confirms it.');
        }
      }
      if (t.basis === 'assumption' && !t.confirmed) add('PLAN-10', 'info', at, `Timing "${t.id}" of workflow "${wid}" (${t.value}) is an assumption awaiting operator confirmation at Gate 2.`, '');
    });
  }

  // PLAN-11 — nothing depends on a protected fact that is missing without saying so.
  const supplies = plan.operator_supplies ?? [];
  const missingFor = (ids) => supplies.some((s) => s.status === 'missing' && (s.needed_for ?? []).some((n) => ids.includes(n)));
  if (profile) {
    for (const [id, s] of Object.entries(scenarios)) {
      const lib = libById.get(id);
      if (s.decision !== 'included' || !lib?.requires_fact_categories?.length) continue;
      const related = [id, ...(s.workflow_ids ?? []), ...(s.workflow_ids ?? []).flatMap((w) => workflows[w]?.email_ids ?? [])];
      if (!usableFact(lib.requires_fact_categories) && !missingFor(related)) {
        add('PLAN-11', 'critical', `/scenarios/${id}`, `Scenario "${id}" needs a fact in ${lib.requires_fact_categories.join(' or ')} that is user_provided or verified; the profile has none and the plan does not flag it.`,
          'List the missing item under operator_supplies (status missing, needed_for this scenario), or exclude the scenario.');
      }
    }
    for (const [eid, e] of Object.entries(emails)) {
      if (e.classification_inputs?.has_offer === true && !usableFact(OFFER_FACT_CATEGORIES)) {
        add('PLAN-11', 'critical', `/emails/${eid}/classification_inputs/has_offer`, `Email "${eid}" is planned with an offer, but the profile holds no offer fact that is user_provided or verified.`,
          'Plan the email without the offer (has_offer: false) and list the offer under operator_supplies as missing.');
      }
    }
  }
  const known = new Set([...Object.keys(scenarios), ...Object.keys(workflows), ...Object.keys(emails)]);
  supplies.forEach((s, i) => {
    const unknown = (s.needed_for ?? []).filter((n) => !known.has(n));
    if (unknown.length) add('PLAN-11', 'warning', `/operator_supplies/${i}/needed_for`, `operator_supplies item "${s.item}" names ${unknown.join(', ')}, which the plan does not contain.`, 'Use scenario, workflow or email IDs from this plan.');
  });

  // PLAN-12 — the plan agrees with the profile it was made from.
  if (store && plan.store_id !== store) add('PLAN-12', 'critical', '/store_id', `The plan's store_id "${plan.store_id}" is not the store being validated ("${store}").`, 'Correct store_id.');
  if (profile) {
    const pv = (x) => x?.value;
    if (pv(profile.business_model) && model !== pv(profile.business_model)) add('PLAN-12', 'critical', '/business_model', `The plan says business model "${model}"; the profile says "${pv(profile.business_model)}".`, 'Copy the business model from the profile and re-evaluate the scenarios.');
    if (Array.isArray(pv(profile.markets)) && !sameSet(plan.markets ?? [], pv(profile.markets))) add('PLAN-12', 'critical', '/markets', `The plan's markets (${(plan.markets ?? []).join(', ')}) differ from the profile's (${pv(profile.markets).join(', ')}).`, 'Copy the markets from the profile and redo the consent lookup.', 'compliance');
    if (Array.isArray(pv(profile.languages)) && !sameSet(plan.languages ?? [], pv(profile.languages))) add('PLAN-12', 'critical', '/languages', `The plan's languages (${(plan.languages ?? []).join(', ')}) differ from the profile's (${pv(profile.languages).join(', ')}).`, 'Copy the languages from the profile.');
    for (const side of ['commerce', 'email']) {
      const want = pv(profile.platform?.[side]);
      if (plan.platform && want && plan.platform[side] !== want) add('PLAN-12', 'critical', `/platform/${side}`, `The plan's ${side} platform "${plan.platform[side]}" differs from the profile's "${want}".`, 'Copy the platform from the profile and re-check event availability.', 'integration');
    }
    for (const id of profile.requirements?.excluded_scenarios ?? []) {
      if (scenarios[id] && scenarios[id].decision !== 'excluded') add('PLAN-12', 'critical', `/scenarios/${id}/decision`, `The operator excluded "${id}" in the profile, but the plan decides "${scenarios[id].decision}".`, 'Set decision excluded with the reason "Operator exclusion."');
    }
    for (const id of profile.requirements?.requested_scenarios ?? []) {
      if (scenarios[id] && scenarios[id].decision === 'excluded') add('PLAN-12', 'critical', `/scenarios/${id}/decision`, `The operator requested "${id}" in the profile, but the plan excludes it.`, 'Include it, or use blocked_on_integration and state what is needed.');
    }
  }

  // PLAN-13 — a plan for the agency plugin runtime emits only workflows whose trigger that runtime executes (Gate 2).
  if (plan.runtime_profile) {
    const runtime = loadRuntimeProfile();
    const supported = new Set(Object.keys(runtime.triggers));
    if (plan.runtime_profile !== runtime.profile) add('PLAN-13', 'critical', '/runtime_profile', `runtime_profile "${plan.runtime_profile}" is not the installed runtime profile "${runtime.profile}".`, `Set runtime_profile to "${runtime.profile}".`, 'integration');
    for (const [id, s] of Object.entries(scenarios)) {
      const wfTriggers = (s.workflow_ids ?? []).map((w) => workflows[w]?.trigger_event).filter(Boolean);
      const triggers = wfTriggers.length ? wfTriggers : libById.get(id)?.trigger_events ?? [];
      const unsupported = [...new Set(triggers.filter((t) => !supported.has(t)))];
      if (['included', 'blocked_on_integration'].includes(s.decision) && unsupported.length) {
        add('PLAN-13', 'critical', `/scenarios/${id}/decision`, `Scenario "${id}" needs ${unsupported.join(', ')}, which the plugin runtime (${runtime.profile}) does not execute.`, 'Set decision blocked_on_runtime with a reason naming the missing trigger, remove its workflows and emails, and tell the operator at Gate 2. Do not emit the workflow.', 'integration');
      }
      if (s.decision === 'blocked_on_runtime' && triggers.length && !unsupported.length) {
        add('PLAN-13', 'warning', `/scenarios/${id}/decision`, `Scenario "${id}" is blocked_on_runtime, but the runtime executes ${triggers.join(', ')}.`, 'Include it, exclude it, or mark it blocked_on_integration for another reason.', 'integration');
      }
    }
  }
  return out;
}

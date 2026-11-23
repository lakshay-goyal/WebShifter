// Shopify native adapter (execution pattern P1, PRD §11.5). It writes files only: paste-ready Liquid templates and a
// build sheet. Every value below is one the PRD or the event catalogue records; where they are silent the build sheet
// says "unmapped — integrator to supply" or marks the statement [U].
//
//   value                                         source
//   maximum delay P90D (Flow)                     PRD §18.4, §11.6 [V][SH-8]; PRD §3 words it "per workflow"
//   workflow creation: admin only; `.flow` import through the UI, files not hand-edited; no workflow API
//                                                 PRD §3, §21.2 [V][SH-9][SH-10]
//   notifications (transactional): a fixed set of notification types; template pasted in the admin; no API found [U]
//                                                 PRD §21.2 — the notification types themselves are NOT recorded
//   marketing automations: Messaging / Shopify Email, native triggers, built-in automation templates
//                                                 PRD §21.2 [V][SH-6]
//   event names                                   kit/catalogue/events.json, shopify column (`source`, with its evidence)
//   Messaging sends only to subscribed customers, except the abandoned-checkout email, which can be switched to all
//   customers; a checkout counts as abandoned after ten minutes
//                                                 PRD §3 [V][SH-3][SH-5]
//   delays and conditions: Flow; stop on purchase: built into recovery automations; suppression: yes; marketing consent
//   state: yes; one-click unsubscribe headers: yes for marketing email [U]
//                                                 PRD §11.6 (kit/catalogue/capabilities.json → targets.shopify)
//   template syntax: Shopify Liquid; the transpiler adds `escape` to every HTML output
//                                                 PRD §14.4
//   customer.first_name → customer.first_name     PRD §14.4 (the only Shopify Liquid name the PRD records)
//   exit step, send window, frequency cap, entry filter, dedupe key, re-entry: no setting recorded → 'unknown' / [U]
import { makeAdapter, eventOn, workflowEvents, UNMAPPED, GAP_AVAILABILITY } from './shared.mjs';
import { waitFacts, eventOccurredNodes, isoSeconds, code, nested } from './workflow-facts.mjs';
import { parseDuration } from '../lib/workflow-graph.mjs';

const MAX_DELAY = 'P90D';
const CAP_EVIDENCE = '[V][SH-8]';
const AUDIENCE_FACT = 'Shopify Messaging automations send only to subscribed customers, except the abandoned-checkout email, which can be switched to all customers [V][SH-3][SH-5]';
const NO_SETTING = 'no setting is recorded for Shopify [U] — integrator to confirm';
const CHOOSE_TYPE = 'integrator to choose the notification type';

/** Built-in automations and triggers named in a catalogue source text: `Flow "Name" (note)`. */
export function builtInAutomations(source) {
  return [...String(source ?? '').matchAll(/(?:\b(Flow|Messaging) )?"([^"]+)"(?: \(([^)]+)\))?/g)].map((m) => ({ surface: m[1] ?? null, name: m[2], note: m[3] ?? null }));
}

/** True when a condition tree holds the leaf `fact eq value`. */
function hasFact(node, fact, value) {
  if (Array.isArray(node)) return node.some((n) => hasFact(n, fact, value));
  if (!node || typeof node !== 'object') return false;
  if (node.fact === fact && node.op === 'eq' && node.value === value) return true;
  return Object.values(node).some((n) => hasFact(n, fact, value));
}

function variableNote(ctx) {
  const unmapped = ctx.mapping.variables.filter((v) => v.status === UNMAPPED).map((v) => v.canonical);
  return unmapped.length
    ? `Variable names: the PRD records one Shopify Liquid name (\`customer.first_name\`, §14.4). These keep their canonical path and are ${UNMAPPED}: ${unmapped.join(', ')}. Supply the Shopify Liquid object names through \`variables[].platform_map.shopify\` in the canonical workflow and rebuild; the templates are never edited by hand.`
    : 'Variable names: every variable has a Shopify name (variable-mapping.json).';
}

function templateLines(ctx) {
  const ok = (ctx.emails ?? []).filter((e) => e.result.ok);
  return ok.length
    ? ok.map((e) => `- ${e.email_id}/${e.lang}: HTML ${code(`templates/${e.email_id}/${e.lang}/email.liquid`)}, plain text ${code(`templates/${e.email_id}/${e.lang}/email.txt`)}, subject ${code(e.result.subject)}`)
    : ['- none: no template of this workflow was transpiled (capability-gaps.md)'];
}

function transactionalNotes(workflow, ctx) {
  const trig = eventOn(workflow.trigger.event, 'shopify');
  const f = waitFacts(workflow);
  return [
    'Build surface: a Shopify notification. PRD §21.2 records a fixed set of notification types whose template is pasted in the admin; no API for notification templates was found [U].',
    `Notification type: neither the PRD nor the event catalogue records a notification type for ${code(workflow.trigger.event)} — ${CHOOSE_TYPE}. Shopify source recorded for the event: ${trig.source ? `${trig.source} ${trig.evidence ?? ''}`.trim() : UNMAPPED}.`,
    `Paste-ready templates (Shopify Liquid; the transpiler added \`escape\` to every HTML output, PRD §14.4). Whether the chosen notification type takes a plain-text part is not recorded [U]:\n${nested(templateLines(ctx))}`,
    variableNote(ctx),
    `Deviations between the canonical workflow and a notification (the canonical file is not altered):\n${nested([
      `- Steps: canonical has ${f.sends.length} send(s), ${f.waits.length} wait(s) and ${f.branches.length} branch(es). A notification is sent by the platform for its type; no delay or branch is recorded for notifications${f.waits.length + f.branches.length ? ' — see the capability gaps' : ''}.`,
      `- Guard ${code(workflow.guard ?? null)}, dedupe key ${code(workflow.entry?.dedupe_key ?? null)}, re-entry ${code(workflow.entry?.reentry ?? null)}: ${NO_SETTING}.`,
      '- Suppression, bounces and complaints: handled by the platform (PRD §11.6: yes).',
    ])}`,
  ];
}

function commercialNotes(workflow, ctx) {
  const d = workflow.trigger.derivation;
  const trig = eventOn(workflow.trigger.event, 'shopify');
  const autos = builtInAutomations(trig.source);
  const f = waitFacts(workflow);
  const cap = parseDuration(MAX_DELAY).seconds;
  const over = f.waits.filter((w) => w.seconds > cap);
  const timing = autos.find((a) => a.note)?.note ?? null;
  const minutes = /^(\d+) minutes?\b/.exec(timing ?? '');
  const differs = d?.window && minutes ? Number(minutes[1]) * 60 !== parseDuration(d.window).seconds : null;
  const exits = workflow.exit_conditions ?? [];
  const deviations = [
    d?.window
      ? `- Trigger timing: canonical derivation is ${code(d.from)} with no ${code(d.absent)} within ${code(d.window)}; the built-in trigger is recorded as ${timing ? `"${timing}" ${trig.evidence ?? ''}`.trim() : 'having no recorded timing [U]'}${differs === true ? `. Deviation: ${d.window} against ${minutes[1]} minutes, and no setting that changes the built-in value is recorded [U]; the first send is timed from the built-in trigger, so the integrator decides whether to lengthen the first wait` : differs === false ? '. The two agree' : ''}.`
      : `- Trigger timing: the canonical trigger has no derivation window; timing of the built-in trigger: ${timing ? `"${timing}" ${trig.evidence ?? ''}`.trim() : 'not recorded [U]'}.`,
    `- Waits: canonical has ${f.waits.length} wait(s)${f.waits.length ? ` — ${f.waits.map((w) => `${w.id} ${w.duration}${w.calendar === 'business_days' ? ' (business days)' : ''}`).join(', ')}` : ''} — and ${f.sends.length} send(s); longest path of waits ${isoSeconds(f.pathSeconds)}. The number of waits and emails in the built-in automation template is not recorded [U]: add or remove steps to match. Flow waits are capped at ${MAX_DELAY} ${CAP_EVIDENCE}: ${over.length ? `exceeded by ${over.map((w) => `${w.id} ${w.duration}`).join(', ')} (capability gap)` : 'no canonical wait exceeds the cap'}.`,
    ...(f.waits.some((w) => w.calendar === 'business_days') ? ['- Business-day waits: no business-day delay is recorded for Shopify (capability gap).'] : []),
    ...(f.branches.length ? [`- Branches: ${f.branches.join(', ')}. Conditions are available in Flow (PRD §11.6); whether the built-in automation template carries them is not recorded [U].`] : []),
    ...(exits.length
      ? exits.map((x) => `- Exit condition ${code(x.id)} (${code(x.when)} → ${x.outcome}): ${eventOccurredNodes(x.when).some((n) => n.event === 'order.placed') ? 'stop on purchase is built into the recovery automations (PRD §11.6); confirm that the chosen automation is one of them' : `no equivalent is recorded [U]`} (capability gap).`)
      : ['- Exit conditions: none in the canonical workflow.']),
    `- Send window: canonical ${code(workflow.send_window ?? null)}; ${NO_SETTING}.`,
    `- Frequency cap: canonical ${code(workflow.frequency ?? null)}; ${NO_SETTING}.`,
    `- Consent guard: canonical ${code(workflow.guard ?? null)}. ${AUDIENCE_FACT}.${hasFact(workflow.guard, 'consent.marketing_email', true) ? ' The canonical guard requires `consent.marketing_email` = true: keep the automation on subscribed customers only; switching the abandoned-checkout email to all customers would deviate from it.' : ' The canonical guard does not require marketing consent: the integrator decides how the built-in audience is set.'}${(workflow.consent?.by_market ?? []).length ? ` Consent basis per market: ${workflow.consent.by_market.map((m) => `${m.market} ${m.basis}${m.review_required ? ' (review required)' : ''}`).join(', ')}.` : ''} Suppression, bounces and complaints are handled by the platform (PRD §11.6: yes).`,
    `- Entry filter ${code(workflow.entry?.filter ?? null)}, dedupe key ${code(workflow.entry?.dedupe_key ?? null)}, re-entry ${code(workflow.entry?.reentry ?? null)}: ${NO_SETTING}.`,
    '- One-click unsubscribe headers: yes for marketing email [U] (PRD §11.6); see headers.md.',
  ];
  return [
    'Build surface: Shopify Messaging / Shopify Email, starting from a built-in automation template [V][SH-6]. Workflow creation is admin-only: a `.flow` file is imported through the admin and must not be hand-edited, and no workflow API was found [V][SH-9][SH-10]. This section is a build sheet, not an import file.',
    autos.length
      ? `Nearest built-in automation for trigger ${code(workflow.trigger.event)} (kit/catalogue/events.json, shopify column): ${trig.source} ${trig.evidence ?? ''}`.trim() + '.'
      : `Nearest built-in automation for trigger ${code(workflow.trigger.event)}: none is recorded${trig.source ? ` (recorded Shopify source: ${trig.source} ${trig.evidence ?? ''})`.replace(' )', ')') : ''} — ${UNMAPPED}.`,
    `Templates for the Shopify Email editor (PRD §21.2); how HTML is brought into the editor is not recorded [U]. Shopify Liquid, with \`escape\` on every HTML output (PRD §14.4):\n${nested(templateLines(ctx))}`,
    variableNote(ctx),
    `Deviations between the canonical workflow and the built-in automation (the canonical file is not altered; each line is for the integrator to configure or to accept):\n${nested(deviations)}`,
  ];
}

const base = makeAdapter({
  name: 'shopify',
  label: 'Shopify native (notifications, Messaging, Flow)',
  syntax: 'shopify-liquid',
  events_platform: 'shopify',
  step_types: { wait: 'yes', send_email: 'yes', branch: 'yes', exit: 'unknown' },
  max_delay: MAX_DELAY,
  max_delay_evidence: CAP_EVIDENCE,
  workflow_api: null,
  escapes_by_default: false,
  escaping_note: 'The templates escape for themselves: the transpiler adds the `escape` filter to every HTML output (PRD §14.4). `sending_code_must_escape` lists only outputs declared as trusted HTML, which carry no filter.',
  prd_names: { 'customer.first_name': { name: 'customer.first_name', evidence: '§14.4' } },
  sources: ['SH-3', 'SH-5', 'SH-6', 'SH-8', 'SH-9', 'SH-10', 'SH-11', 'PRD §11.5', 'PRD §11.6', 'PRD §14.4', 'PRD §18.4', 'PRD §21.2'],
  workarounds: {
    wait_cap: null,
    business_days: 'Convert the delay to elapsed time when configuring the automation and record the conversion in the build guide (PRD §18.4); the canonical workflow is not altered.',
    branch: null,
    trigger: 'No native Shopify source is recorded for this event in kit/catalogue/events.json. Confirm a native trigger against the Shopify reference, or treat the event as custom (PRD §11.4); the trigger is for the integrator to supply.',
    exit_condition: 'PRD §11.6 records stop on purchase as built into the recovery automations and conditions as available in Flow; how this exit condition is set is not recorded [U] — integrator to confirm.',
    template_construct: 'Change the content through the email-copywriter skill; an approximation is not emitted.',
  },
  emit: (workflow, ctx) => ({ files: [], build_notes: workflow.legal_class === 'transactional' ? transactionalNotes(workflow, ctx) : commercialNotes(workflow, ctx) }),
});

/** Gaps beyond the shared ones: other events without a native source, steps on a notification, the cap read per workflow. */
function extraGaps(workflow, found) {
  const gaps = [];
  const supply = 'No native Shopify source is recorded for this event in kit/catalogue/events.json. Confirm a native source against the Shopify reference, or treat the event as custom (PRD §11.4); it is for the integrator to supply.';
  for (const { event, roles } of workflowEvents(workflow)) {
    if (event === workflow.trigger.event) continue;
    const on = eventOn(event, 'shopify');
    if (GAP_AVAILABILITY.includes(on.availability)) gaps.push({ feature: 'event_availability', detail: `Event ${event} (${roles.join(', ')}): the event catalogue records it as ${on.availability} on shopify.`, workaround: supply });
  }
  if (workflow.legal_class === 'transactional') {
    for (const s of (workflow.steps ?? []).filter((x) => x.type === 'wait' || x.type === 'branch')) {
      gaps.push({ feature: 'notification_step', detail: `Step ${s.id} is a ${s.type}; the workflow is transactional and is built as a Shopify notification, for which PRD §21.2 records a fixed set of notification types and no delay or branch.`, workaround: null });
    }
  }
  const f = waitFacts(workflow);
  const cap = parseDuration(MAX_DELAY).seconds;
  if (f.pathSeconds > cap && !found.some((g) => g.feature === 'wait_exceeds_max_delay')) {
    gaps.push({ feature: 'total_wait_exceeds_max_delay', detail: `The waits on the longest path add up to ${isoSeconds(f.pathSeconds)}; PRD §3 records the Flow cap of ${MAX_DELAY} as "per workflow" ${CAP_EVIDENCE}. Whether the cap applies to each wait or to their sum is not recorded [U].`, workaround: null });
  }
  return gaps;
}

export default {
  ...base,
  check(workflow, ctx = {}) {
    const found = base.check(workflow, ctx);
    return [...found, ...extraGaps(workflow, found)];
  },
};

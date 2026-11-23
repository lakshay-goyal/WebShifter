// Custom or headless storefront with a delivery-only provider (execution pattern P3, PRD §11.5, §21.3). It writes
// files only: Handlebars templates, an event contract, a runtime options table and a reference interpreter outline.
// Nothing here runs a workflow or calls a provider.
//
//   value                                         source
//   pattern P3: timer and conditions come from a durable function runtime, not from the delivery provider
//                                                 PRD §11.5, §11.6; §21.2 "None — needs a runtime (P3)"
//   package contents (event contract, runtime recommendation, interpreter outline, templates plus escape list)
//                                                 PRD §21.3
//   runtime options table                         PRD §21.3, reproduced cell by cell with its evidence tags
//   interpreter shape, guard at send              PRD §11.5 (guard at send is the PRD's own analysis [R])
//   template syntax: Handlebars, canonical paths kept   PRD §14.4
//   escaping: Amazon SES does not escape [V][DL-6]; SendGrid Handlebars escapes by default [V][EM-25]; Postmark
//   (Mustachio) escapes by default [V][DL-8]      PRD §14.4 — any other provider: not recorded [U]
//   events: the storefront emits them to the runtime   PRD §21.2 — integration work, not a capability gap
//   maximum delay                                 depends on the runtime chosen → null; limits per option are checked
//   event payload envelope `{ event, occurred_at, data }`   this toolkit's own layout; not a provider format
import { makeAdapter, workflowEvents, UNMAPPED } from './shared.mjs';
import { waitFacts, eventOccurredNodes, code, nested } from './workflow-facts.mjs';
import { parseDuration } from '../lib/workflow-graph.mjs';

/** PRD §21.3. `checks` holds only the limits that the table states as a duration or a count. */
export const RUNTIME_OPTIONS = [
  { option: 'Inngest', delay_primitive: '`step.sleep`, `step.waitForEvent`', early_exit: '`cancelOn` (between steps)', limits: '30-day maximum run on free plan', free_tier: '50,000 executions/month [V][RT-1]', checks: [{ of: 'total', max: 'P30D' }] },
  { option: 'Trigger.dev', delay_primitive: '`wait.for`, `wait.until`', early_exit: '`runs.cancel`', limits: '—', free_tier: '$5 credit/month [V][RT-2]', checks: [] },
  { option: 'Upstash Workflow / QStash', delay_primitive: '`context.sleep`; QStash delay', early_exit: '`client.cancel`; cancel message', limits: 'QStash free: 7-day maximum delay', free_tier: '1,000 messages/day [V][RT-3]', checks: [{ of: 'wait', max: 'P7D' }] },
  { option: 'Vercel Workflows', delay_primitive: '`sleep()`', early_exit: 'Hooks', limits: 'Hook tokens do not authenticate the sender', free_tier: '50,000 events/month on Hobby [V][RT-4]', checks: [] },
  { option: 'Cloudflare Workflows', delay_primitive: '`step.sleep` (up to 365 days)', early_exit: 'Not checked', limits: '1,024 steps', free_tier: '[V][RT-5]', checks: [{ of: 'wait', max: 'P365D', stated: '`step.sleep` up to 365 days' }, { of: 'steps', max: 1024 }] },
  { option: 'Resend Automations', delay_primitive: 'Time delay, wait-for-event', early_exit: 'Timeout branch', limits: '30-day limits [U]', free_tier: '10,000 runs/month [V][DL-1]', checks: [{ of: 'any', max: 'P30D', unverified: true }] },
  { option: 'Database job queue (pg-boss)', delay_primitive: 'Deferred jobs', early_exit: 'Delete job / guard at send', limits: 'Needs a worker process', free_tier: 'Self-hosted [V][RT-6]', checks: [] },
];

export const PROVIDER_ESCAPING = [
  { provider: 'Amazon SES', syntax: 'Handlebars', escapes_by_default: false, evidence: '[V][DL-6]', action: 'the sending code must escape every variable in sending_code_must_escape' },
  { provider: 'SendGrid', syntax: 'Handlebars', escapes_by_default: true, evidence: '[V][EM-25]', action: 'none — do not escape twice' },
  { provider: 'Postmark', syntax: 'Mustachio', escapes_by_default: true, evidence: '[V][DL-8]', action: 'none — do not escape twice; whether Mustachio accepts these Handlebars templates unchanged is not recorded [U]' },
];
const ESCAPING_NOTE = 'Depends on the delivery provider (PRD §14.4): Amazon SES does not escape [V][DL-6], so the sending code must HTML-escape every variable listed in sending_code_must_escape; SendGrid Handlebars escapes by default [V][EM-25] and Postmark (Mustachio) escapes by default [V][DL-8], so values must not be escaped twice there. Any other provider: not recorded [U] — escape in the sending code unless its reference says the provider does.';
const EMIT_POINTS = 'order creation handler, checkout step, webhook from the commerce backend';

/** Where a storefront would emit an event, in the generic terms of PRD §21.3. */
function emitPoint(event) {
  if (event === 'order.placed') return 'order creation handler';
  if (event.startsWith('checkout.')) return 'checkout step';
  if (/^(order|payment|fulfillment|refund|invoice|inventory)\./.test(event)) return 'webhook from the commerce backend';
  return `integrator to choose the emit point (PRD §21.3 names: ${EMIT_POINTS})`;
}

function setPath(obj, dotted, value) {
  const parts = String(dotted).split('.');
  if (parts.some((p) => p === '__proto__' || p === 'constructor' || p === 'prototype')) return;
  let o = obj;
  for (const p of parts.slice(0, -1)) o = (o[p] !== null && typeof o[p] === 'object' ? o[p] : (o[p] = {}));
  o[parts.at(-1)] = value;
}

function exampleOf(v) {
  if (v.type !== 'array' || !Array.isArray(v.items)) return v.example ?? null;
  const item = {};
  for (const i of v.items) setPath(item, i.path, i.example ?? null);
  return [item];
}

/**
 * Event contract of one event: a JSON example built from the workflow's variable examples. It carries the variables
 * the workflow declares with `source: "event"` under the event's subject, and the fields an exit or branch condition
 * matches on. Profile, store and computed values are not carried: the sending code loads them at send time.
 */
export function eventContract(workflow, event, roles) {
  const vars = workflow.variables ?? [];
  const subject = event.split('.')[0];
  const data = {};
  for (const v of vars) if (v.source === 'event' && v.path.startsWith(`${subject}.`)) setPath(data, v.path, exampleOf(v));
  const conditions = [workflow.guard, ...(workflow.exit_conditions ?? []).map((x) => x.when), ...(workflow.steps ?? []).flatMap((s) => (s.cases ?? []).map((c) => c.when))];
  const matched = [];
  for (const node of eventOccurredNodes(conditions)) {
    if (node.event !== event) continue;
    for (const [field, value] of Object.entries(node.match ?? {})) {
      const ref = typeof value === 'string' && value.startsWith('$') ? vars.find((x) => x.path === value.slice(1)) : null;
      setPath(data, field, vars.find((x) => x.path === field)?.example ?? ref?.example ?? (ref || typeof value === 'object' ? null : value));
      matched.push(`${field} (matched against ${typeof value === 'string' ? value : JSON.stringify(value)})`);
    }
  }
  const d = workflow.trigger.derivation;
  const derived = roles.includes('trigger') && Boolean(d);
  return {
    payload_shape: 'emailkit/event-contract/1 — { event, occurred_at (RFC 3339, UTC), data }. The layout is this toolkit\'s own; the names inside `data` are the canonical variable paths.',
    emitted_by: derived ? 'runtime (derived)' : 'storefront',
    emit_point: derived ? `not emitted by the storefront: the runtime derives it — on ${d.from}, wait ${d.window} and continue only if no ${d.absent} has arrived` : emitPoint(event),
    ...(roles.includes('trigger') || roles.includes('derivation_from') ? { dedupe_key: workflow.entry?.dedupe_key ?? null } : {}),
    ...(matched.length ? { match_fields: matched } : {}),
    example: { event, occurred_at: '2026-11-11T10:02:00Z', data },
    loaded_at_send: vars.filter((v) => v.source !== 'event').map((v) => v.path).sort(),
    note: 'The event carries identifiers and the values only the event knows. Variables in `loaded_at_send` are read by the sending code immediately before each send (guard at send), not copied into the event.',
  };
}

/** Each option of PRD §21.3 against this workflow: which stated limits its longest delay, duration or step count exceeds. */
export function assessRuntimes(workflow) {
  const f = waitFacts(workflow);
  const steps = (workflow.steps ?? []).length;
  return RUNTIME_OPTIONS.map((o) => {
    const exceeded = [];
    for (const c of o.checks) {
      const stated = `"${c.stated ?? o.limits}"`;
      if (c.of === 'steps') { if (steps > c.max) exceeded.push(`${steps} steps exceed ${stated}`); continue; }
      const max = parseDuration(c.max).seconds;
      if ((c.of === 'wait' || c.of === 'any') && f.longest && f.longest.seconds > max) exceeded.push(`${f.longest.label} (${f.longest.duration}) exceeds ${stated}`);
      if ((c.of === 'total' || c.of === 'any') && f.total.seconds > max) exceeded.push(`total duration ${f.total.text} exceeds ${stated}`);
    }
    return { option: o.option, exceeded, unverified: o.checks.some((c) => c.unverified) };
  });
}

function runtimeNote(workflow) {
  const f = waitFacts(workflow);
  const verdict = Object.fromEntries(assessRuntimes(workflow).map((a) => [a.option, a]));
  const cell = (o) => {
    const a = verdict[o.option];
    if (a.exceeded.length) return `exceeded — ${a.exceeded.join('; ')}`;
    return o.checks.length ? `within the stated limit${a.unverified ? ' (the limit itself is [U])' : ''}` : 'no duration limit stated';
  };
  return `Runtime recommendation (PRD §21.3). This workflow: longest single delay ${f.longest ? `${f.longest.duration} (${f.longest.label})` : 'none'}; total duration ${f.total.text} (${f.total.basis}). Options marked "exceeded" are ruled out on their stated limits; choose among the others by the hosting already in use:\n\n${nested([
    '| Runtime option | Delay primitive | Early exit | Limits relevant here | Free tier (as published) | This workflow |',
    '|---|---|---|---|---|---|',
    ...RUNTIME_OPTIONS.map((o) => `| ${o.option} | ${o.delay_primitive} | ${o.early_exit} | ${o.limits} | ${o.free_tier} | ${cell(o)} |`),
  ])}`;
}

function interpreterNote(workflow) {
  const d = workflow.trigger.derivation;
  const key = workflow.error_handling?.idempotency_key ?? null;
  const has = (type) => (workflow.steps ?? []).some((s) => s.type === type);
  const lines = [
    '```text',
    ...(d ? [`on event ${d.from} (dedupe by ${workflow.entry.dedupe_key}):`, `    durable_sleep(${d.window})`, `    if occurred(${d.absent}): stop                      # otherwise this is ${workflow.trigger.event}`] : [`on event ${workflow.trigger.event} (dedupe by ${workflow.entry.dedupe_key}):`]),
    `    for each step in workflow.steps, from ${workflow.start_at}:`,
    ...(has('wait') ? ['        wait:        durable_sleep(step.duration)'] : []),
    '        send_email:  state = load(exit_conditions, consent, suppression, frequency, send_window)',
    '                     if not guard(state): exit("guard_failed")',
    '                     send(template = step.email_id, data = resolve(variables),',
    `                          idempotency_key = ${key ? `"${key}"` : '<not declared in error_handling — integrator to supply>'})`,
    ...(has('branch') ? ['        branch:      goto first case whose condition holds, else default'] : []),
    '        exit:        exit(step.outcome)',
    '```',
  ];
  const guard = [
    `1. the workflow's guard ${code(workflow.guard ?? null)} and exit conditions ${(workflow.exit_conditions ?? []).length ? workflow.exit_conditions.map((x) => code(x.id)).join(', ') : 'none'};`,
    `2. the recipient's consent state for the legal class ${code(workflow.legal_class)};`,
    `3. suppression ${code(workflow.suppression ?? null)} (unsubscribed, bounced, complained);`,
    `4. the frequency cap ${code(workflow.frequency ?? null)} and send window ${code(workflow.send_window ?? null)}, where declared.`,
  ];
  return `Reference interpreter outline (PRD §11.5, P3 shape; runtime-neutral pseudocode, not code to run as written):\n\n${nested(lines)}\n\n${nested([
    'Guard at send (mandatory, PRD §11.5; the PRD\'s own analysis [R]): immediately before each send the runtime re-evaluates',
    ...guard,
    'If any check fails the step is skipped and the run exits with a recorded reason. Cancel-on-event is an optimisation on top and is not sufficient alone.',
    `Idempotency key for every send: ${key ? code(key) : UNMAPPED}. Failure handling: ${code(workflow.error_handling ?? null)}.`,
  ])}`;
}

function emit(workflow, ctx) {
  const storefront = ctx.mapping.events.filter((e) => e.contract?.emitted_by === 'storefront');
  const escape = new Map();
  for (const e of (ctx.emails ?? []).filter((x) => x.result.ok)) {
    for (const o of e.result.html_outputs ?? []) if (o.context !== 'url' && !o.escaped) escape.set(o.registryPath, true);
  }
  const mustEscape = [...escape.keys()].sort();
  return {
    files: [],
    build_notes: [
      'Execution pattern P3 (PRD §11.5): the delivery provider only sends. A durable function runtime, run by the integrator, provides the timer, the state check and the send; no model is involved.',
      `Integration work — the storefront emits these events to the runtime: ${storefront.map((e) => `${code(e.canonical)} at the ${e.contract.emit_point}`).join('; ') || 'none'}. The event contract (JSON example, emit point, dedupe key) is in event-mapping.json → workflows.${workflow.workflow_id}.events[].contract.`,
      runtimeNote(workflow),
      interpreterNote(workflow),
      `Templates are Handlebars with the canonical variable paths (PRD §14.4). Variables the sending code must HTML-escape when the provider does not: ${mustEscape.join(', ') || 'none'}. ${ESCAPING_NOTE}`,
    ],
  };
}

const base = makeAdapter({
  name: 'custom-storefront',
  label: 'Custom or headless storefront with a delivery-only API',
  syntax: 'handlebars',
  events_platform: null,
  // Provided by the P3 runtime the integrator runs (PRD §11.5), not by the delivery provider.
  step_types: { wait: 'yes', send_email: 'yes', branch: 'yes', exit: 'yes' },
  max_delay: null,
  workflow_api: null,
  escapes_by_default: 'unknown',
  escaping_note: ESCAPING_NOTE,
  prd_names: {},
  sources: ['DL-1', 'DL-6', 'DL-8', 'EM-25', 'RT-1', 'RT-2', 'RT-3', 'RT-4', 'RT-5', 'RT-6', 'PRD §11.5', 'PRD §11.6', 'PRD §14.4', 'PRD §21.2', 'PRD §21.3'],
  workarounds: {
    wait_cap: null,
    business_days: 'The interpreter computes the wake-up instant from the business calendar in the profile (PRD §18.4) and sleeps until then; the canonical workflow is not altered.',
    branch: null,
    trigger: null,
    exit_condition: 'Evaluate the condition as a guard immediately before each send (PRD §11.5, guard at send; PRD §11.6 "Delivery-only API: Guard at send").',
    template_construct: 'Change the content through the email-copywriter skill, or render this construct in the sending code; an approximation is not emitted.',
  },
  emit,
});

export default {
  ...base,

  capabilities() {
    return { ...base.capabilities(), execution_pattern: 'P3', runtime_options: RUNTIME_OPTIONS.map(({ checks, ...o }) => o), provider_escaping: PROVIDER_ESCAPING };
  },

  /** Every event is custom here: the storefront emits it (integration work, reported in the mapping, not as a gap). */
  check(workflow, ctx = {}) {
    const gaps = base.check(workflow, ctx).filter((g) => g.feature !== 'trigger_availability');
    const exceeded = assessRuntimes(workflow).filter((a) => a.exceeded.length);
    if (exceeded.length) {
      const within = assessRuntimes(workflow).filter((a) => !a.exceeded.length).map((a) => a.option);
      gaps.push({
        feature: 'runtime_limit',
        detail: `Runtime options of PRD §21.3 whose stated limits this workflow exceeds: ${exceeded.map((a) => `${a.option} — ${a.exceeded.join('; ')}${a.unverified ? ' [U]' : ''}`).join(' | ')}.`,
        workaround: `Choose a runtime option whose stated limits the workflow stays within: ${within.join(', ')} (PRD §21.3). Limits of paid plans are not recorded [U].`,
      });
    }
    return gaps;
  },

  mapEvents(workflow, ctx = {}) {
    const m = base.mapEvents(workflow, ctx);
    return {
      ...m,
      events: m.events.map((e) => {
        const contract = eventContract(workflow, e.canonical, e.roles);
        return {
          ...e, availability: 'custom', platform_name: e.canonical, evidence: 'PRD §21.3 (event contract)',
          origin: contract.emitted_by === 'storefront' ? 'storefront' : 'runtime',
          integration_work: contract.emitted_by === 'storefront' ? `The storefront emits ${e.canonical} to the runtime (PRD §21.2).` : `The runtime derives ${e.canonical}; the storefront does not emit it.`,
          contract,
        };
      }),
      variables: m.variables.map((v) => (v.status === UNMAPPED ? { ...v, status: 'canonical path kept — PRD §14.4 (Handlebars); the sending code supplies the data under this name' } : v)),
    };
  },
};

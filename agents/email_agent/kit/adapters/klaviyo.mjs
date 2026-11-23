// Klaviyo adapter. Every value below is one the PRD records; where the PRD is silent the value is null/'unknown'.
//
//   value                                   source
//   workflow API  POST /api/flows (draft)   PRD §21.2 [V][KL-5] — endpoint and "creates a draft (100 per day)" only
//   template API  POST /api/templates       PRD §21.2 [V][KL-7] — endpoint and "HTML" only
//   events        native Shopify/WooCommerce integrations; POST /api/events for custom storefronts — PRD §21.2 [V][KL-9]
//   template syntax  Django-style            PRD §14.4; engine escapes by default [V][SEC-2]; whether Klaviyo keeps that
//                                            default is undocumented [U] → adversarial test send on the checklist
//   customer.first_name → first_name        PRD §14.4 (the only variable name the PRD records)
//   delays and conditions: yes; stop on purchase: "filter or exit condition" — kit/catalogue/capabilities.json (PRD §11.5)
//   maximum delay                           not recorded → null
//   metric (event) names                    not recorded: kit/catalogue/events.json has no Klaviyo column → unmapped
//   event availability                      events originate from the store's commerce platform through its native
//                                           integration [V][KL-9], so availability and source are read from the catalogue
//                                           column of the profile's platform.commerce value (shopify, woocommerce) and the
//                                           mapping says `origin: "<commerce platform> integration"`; any other commerce
//                                           platform has no recorded integration and keeps the catalogue default
//
// NOT recorded anywhere in the PRD: the request body of either endpoint. The payload files therefore use one stated
// envelope of this toolkit and say so in `payload_shape`; the `body` is the canonical data, not a Klaviyo request.
import { makeAdapter, jsonFile, UNMAPPED } from './shared.mjs';

export const PAYLOAD_STATUS = 'draft [U]';
const SHAPE_NOTE = 'The PRD records only the endpoint, not its request body. `body` is canonical data in this toolkit\'s own layout and is NOT a verified Klaviyo request: map it to the current API reference before any call. Nothing in this toolkit sends it.';
const FLOW_SHAPE = `emailkit/klaviyo-flow-draft/1 — request body shape unverified [U]. ${SHAPE_NOTE}`;
const TEMPLATE_SHAPE = `emailkit/klaviyo-template-draft/1 — request body shape unverified [U]. ${SHAPE_NOTE}`;
const BODY_SHAPE_UNRESOLVED = 'Request body shape of the endpoint: not recorded in the PRD [U]; verify against the API reference.';
/** Canonical workflow sections the flow body does not carry; the build guide lists their values. */
const NOT_IN_BODY = ['audience', 'suppression', 'frequency', 'send_window', 'priority', 'mutually_exclusive_with', 'max_duration', 'error_handling'];

const API = {
  flows: { method: 'POST', path: '/api/flows', evidence: '[V][KL-5]', note: 'creates a draft flow; 100 per day' },
  templates: { method: 'POST', path: '/api/templates', evidence: '[V][KL-7]', note: 'HTML template' },
};

function emit(workflow, ctx) {
  const files = [];
  const ok = (ctx.emails ?? []).filter((e) => e.result.ok);
  const templateRef = (emailId) => ok.filter((e) => e.email_id === emailId).map((e) => `payloads/templates/${e.email_id}.${e.lang}.json`);
  const unmappedEvents = ctx.mapping.events.filter((e) => e.platform_name === UNMAPPED).map((e) => e.canonical);
  const unmappedVars = ctx.mapping.variables.filter((v) => v.status === UNMAPPED).map((v) => v.canonical);
  const unresolved = [
    BODY_SHAPE_UNRESOLVED,
    ...unmappedEvents.map((e) => `Klaviyo metric name for event ${e}: ${UNMAPPED}.`),
    ...(unmappedVars.length ? [`Klaviyo variable names (${UNMAPPED}): ${unmappedVars.join(', ')}.`] : []),
    ...ctx.gaps.filter((g) => g.workaround === null).map((g) => `${g.feature}: ${g.detail}`),
  ];
  const notExpressed = [
    ...NOT_IN_BODY.filter((k) => workflow[k] !== undefined).map((k) => `${k}: canonical value is in build-guide.md, not in body`),
    ...ctx.gaps.map((g) => `${g.feature}: ${g.detail}`),
  ];
  files.push({
    path: `payloads/flows/${workflow.workflow_id}.json`,
    content: jsonFile({
      payload_shape: FLOW_SHAPE, status: PAYLOAD_STATUS, endpoint: API.flows, unresolved, not_expressed: notExpressed,
      body: {
        workflow_id: workflow.workflow_id, name: workflow.name, status: 'draft', legal_class: workflow.legal_class,
        trigger: { event: workflow.trigger.event, metric_name: ctx.mapping.events.find((e) => e.canonical === workflow.trigger.event)?.platform_name ?? UNMAPPED, ...(workflow.trigger.derivation ? { derivation: workflow.trigger.derivation } : {}) },
        entry: workflow.entry, guard: workflow.guard ?? null, exit_conditions: workflow.exit_conditions ?? [], consent: workflow.consent,
        start_at: workflow.start_at,
        steps: (workflow.steps ?? []).map((s) => (s.type === 'send_email' ? { ...s, templates: templateRef(s.email_id) } : s)),
      },
    }),
  });
  for (const e of ok) {
    files.push({
      path: `payloads/templates/${e.email_id}.${e.lang}.json`,
      content: jsonFile({
        payload_shape: TEMPLATE_SHAPE, status: PAYLOAD_STATUS, endpoint: API.templates,
        unresolved: [BODY_SHAPE_UNRESOLVED, 'Whether Klaviyo keeps the Django default of escaping output: undocumented [U]; confirm with the adversarial-data test send on the go-live checklist.'],
        not_expressed: (e.result.contracts ?? []).map((c) => `data contract: ${JSON.stringify(c)}`),
        body: {
          name: `${e.email_id}.${e.lang}`, email_id: e.email_id, lang: e.lang, workflow_id: workflow.workflow_id,
          subject: e.result.subject, preview_text: e.result.preview_text, html: e.result.html, text: e.result.text,
        },
      }),
    });
  }
  return {
    files,
    build_notes: [
      `Draft payload: payloads/flows/${workflow.workflow_id}.json for ${API.flows.method} ${API.flows.path} ${API.flows.evidence}. Its body shape is unverified [U]; use it as data for the build, or map it to the API reference before an operator-approved push.`,
      `Template payloads for ${API.templates.method} ${API.templates.path} ${API.templates.evidence}: ${ok.map((e) => `payloads/templates/${e.email_id}.${e.lang}.json`).join(', ') || 'none'}.`,
      'Events reach Klaviyo through its native Shopify/WooCommerce integrations, or POST /api/events for a custom storefront [V][KL-9]; the metric names are not recorded and are listed as unmapped in event-mapping.json.',
    ],
  };
}

export default makeAdapter({
  name: 'klaviyo',
  label: 'Klaviyo (ESP flow engine)',
  syntax: 'klaviyo-django',
  events_platform: null,
  event_source: 'commerce_platform',
  event_source_platforms: ['shopify', 'woocommerce'],
  event_source_evidence: '[V][KL-9]',
  step_types: { wait: 'yes', send_email: 'yes', branch: 'yes', exit: 'yes' },
  max_delay: null,
  workflow_api: API,
  escapes_by_default: true,
  escaping_note: 'Django-style engines escape output by default [V][SEC-2]; whether Klaviyo keeps that default is undocumented [U] — the go-live checklist carries an adversarial-data test send.',
  prd_names: { 'customer.first_name': { name: 'first_name', evidence: '§14.4' } },
  sources: ['KL-5', 'KL-7', 'KL-9', 'SEC-2', 'PRD §11.5', 'PRD §14.4', 'PRD §21.2'],
  workarounds: {
    wait_cap: null,
    business_days: 'Convert the delay to elapsed time when configuring the flow and record the conversion in the build guide; the canonical workflow is not altered.',
    branch: null,
    trigger: 'Confirm which metric the store\'s native Shopify/WooCommerce integration records for this event, or send it with POST /api/events from a custom storefront [V][KL-9]; the metric name is for the integrator to supply.',
    exit_condition: 'Express it as a flow filter or exit condition (kit/catalogue/capabilities.json, klaviyo: "filter or exit condition"); the exact setting is not recorded [U].',
    template_construct: 'Change the content through the email-copywriter skill, or render this construct in the sending code; an approximation is not emitted.',
  },
  emit,
});

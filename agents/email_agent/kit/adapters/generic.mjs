// Generic adapter: the package produced when no adapter exists for the target (blueprint, integration-handoff failure
// recovery; acceptance test IH-7). Templates stay in the neutral placeholder syntax, nothing is known about the target,
// and every platform name is left for the integrator.
//
// Source of each value: kit/catalogue/capabilities.json → targets.generic (everything "unknown"; stop_on_purchase
// "guard at send"). The neutral syntax does not escape by itself: PRD §14.4 defines neutral output as escaped by the
// renderer, so the sending code must escape (the handoff lists the variables).
import { makeAdapter } from './shared.mjs';

export default makeAdapter({
  name: 'generic',
  label: 'Generic (no adapter)',
  fallback: false,
  syntax: 'neutral',
  events_platform: null,
  step_types: { wait: 'unknown', send_email: 'unknown', branch: 'unknown', exit: 'unknown' },
  max_delay: null,
  workflow_api: null,
  escapes_by_default: false,
  escaping_note: 'Templates are in the neutral syntax (PRD §14.4): every output must be HTML-escaped by whatever renders them, except values used as a whole URL.',
  prd_names: {},
  sources: ['PRD §14.4', 'PRD §18.10', 'PRD §21.4'],
  workarounds: {
    wait_cap: null,
    business_days: 'Convert the delay to elapsed time when configuring the target and record the conversion in the build guide; the canonical workflow is not altered.',
    branch: null,
    trigger: 'Treat the event as custom (PRD §11.4): confirm that the target receives it, or have the storefront emit it; the name on the target is for the integrator to supply.',
    exit_condition: 'Evaluate the condition as a guard immediately before each send (kit/catalogue/capabilities.json, generic: "guard at send").',
    template_construct: 'Change the content through the email-copywriter skill, or render this construct in the sending code; an approximation is not emitted.',
  },
  emit: () => ({ files: [], build_notes: ['No API payload: the target has no adapter, so this workflow is built by hand from the canonical values in this section.'] }),
});

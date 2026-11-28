/** Minimal v2 bundles for tests (not a test file). */
import { EMAIL_TRIGGER_PROFILES } from "../../apps/admin/app/features/email-marketing/email-runtime-profile";

const footer =
  '<p>{{ store.postal_address }}</p><a href="{{ unsubscribe_url | url }}">U</a><a href="{{ preferences_url | url }}">P</a>';
export function v2Bundle(event: string, overrides: Record<string, unknown> = {}, html = "<p>Hi</p>") {
  const scope = EMAIL_TRIGGER_PROFILES[event].scope;
  const derivation =
    event === "customer.inactive"
      ? { inactive_days: 90 }
      : event === "customer.unengaged"
        ? { unengaged_days: 120 }
        : undefined;
  return {
    schema: "agency-email-bundle/v1",
    workflows: [
      {
        schema: "urn:emailkit:workflow",
        schema_version: "1-0-0",
        status: "validated",
        workflow_id: "wf",
        trigger: { event, ...(derivation ? { derivation } : {}) },
        legal_class: "commercial",
        guard: { all: [{ fact: "consent.marketing_email", op: "eq", value: true }] },
        entry: { dedupe_key: `${scope}.id`, reentry: { policy: "once_per_subject", scope: "subject" } },
        variables: [
          { path: `${scope}.id`, required: true },
          { path: "store.postal_address", required: true },
          { path: "unsubscribe_url", required: true },
          { path: "preferences_url", required: true },
          ...(EMAIL_TRIGGER_PROFILES[event].lineItems
            ? [{ path: `${scope}.line_items`, type: "array", required: true }, { path: `${scope}.total_price` }]
            : []),
        ],
        error_handling: {
          missing_required_variable: "skip_send_and_exit",
          send_failure: { retry: { max_attempts: 3, backoff: "exponential", initial: "PT1M" }, then: "exit" },
          late_wake: { max_lateness: "PT6H", then: "exit" },
          idempotency_key: `{workflow_id}:{step_id}:{${scope}.id}`,
        },
        start_at: "send",
        steps: [
          { id: "send", type: "send_email", email_id: "e", next: "end" },
          { id: "end", type: "exit" },
        ],
        ...overrides,
      },
    ],
    emails: { e: { subject: "Hello", html: html + footer, text: "Hello" } },
  };
}

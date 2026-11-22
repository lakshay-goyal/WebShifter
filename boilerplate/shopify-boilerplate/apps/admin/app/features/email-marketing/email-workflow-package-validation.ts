/** Validate the supported static email package and safely render customer template values. */
import type { EmailSenderAndDeliverySettings } from "./email-sender-and-delivery-settings";
/** Portable emailkit runtime profile. Reject semantics the runner cannot honour. */
export type EmailAutomationWorkflowStep = {
  id: string;
  type: "wait" | "send_email" | "exit";
  next?: string;
  duration?: string;
  email_id?: string;
  calendar?: string;
};
export type EmailAutomationWorkflowDefinition = {
  schema: string;
  schema_version: string;
  status: string;
  workflow_id: string;
  enabled?: boolean;
  trigger: {
    event: string;
    derivation?: unknown;
    offset?: string;
    at_local_time?: string;
  };
  legal_class: "commercial" | "transactional";
  start_at: string;
  steps: EmailAutomationWorkflowStep[];
  max_duration?: string;
  priority?: number;
  mutually_exclusive_with?: string[];
  variables?: {
    path: string;
    required?: boolean;
    fallback?: string;
    type?: string;
  }[];
  guard?: { all?: { fact: string; op: string; value: boolean }[] };
  suppression?: { states?: string[] };
  audience?: { segment?: unknown };
  entry?: {
    filter?: unknown;
    dedupe_key?: string;
    reentry?: { policy?: string; scope?: string; min_interval?: string };
  };
  exit_conditions?: unknown[];
  send_window?: unknown;
  frequency?: {
    respect_global_cap?: boolean;
    min_gap_between_marketing_emails?: string;
  };
  error_handling?: {
    missing_required_variable?: string;
    send_failure?: {
      retry?: { max_attempts?: number; backoff?: string; initial?: string };
      then?: string;
    };
    late_wake?: { max_lateness?: string; then?: string };
    idempotency_key?: string;
  };
};
export type EmailAutomationRuntimePackage = {
  schema: "agency-email-bundle/v1";
  delivery?: EmailSenderAndDeliverySettings;
  workflows: EmailAutomationWorkflowDefinition[];
  emails: Record<string, { subject: string; html: string; text: string }>;
};
export const SUPPORTED_EMAIL_AUTOMATION_EVENTS = [
  "customer.login",
  "customer.created",
  "customer.subscribed",
  "cart.abandoned",
  "checkout.abandoned",
  "order.placed",
];
export const EMAIL_RECOVERY_AUTOMATION_EVENTS = [
  "cart.abandoned",
  "checkout.abandoned",
];
const id = /^[a-zA-Z0-9_-]{1,100}$/;
const path = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/;
const forbidden = new Set(["__proto__", "constructor", "prototype"]);
const placeholder =
  /{{\s*([a-zA-Z_][a-zA-Z0-9_.]*)(?:\s*\|\s*(?:default:\s*"([^"]*)"|(url)))?\s*}}/g;
function isPlainEmailPackageObject(
  value: unknown,
): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function serializeEmailPackageForFingerprint(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
}
export function isSafeEmailTemplateVariablePath(value: string): boolean {
  return (
    path.test(value) && !value.split(".").some((part) => forbidden.has(part))
  );
}
export function validateEmailAutomationRuntimePackage(
  input: unknown,
): EmailAutomationRuntimePackage {
  if (
    !isPlainEmailPackageObject(input) ||
    input.schema !== "agency-email-bundle/v1" ||
    !Array.isArray(input.workflows) ||
    !isPlainEmailPackageObject(input.emails)
  )
    throw new Error("Invalid email bundle");
  const bundle = input as EmailAutomationRuntimePackage;
  if (
    !bundle.workflows.length ||
    bundle.workflows.length > 30 ||
    Object.keys(bundle.emails).length > 100
  )
    throw new Error("Bundle size is unsupported");
  const workflowIds = new Set<string>();
  for (const workflow of bundle.workflows) {
    if (
      !isPlainEmailPackageObject(workflow) ||
      workflow.schema !== "urn:emailkit:workflow" ||
      workflow.schema_version !== "1-0-0" ||
      workflow.status !== "validated" ||
      typeof workflow.workflow_id !== "string" ||
      !id.test(workflow.workflow_id) ||
      workflowIds.has(workflow.workflow_id) ||
      !SUPPORTED_EMAIL_AUTOMATION_EVENTS.includes(workflow.trigger?.event) ||
      workflow.trigger?.derivation ||
      workflow.trigger?.offset ||
      workflow.trigger?.at_local_time ||
      workflow.priority !== undefined ||
      workflow.mutually_exclusive_with?.length ||
      workflow.entry?.reentry?.min_interval ||
      !["commercial", "transactional"].includes(workflow.legal_class) ||
      !Array.isArray(workflow.steps) ||
      !workflow.steps.length ||
      workflow.steps.length > 30 ||
      workflow.audience?.segment ||
      workflow.send_window ||
      workflow.frequency?.respect_global_cap ||
      workflow.frequency?.min_gap_between_marketing_emails
    ) {
      throw new Error(
        `Unsupported workflow ${workflow?.workflow_id || "(missing id)"}. Use the documented runtime profile.`,
      );
    }
    if (workflow.enabled !== undefined && typeof workflow.enabled !== "boolean")
      throw new Error("Invalid workflow enabled flag");
    workflowIds.add(workflow.workflow_id);
    const scope = workflow.trigger.event.split(".")[0];
    if (
      workflow.max_duration &&
      !parseEmailSequenceDelayInMilliseconds(workflow.max_duration)
    )
      throw new Error("Unsupported maximum duration");
    if (
      workflow.entry?.filter &&
      serializeEmailPackageForFingerprint(workflow.entry.filter) !==
        serializeEmailPackageForFingerprint({
          all: [{ fact: `${scope}.line_items_count`, op: "gt", value: 0 }],
        })
    )
      throw new Error("Unsupported entry filter");
    if (
      workflow.entry?.filter &&
      !EMAIL_RECOVERY_AUTOMATION_EVENTS.includes(workflow.trigger.event)
    )
      throw new Error("Entry filter is only supported for recovery");
    for (const condition of workflow.exit_conditions || []) {
      const exit = condition as { when?: unknown };
      const expected = {
        event_occurred: {
          event: "order.placed",
          since: "trigger_time",
          match: { "customer.id": "$customer.id" },
        },
      };
      if (
        !EMAIL_RECOVERY_AUTOMATION_EVENTS.includes(workflow.trigger.event) ||
        serializeEmailPackageForFingerprint(exit.when) !==
          serializeEmailPackageForFingerprint(expected)
      )
        throw new Error("Unsupported exit condition");
    }
    const handling = workflow.error_handling;
    if (
      handling &&
      (handling.missing_required_variable !== "skip_send_and_exit" ||
        handling.send_failure?.retry?.max_attempts !== 3 ||
        handling.send_failure.retry.backoff !== "exponential" ||
        handling.send_failure.retry.initial !== "PT1M" ||
        handling.send_failure.then !== "exit" ||
        (handling.late_wake &&
          (handling.late_wake.max_lateness !== "PT6H" ||
            handling.late_wake.then !== "exit")) ||
        handling.idempotency_key !== `{workflow_id}:{step_id}:{${scope}.id}`)
    )
      throw new Error("Unsupported error handling");
    if (
      EMAIL_RECOVERY_AUTOMATION_EVENTS.includes(workflow.trigger.event) &&
      workflow.legal_class !== "commercial"
    )
      throw new Error("Recovery emails must be commercial");
    const guards = workflow.guard?.all;
    if (
      (workflow.guard &&
        (!Array.isArray(guards) ||
          Object.keys(workflow.guard).some((key) => key !== "all"))) ||
      guards?.some(
        (condition) =>
          !condition ||
          condition.op !== "eq" ||
          ![
            "consent.marketing_email:true",
            "recipient.suppressed:false",
          ].includes(`${condition.fact}:${condition.value}`),
      )
    )
      throw new Error("Unsupported guard");
    if (
      workflow.legal_class === "transactional" &&
      guards?.some((condition) => condition.fact === "consent.marketing_email")
    )
      throw new Error("Transactional consent guard is unsupported");
    if (
      workflow.legal_class === "commercial" &&
      !guards?.some(
        (condition) =>
          condition.fact === "consent.marketing_email" &&
          condition.value === true,
      )
    )
      throw new Error("Missing consent guard");
    if (
      workflow.suppression?.states &&
      (!Array.isArray(workflow.suppression.states) ||
        workflow.suppression.states.some(
          (state) => !["unsubscribed", "bounced", "complained"].includes(state),
        ))
    )
      throw new Error("Unsupported suppression state");
    if (
      workflow.legal_class === "transactional" &&
      workflow.suppression?.states?.includes("unsubscribed")
    )
      throw new Error("Transactional unsubscribe suppression is unsupported");
    const subject = workflow.trigger.event.split(".")[0];
    if (
      workflow.entry?.dedupe_key &&
      workflow.entry.dedupe_key !== `${subject}.id`
    )
      throw new Error("Unsupported dedupe key");
    if (
      workflow.entry?.reentry?.scope &&
      workflow.entry.reentry.scope !== "subject" &&
      !(scope === "customer" && workflow.entry.reentry.scope === "customer")
    )
      throw new Error("Unsupported reentry scope");
    if (
      workflow.entry?.reentry?.policy &&
      workflow.entry.reentry.policy !== "once_per_subject"
    )
      throw new Error("Only once_per_subject reentry is supported");
    const variables = workflow.variables || [];
    if (
      !Array.isArray(variables) ||
      variables.some(
        (v) =>
          !v ||
          typeof v.path !== "string" ||
          !isSafeEmailTemplateVariablePath(v.path) ||
          v.type === "array" ||
          (v.fallback !== undefined && typeof v.fallback !== "string"),
      )
    )
      throw new Error("Only scalar template variables are supported");
    const declared = new Set(variables.map((v) => v.path));
    if (declared.size !== variables.length)
      throw new Error("Duplicate variable");
    const steps = new Map(workflow.steps.map((step) => [step?.id, step]));
    if (steps.size !== workflow.steps.length || !steps.has(workflow.start_at))
      throw new Error("Invalid step graph");
    for (const step of workflow.steps) {
      if (
        !isPlainEmailPackageObject(step) ||
        typeof step.id !== "string" ||
        !id.test(step.id) ||
        !["wait", "send_email", "exit"].includes(step.type) ||
        (step.type !== "exit" && !steps.has(step.next || "")) ||
        (step.type === "exit" && step.next)
      )
        throw new Error("Invalid step");
      if (
        step.type === "wait" &&
        ((step.calendar && step.calendar !== "elapsed") ||
          !parseEmailSequenceDelayInMilliseconds(step.duration || ""))
      )
        throw new Error("Delay must be between one second and 30 days");
      if (step.type === "send_email") {
        if (
          !id.test(step.email_id || "") ||
          !Object.hasOwn(bundle.emails, step.email_id!)
        )
          throw new Error("Missing template");
        const email = bundle.emails[step.email_id!];
        if (
          !isPlainEmailPackageObject(email) ||
          !email.subject ||
          /[\r\n]/.test(email.subject)
        )
          throw new Error("Invalid email subject");
        for (const template of [email.subject, email.html, email.text]) {
          if (
            typeof template !== "string" ||
            !template ||
            template.length > 500_000 ||
            /{%/.test(template) ||
            template.replace(placeholder, "").includes("{{")
          )
            throw new Error("Unsupported template syntax");
          for (const match of template.matchAll(placeholder))
            if (!declared.has(match[1]))
              throw new Error(`Undeclared variable ${match[1]}`);
        }
        if (
          workflow.legal_class === "commercial" &&
          !["unsubscribe_url", "preferences_url", "store.postal_address"].every(
            (v) =>
              [...email.html.matchAll(placeholder)].some(
                (match) => match[1] === v,
              ) && declared.has(v),
          )
        )
          throw new Error(
            "Commercial templates require unsubscribe, preferences and postal address variables",
          );
      }
    }
    // Every node must be reachable exactly once and terminate, so dedupe cannot hide a loop.
    const seen = new Set<string>();
    let current: EmailAutomationWorkflowStep | undefined = steps.get(
      workflow.start_at,
    );
    while (current) {
      if (seen.has(current.id)) throw new Error("Workflow contains a cycle");
      seen.add(current.id);
      current = current.type === "exit" ? undefined : steps.get(current.next!);
    }
    if (seen.size !== steps.size)
      throw new Error("Workflow contains unreachable steps");
  }
  return bundle;
}
export function parseEmailSequenceDelayInMilliseconds(
  duration: string,
): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
    duration,
  );
  const result = match
    ? (Number(match[1] || 0) * 86400 +
        Number(match[2] || 0) * 3600 +
        Number(match[3] || 0) * 60 +
        Number(match[4] || 0)) *
      1000
    : 0;
  return Number.isSafeInteger(result) &&
    result >= 1000 &&
    result <= 30 * 86400_000
    ? result
    : 0;
}
export function renderEmailTemplateWithCustomerValues(
  template: string,
  values: Record<string, string>,
  html: boolean,
): string {
  const output = template.replace(
    placeholder,
    (_all, key: string, fallback?: string, url?: string) => {
      const value =
        (Object.hasOwn(values, key) ? values[key] : "") || fallback || "";
      if (!value && fallback === undefined)
        throw new Error(`Missing variable ${key}`);
      if (url && value && !/^https:\/\//i.test(value))
        throw new Error(`Unsafe URL ${key}`);
      return html
        ? value.replace(
            /[&<>"']/g,
            (char) =>
              ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
              })[char] || char,
          )
        : value;
    },
  );
  if (output.includes("{{") || output.includes("{%"))
    throw new Error("Unresolved template token");
  return output;
}

export function parseEmailRecoveryInactivityInMilliseconds(
  value = "3600",
): number {
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 2592000)
    throw new Error("Abandonment inactivity must be 1 to 2592000 seconds");
  return seconds * 1000;
}

/** Validate the supported static email package and safely render customer template values. */
import type { EmailSenderAndDeliverySettings } from "./email-sender-and-delivery-settings";
import {
  EMAIL_ALLOWED_GUARDS,
  EMAIL_BUNDLE_META_RUNTIME_PROFILES,
  EMAIL_COMMERCIAL_FOOTER_VARIABLES,
  EMAIL_DERIVATION_DESCRIPTIVE_KEYS,
  EMAIL_ORDER_EXIT_CONDITION,
  EMAIL_REQUIRED_ERROR_HANDLING,
  EMAIL_RUNTIME_LIMITS,
  EMAIL_SUPPRESSION_STATES,
  EMAIL_TRIGGER_PROFILES,
  type EmailTriggerProfile,
} from "./email-runtime-profile";
import {
  EMAIL_RUNTIME_OUTPUT_PATTERN,
  listEmailRuntimeTemplateReferences,
  renderEmailRuntimeTemplate,
  type EmailRuntimeValues,
} from "./email-runtime-template-renderer";
/** Runtime profile email/2 (contracts/agency/email/runtime-profile.v2.json). Reject semantics the runner cannot honour. */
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
export type EmailAutomationBundleMeta = {
  tenant?: string;
  package_revision?: string;
  agent?: { name?: string; version?: string };
  generated_at?: string;
  runtime_profile?: string;
};
export type EmailAutomationRuntimePackage = {
  schema: "agency-email-bundle/v1";
  meta?: EmailAutomationBundleMeta;
  delivery?: EmailSenderAndDeliverySettings;
  workflows: EmailAutomationWorkflowDefinition[];
  emails: Record<string, { subject: string; html: string; text: string }>;
};
export const SUPPORTED_EMAIL_AUTOMATION_EVENTS = Object.keys(
  EMAIL_TRIGGER_PROFILES,
);
/** Cart and checkout recovery: snapshot activity cancelled by newer activity. */
export const EMAIL_RECOVERY_AUTOMATION_EVENTS = [
  "cart.abandoned",
  "checkout.abandoned",
];
const id = /^[a-zA-Z0-9_-]{1,100}$/;
const path = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/;
const forbidden = new Set(["__proto__", "constructor", "prototype"]);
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
const optionalString = (value: unknown, max: number) =>
  value === undefined || (typeof value === "string" && value.length <= max);
/** Optional bundle provenance. Unknown keys are ignored; known keys must match the profile. */
export function validateEmailBundleMeta(meta: unknown): void {
  if (meta === undefined) return;
  if (!isPlainEmailPackageObject(meta)) throw new Error("Invalid bundle meta");
  const m = meta as EmailAutomationBundleMeta;
  if (
    !optionalString(m.tenant, 200) ||
    (m.package_revision !== undefined &&
      (typeof m.package_revision !== "string" ||
        !/^sha256:[0-9a-f]{64}$/.test(m.package_revision))) ||
    (m.agent !== undefined &&
      (!isPlainEmailPackageObject(m.agent) ||
        !optionalString(m.agent.name, 100) ||
        !optionalString(m.agent.version, 50))) ||
    (m.generated_at !== undefined &&
      (typeof m.generated_at !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(
          m.generated_at,
        ) ||
        Number.isNaN(Date.parse(m.generated_at)))) ||
    (m.runtime_profile !== undefined &&
      !EMAIL_BUNDLE_META_RUNTIME_PROFILES.includes(m.runtime_profile))
  )
    throw new Error("Invalid bundle meta");
}
function validateEmailTriggerDerivation(
  workflow: EmailAutomationWorkflowDefinition,
  profile: EmailTriggerProfile,
) {
  const derivation = workflow.trigger.derivation as
    | Record<string, unknown>
    | undefined;
  const rule = profile.derivation;
  if (!rule || typeof rule !== "object") {
    if (derivation !== undefined && derivation !== null)
      throw new Error("Unsupported trigger derivation");
    return;
  }
  if (derivation === undefined || derivation === null) {
    if (rule.required) throw new Error("Trigger derivation is required");
    return;
  }
  if (!isPlainEmailPackageObject(derivation))
    throw new Error("Unsupported trigger derivation");
  for (const key of Object.keys(derivation))
    if (
      !EMAIL_DERIVATION_DESCRIPTIVE_KEYS.includes(key) &&
      key !== rule.field
    )
      throw new Error("Unsupported trigger derivation");
  if (rule.required && rule.field) {
    const days = derivation[rule.field];
    if (
      !Number.isInteger(days) ||
      (days as number) < (rule.min ?? 0) ||
      (days as number) > (rule.max ?? 0)
    )
      throw new Error(`${rule.field} must be ${rule.min} to ${rule.max}`);
  }
}
/** Days configured for a derived customer trigger, or 0. */
export function readEmailTriggerDerivationDays(
  workflow: EmailAutomationWorkflowDefinition,
): number {
  const rule = EMAIL_TRIGGER_PROFILES[workflow.trigger.event]?.derivation;
  if (!rule || typeof rule !== "object" || !rule.field) return 0;
  const value = (workflow.trigger.derivation as Record<string, unknown>)?.[
    rule.field
  ];
  return Number.isInteger(value) ? (value as number) : 0;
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
  validateEmailBundleMeta(bundle.meta);
  if (
    !bundle.workflows.length ||
    bundle.workflows.length > EMAIL_RUNTIME_LIMITS.workflows ||
    Object.keys(bundle.emails).length > EMAIL_RUNTIME_LIMITS.emails
  )
    throw new Error("Bundle size is unsupported");
  const workflowIds = new Set<string>();
  for (const workflow of bundle.workflows) {
    const profile = isPlainEmailPackageObject(workflow)
      ? EMAIL_TRIGGER_PROFILES[
          (workflow.trigger as { event?: string } | undefined)?.event || ""
        ]
      : undefined;
    if (
      !isPlainEmailPackageObject(workflow) ||
      !profile ||
      !Object.hasOwn(EMAIL_TRIGGER_PROFILES, workflow.trigger.event) ||
      workflow.schema !== "urn:emailkit:workflow" ||
      workflow.schema_version !== "1-0-0" ||
      workflow.status !== "validated" ||
      typeof workflow.workflow_id !== "string" ||
      !id.test(workflow.workflow_id) ||
      workflowIds.has(workflow.workflow_id) ||
      workflow.trigger?.offset ||
      workflow.trigger?.at_local_time ||
      workflow.priority !== undefined ||
      workflow.mutually_exclusive_with?.length ||
      workflow.entry?.reentry?.min_interval ||
      !["commercial", "transactional"].includes(workflow.legal_class) ||
      !Array.isArray(workflow.steps) ||
      !workflow.steps.length ||
      workflow.steps.length > EMAIL_RUNTIME_LIMITS.steps_per_workflow ||
      workflow.audience?.segment ||
      workflow.send_window ||
      (workflow.frequency !== undefined &&
        (!isPlainEmailPackageObject(workflow.frequency) ||
          (workflow.frequency.respect_global_cap !== undefined &&
            typeof workflow.frequency.respect_global_cap !== "boolean"))) ||
      workflow.frequency?.min_gap_between_marketing_emails
    ) {
      throw new Error(
        `Unsupported workflow ${(workflow as { workflow_id?: string })?.workflow_id || "(missing id)"}. Use the documented runtime profile.`,
      );
    }
    if (workflow.enabled !== undefined && typeof workflow.enabled !== "boolean")
      throw new Error("Invalid workflow enabled flag");
    workflowIds.add(workflow.workflow_id);
    const scope = profile.scope;
    if (!profile.legalClasses.includes(workflow.legal_class))
      throw new Error(
        EMAIL_RECOVERY_AUTOMATION_EVENTS.includes(workflow.trigger.event)
          ? "Recovery emails must be commercial"
          : `${workflow.trigger.event} workflows must be ${profile.legalClasses.join(" or ")}`,
      );
    validateEmailTriggerDerivation(workflow, profile);
    if (
      workflow.max_duration &&
      !parseEmailSequenceDelayInMilliseconds(workflow.max_duration)
    )
      throw new Error("Unsupported maximum duration");
    if (
      workflow.entry?.filter &&
      (profile.entryFilter !== "line_items_count_gt_0" ||
        serializeEmailPackageForFingerprint(workflow.entry.filter) !==
          serializeEmailPackageForFingerprint({
            all: [{ fact: `${scope}.line_items_count`, op: "gt", value: 0 }],
          }))
    )
      throw new Error("Unsupported entry filter");
    if (
      workflow.exit_conditions !== undefined &&
      !Array.isArray(workflow.exit_conditions)
    )
      throw new Error("Unsupported exit condition");
    for (const condition of workflow.exit_conditions || []) {
      const exit = condition as { when?: unknown };
      if (
        !profile.orderExit ||
        !isPlainEmailPackageObject(exit) ||
        serializeEmailPackageForFingerprint(exit.when) !==
          serializeEmailPackageForFingerprint(EMAIL_ORDER_EXIT_CONDITION)
      )
        throw new Error("Unsupported exit condition");
    }
    const handling = workflow.error_handling;
    const required = EMAIL_REQUIRED_ERROR_HANDLING;
    if (
      handling &&
      (handling.missing_required_variable !==
        required.missing_required_variable ||
        handling.send_failure?.retry?.max_attempts !==
          required.send_failure.retry.max_attempts ||
        handling.send_failure.retry.backoff !==
          required.send_failure.retry.backoff ||
        handling.send_failure.retry.initial !==
          required.send_failure.retry.initial ||
        handling.send_failure.then !== required.send_failure.then ||
        (handling.late_wake &&
          (handling.late_wake.max_lateness !==
            required.late_wake.max_lateness ||
            handling.late_wake.then !== required.late_wake.then)) ||
        handling.idempotency_key !==
          required.idempotency_key.replace("{scope}", scope))
    )
      throw new Error("Unsupported error handling");
    const guards = workflow.guard?.all;
    const allowedGuards = EMAIL_ALLOWED_GUARDS.map(
      (g) => `${g.fact}:${g.value}`,
    );
    if (
      (workflow.guard &&
        (!Array.isArray(guards) ||
          Object.keys(workflow.guard).some((key) => key !== "all"))) ||
      guards?.some(
        (condition) =>
          !condition ||
          condition.op !== "eq" ||
          !allowedGuards.includes(`${condition.fact}:${condition.value}`),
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
          (state) => !EMAIL_SUPPRESSION_STATES.includes(state),
        ))
    )
      throw new Error("Unsupported suppression state");
    if (
      workflow.legal_class === "transactional" &&
      workflow.suppression?.states?.includes("unsubscribed")
    )
      throw new Error("Transactional unsubscribe suppression is unsupported");
    if (
      workflow.entry?.dedupe_key &&
      workflow.entry.dedupe_key !== `${scope}.id`
    )
      throw new Error("Unsupported dedupe key");
    if (
      workflow.entry?.reentry?.scope &&
      !(profile.reentryScopes as string[]).includes(
        workflow.entry.reentry.scope,
      )
    )
      throw new Error("Unsupported reentry scope");
    if (
      workflow.entry?.reentry?.policy &&
      workflow.entry.reentry.policy !== "once_per_subject"
    )
      throw new Error("Only once_per_subject reentry is supported");
    const variables = workflow.variables || [];
    const lineItems = `${scope}.line_items`;
    if (
      !Array.isArray(variables) ||
      variables.some(
        (v) =>
          !v ||
          typeof v.path !== "string" ||
          !isSafeEmailTemplateVariablePath(v.path) ||
          (v.type === "array" &&
            !(profile.lineItems && v.path === lineItems)) ||
          (v.fallback !== undefined && typeof v.fallback !== "string"),
      )
    )
      throw new Error(
        "Only scalar template variables and the trigger's line_items list are supported",
      );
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
          typeof email.subject !== "string" ||
          /[\r\n]/.test(email.subject)
        )
          throw new Error("Invalid email subject");
        for (const template of [email.subject, email.html, email.text]) {
          if (
            typeof template !== "string" ||
            !template ||
            template.length > EMAIL_RUNTIME_LIMITS.template_max_chars
          )
            throw new Error("Unsupported template syntax");
          let references: { paths: string[]; loops: string[] };
          try {
            references = listEmailRuntimeTemplateReferences(template);
          } catch {
            throw new Error("Unsupported template syntax");
          }
          for (const variable of references.paths)
            if (!declared.has(variable))
              throw new Error(`Undeclared variable ${variable}`);
          for (const loop of references.loops)
            if (
              loop !== lineItems ||
              !profile.lineItems ||
              !declared.has(loop)
            )
              throw new Error(`Undeclared or unsupported loop ${loop}`);
        }
        if (
          workflow.legal_class === "commercial" &&
          !EMAIL_COMMERCIAL_FOOTER_VARIABLES.every(
            (v) =>
              [...email.html.matchAll(EMAIL_RUNTIME_OUTPUT_PATTERN)].some(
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
/** Render a template with runtime values (profile email/2): escapes HTML values, enforces https for | url. */
export function renderEmailTemplateWithCustomerValues(
  template: string,
  values: EmailRuntimeValues,
  html: boolean,
): string {
  return renderEmailRuntimeTemplate(template, values, html);
}

export function parseEmailRecoveryInactivityInMilliseconds(
  value = "3600",
): number {
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 2592000)
    throw new Error("Abandonment inactivity must be 1 to 2592000 seconds");
  return seconds * 1000;
}

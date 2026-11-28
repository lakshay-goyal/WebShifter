/** Allow-lists of runtime profile email/2. tests/email-automation/email-runtime-profile-parity.test.ts asserts they equal contracts/agency/email/runtime-profile.v2.json. */
export const EMAIL_RUNTIME_PROFILE_ID = "email/2";
export type EmailTriggerDerivation =
  | null
  | "inactivity"
  | {
      required: boolean;
      field?: "inactive_days" | "unengaged_days";
      min?: number;
      max?: number;
    };
export type EmailTriggerProfile = {
  scope: string;
  legalClasses: ("commercial" | "transactional")[];
  reentryScopes: ("subject" | "customer")[];
  derivation: EmailTriggerDerivation;
  entryFilter: "line_items_count_gt_0" | null;
  orderExit: boolean;
  lineItems: boolean;
};
const both: ("commercial" | "transactional")[] = ["commercial", "transactional"];
const commercial: ("commercial" | "transactional")[] = ["commercial"];
const customerScoped = (
  legalClasses = both,
  derivation: EmailTriggerDerivation = null,
  orderExit = false,
): EmailTriggerProfile => ({
  scope: "customer",
  legalClasses,
  reentryScopes: ["subject", "customer"],
  derivation,
  entryFilter: null,
  orderExit,
  lineItems: false,
});
export const EMAIL_TRIGGER_PROFILES: Record<string, EmailTriggerProfile> = {
  "customer.login": customerScoped(),
  "customer.created": customerScoped(),
  "customer.subscribed": customerScoped(),
  "cart.abandoned": {
    scope: "cart",
    legalClasses: commercial,
    reentryScopes: ["subject"],
    derivation: "inactivity",
    entryFilter: "line_items_count_gt_0",
    orderExit: true,
    lineItems: true,
  },
  "checkout.abandoned": {
    scope: "checkout",
    legalClasses: commercial,
    reentryScopes: ["subject"],
    derivation: "inactivity",
    entryFilter: "line_items_count_gt_0",
    orderExit: true,
    lineItems: true,
  },
  "order.placed": {
    scope: "order",
    legalClasses: both,
    reentryScopes: ["subject"],
    derivation: null,
    entryFilter: null,
    orderExit: false,
    lineItems: true,
  },
  "fulfillment.shipped": {
    scope: "fulfillment",
    legalClasses: both,
    reentryScopes: ["subject"],
    derivation: null,
    entryFilter: null,
    orderExit: false,
    lineItems: false,
  },
  "customer.inactive": customerScoped(
    commercial,
    { required: true, field: "inactive_days", min: 30, max: 365 },
    true,
  ),
  "customer.unengaged": customerScoped(commercial, {
    required: true,
    field: "unengaged_days",
    min: 30,
    max: 365,
  }),
  "customer.birthday": customerScoped(commercial, { required: false }),
  "inventory.back_in_stock": {
    scope: "inventory",
    legalClasses: commercial,
    reentryScopes: ["subject"],
    derivation: null,
    entryFilter: null,
    orderExit: true,
    lineItems: false,
  },
  "product.viewed": {
    scope: "product",
    legalClasses: commercial,
    reentryScopes: ["subject"],
    derivation: "inactivity",
    entryFilter: null,
    orderExit: true,
    lineItems: false,
  },
};
export const EMAIL_DERIVATION_DESCRIPTIVE_KEYS = [
  "from",
  "absent",
  "window",
  "description",
];
/** Triggers whose runtime derives entry after the configured inactivity interval. */
export const EMAIL_INACTIVITY_DERIVED_TRIGGERS = Object.entries(
  EMAIL_TRIGGER_PROFILES,
)
  .filter(([, p]) => p.derivation === "inactivity")
  .map(([event]) => event);
export const EMAIL_ALLOWED_GUARDS = [
  { fact: "consent.marketing_email", op: "eq", value: true },
  { fact: "recipient.suppressed", op: "eq", value: false },
];
export const EMAIL_SUPPRESSION_STATES = ["unsubscribed", "bounced", "complained"];
export const EMAIL_COMMERCIAL_FOOTER_VARIABLES = [
  "unsubscribe_url",
  "preferences_url",
  "store.postal_address",
];
export const EMAIL_RUNTIME_LIMITS = {
  workflows: 30,
  steps_per_workflow: 30,
  emails: 100,
  template_max_chars: 500000,
  bundle_max_bytes: 5000000,
  wait_min_seconds: 1,
  wait_max_seconds: 2592000,
  total_wait_max_seconds: 2592000,
  loop_limit_max: 12,
};
export const EMAIL_UNSUPPORTED_FIELDS = [
  "trigger.offset",
  "trigger.at_local_time",
  "priority",
  "mutually_exclusive_with",
  "entry.reentry.min_interval",
  "audience.segment",
  "send_window",
  "frequency.min_gap_between_marketing_emails",
];
/** `{scope}` is replaced by the trigger scope. */
export const EMAIL_REQUIRED_ERROR_HANDLING = {
  missing_required_variable: "skip_send_and_exit",
  send_failure: {
    retry: { max_attempts: 3, backoff: "exponential", initial: "PT1M" },
    then: "exit",
  },
  late_wake: { max_lateness: "PT6H", then: "exit" },
  idempotency_key: "{workflow_id}:{step_id}:{{scope}.id}",
};
export const EMAIL_ORDER_EXIT_CONDITION = {
  event_occurred: {
    event: "order.placed",
    since: "trigger_time",
    match: { "customer.id": "$customer.id" },
  },
};
export const EMAIL_BUNDLE_META_RUNTIME_PROFILES = ["email/1", "email/2"];
export const EMAIL_PROCESSING_LEASE_MS = 600_000;
export const EMAIL_MAX_LATENESS_MS = 6 * 3600_000;
export const EMAIL_RUNTIME_SETTINGS_DEFAULTS = {
  timezone: "UTC",
  globalCapCount: 0,
  globalCapDays: 7,
  quietHoursStart: "",
  quietHoursEnd: "",
};
/** Variables a runtime adapter supplies, keyed by trigger; `guaranteed` false values may be empty. */
export const EMAIL_GLOBAL_BUILTIN_VARIABLES: Record<string, boolean> = {
  "customer.id": true,
  "customer.email": true,
  "customer.first_name": false,
  "store.name": true,
  "store.url": true,
  "store.postal_address": true,
  "store.currency": false,
  "store.timezone": true,
  unsubscribe_url: true,
  preferences_url: true,
};

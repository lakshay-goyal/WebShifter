// Reserved variables and footer conventions shared by the copywriter's lint, the template builder and the adapters.

/** Footer element → the registry variables its rendering needs. A workflow must declare these for the elements it requires. */
export const FOOTER_VARIABLES = {
  sender_identity: ['store.name'],
  postal_address: ['store.postal_address'],
  unsubscribe_link: ['unsubscribe_url'],
  preferences_link: ['preferences_url'],
  contact_link: ['store.contact_url'],
  legal_identity: ['store.legal_name'],
  reason_for_email: [],
};

/** Built-in facts usable in workflow conditions without being declared in `variables` (PRD §18.5). */
export const BUILTIN_FACTS = ['run.step_count', 'run.elapsed', 'consent.marketing_email', 'recipient.suppressed'];

/** Compiled-HTML budgets in bytes per presentation tier (PRD §12.4) and the hard limit (rule S-01). */
export const TIER_BUDGET_BYTES = { T1: 40 * 1024, T2: 70 * 1024, T3: 90 * 1024, T4: 20 * 1024 };
export const HTML_HARD_LIMIT_BYTES = 100 * 1024;
export const STYLE_BLOCK_LIMIT_BYTES = 16 * 1024;

/** Every fact category except "other" is protected (PRD §9.4): usable in copy only when user_provided or verified. */
export const COPY_ALLOWED_STATUSES = ['user_provided', 'verified'];

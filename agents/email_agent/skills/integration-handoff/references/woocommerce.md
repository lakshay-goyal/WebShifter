Read this in step 2 when the handoff target is `woocommerce` (with or without AutomateWoo); the toolkit has no WooCommerce adapter, so read `generic.md` too.

# WooCommerce

Verified on 2026-11-11 — warn the operator if this is more than 90 days old.

Evidence tags: [V] verified against a cited source, [U] unverified, [A] assumption,
[R] this project's own analysis. Copy the tag and source ID with every statement you put
into a guide.

## How the toolkit handles this target

There is no WooCommerce adapter. `handoff check` and `handoff build` with `--target
woocommerce` print `No adapter exists for target "woocommerce": using the generic adapter`,
write `handoff/woocommerce/` as the generic package (`fallback: true`), keep templates in the
neutral placeholder syntax, and report a `trigger_availability` gap per workflow because the
event catalogue has no WooCommerce column. Say this plainly in `README.md`. The PHP template
overrides that PRD §14.4 describes for WooCommerce (`{order_number}` style placeholders or PHP
template tags, with `esc_html()` / `esc_url()`) are NOT produced; converting the neutral
templates is integrator work.

## Capabilities (recorded in the PRD for the integrator)

| Area | WooCommerce core | WooCommerce + AutomateWoo |
|---|---|---|
| Workflow creation | Fixed set of emails | Manual; no import documented [V][WC-6] |
| Template deployment | PHP template overrides in the theme [U] | "Send Email – Raw HTML" action [V][WC-4] |
| Events | Native hooks | Native triggers [V][WC-3] |
| PRD handoff output | Template override files; settings checklist | Build sheet per workflow; one AutomateWoo workflow per send step where needed |
| Order and account transactional email | Yes | Yes |
| Abandoned checkout sequence | No | Yes |
| Delays and conditions | No | Yes (workflow-level timing) |
| Stop on purchase | — | Rules / clear queue |
| Marketing consent state | Plugin-dependent | Opt-in mode |
| Suppression, bounces, complaints | Depends on mailer | Depends on mailer |
| One-click unsubscribe headers | Mailer-dependent | Mailer-dependent |
| B2B payment reminders | No | Custom |

Sources: PRD §21.2 (first four rows), PRD §11.6 (the rest).

## Vocabulary mapping

| Canonical | WooCommerce | Source |
|---|---|---|
| send step (commercial, multi-step workflow) | one AutomateWoo workflow per send step where needed | PRD §21.2 |
| template | PHP template override (core) / "Send Email – Raw HTML" action (AutomateWoo) | PRD §21.2 [U] / [V][WC-4] |
| placeholder | `{order_number}` style placeholders or PHP template tags | PRD §14.4 |
| Trigger, hook, setting names | Not recorded — integrator to confirm | — |

## Known limits

- Core has no abandoned-checkout sequence and no delays or conditions (PRD §11.6): commercial
  sequences need AutomateWoo or another engine.
- AutomateWoo workflows are built by hand; no import is documented [V][WC-6].
- Consent, suppression and unsubscribe headers depend on plugins and the mailer (PRD §11.6).
- Maximum delay: not recorded — integrator to confirm.

## What the package leaves unmapped

Everything target-specific: hook and trigger names, variable names, template override file
names, escaping. `event-mapping.json` and `variable-mapping.json` carry "unmapped —
integrator to supply"; `sending_code_must_escape` lists what the renderer must escape.

## Build-guide patterns (completing `[[TO-COMPLETE]]`)

- **Transactional workflow (core).** Steps: (1) find the matching core email (which one: not
  recorded — integrator to confirm); (2) convert the neutral template into a PHP template
  override in the theme [U], escaping each output with `esc_html()` / `esc_url()` (PRD §14.4);
  (3) set the subject; (4) test. All manual.
- **Commercial workflow (AutomateWoo).** One AutomateWoo workflow per send step where needed
  (PRD §21.2): native trigger [V][WC-3] (name not recorded), the wait as workflow-level timing,
  the exit condition as rules / clear queue (PRD §11.6), the template through "Send Email – Raw
  HTML" [V][WC-4], consent through opt-in mode. All manual [V][WC-6].
- **Capability gaps.** `trigger_availability` gaps: `- Workaround:` the native trigger only if
  the operator or integrator confirms it exists; otherwise `- Status: unresolved`. Exit
  conditions: rules / clear queue (AutomateWoo, PRD §11.6) or unresolved on core.
- **Headers.** Mailer-dependent (PRD §11.6): the integrator confirms with the mailer in use.
- **README.** State that no adapter exists and the package is generic; order: mailer and
  authentication → transactional overrides → AutomateWoo workflows → tests → activation.

## Go-live checklist items

- Mailer confirmed for suppression, bounces and one-click unsubscribe headers (mailer-dependent).
- Every converted template escapes its outputs; adversarial-data test send.
- Each AutomateWoo workflow run end-to-end with a test contact, including the exit path (rules / clear queue).
- Consent (opt-in mode) tested with an unsubscribed test contact.
- Fallbacks verified with a contact that has no first name.
- Workflows left inactive until activated by a named person.

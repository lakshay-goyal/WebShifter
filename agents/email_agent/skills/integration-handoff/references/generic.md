Read this in step 2 when the target is `generic` or any name without its own reference (the toolkit then builds the generic package).

# Generic package

Verified on 2026-11-11 — warn the operator if this is more than 90 days old.

Evidence tags: [V] verified against a cited source, [U] unverified, [A] assumption,
[R] this project's own analysis. Copy the tag and source ID with every statement you put
into a guide.

## What the toolkit does

A target without an adapter gets the generic adapter, flagged `fallback: true` in the JSON
files and the `--json` output. The commands print `No adapter exists for target "<name>":
using the generic adapter (adapters: custom-storefront, generic, klaviyo, shopify).`, and
`README.md` states it. Keep that statement; tell the operator plainly that the package is
generic and nothing in it is specific to the named target.

## Capabilities

All capabilities are "unknown" (`kit/catalogue/capabilities.json` → `targets.generic`), except
stop on purchase: guard at send. Templates stay in the neutral placeholder syntax, which does
not escape by itself: PRD §14.4 defines neutral output as escaped by the renderer, so the
sending code must escape every output except whole-URL values (`sending_code_must_escape` and
`whole_url_values` in `variable-mapping.json`). Expect one `trigger_availability` gap per
workflow when the catalogue has no column for the target.

## Vocabulary mapping

None. Every platform name is left for the integrator ("unmapped — integrator to supply").

## Other targets recorded in the PRD (no adapter here)

If the named target is one of these, copy the row into `README.md` for the integrator, with
its tags. Anything not in the row: not recorded — integrator to confirm.

| Target | Workflow creation | Templates | Events | PRD handoff output |
|---|---|---|---|---|
| Omnisend, Brevo | Manual | API (Brevo `POST /v3/smtp/templates` [V][BR-5]; Omnisend structured sections [V][OM-3]) | Integrations or events API | Templates plus build sheet |
| Mailchimp | Manual for flows; legacy automation API covers four types [V][MC-5] | Template API / Mandrill for transactional [V][MC-6] | Store connection | Templates plus build sheet; line-item loops flagged |
| Customer.io | Manual (campaign shell via CLI only) [V][CIO-5] | Liquid templates; transactional API [V][CIO-3] | Events API | Liquid templates plus build sheet |
| ActiveCampaign | Manual; UI share links [V][ACT-6] | Manual | Deep-data integrations or events | Build sheet |
| Resend | Automations built in the dashboard [V][DL-2]; API coverage for creating them not confirmed [U] | Templates with simple variables only [V][EM-28] | `POST /events/send` [V][DL-2] | Templates; pre-render guidance for logic-bearing templates; build sheet |

Placeholder forms (PRD §14.4): Brevo `{{ contact.FIRSTNAME }}` / `{{ params.x }}`, escaping
undocumented [U]; Mailchimp `*|FNAME|*`, `*|IF:…|*`, limited logic, line-item loops not
expressible in merge tags [U]; Resend `{{{FIRST_NAME}}}`, no logic, maximum 50 variables
[V][EM-28], escaping undocumented. The toolkit does not transpile to any of these.

For a headless storefront with a delivery-only provider (Amazon SES, Postmark, SendGrid,
Mailgun), use the `custom-storefront` target instead.

## Known limits

Not recorded — integrator to confirm: maximum delay, trigger names, variable names, header
handling, escaping by the target.

## What the adapter leaves unmapped

Everything target-specific.

## Build-guide patterns (completing `[[TO-COMPLETE]]`)

- **Build guide, per workflow.** Platform-neutral numbered steps: register the trigger event
  (name unmapped), add each wait with the exact duration, add each exit condition, apply the
  guard (marketing consent for commercial workflows; suppression always), attach each template,
  set subject and preview text, leave inactive. Mark every step manual.
- **Capability gaps.** `trigger_availability`: `- Status: unresolved` unless the operator
  confirms the event exists on the target. Exit conditions: `- Workaround: guard at send`
  only if the integrator's engine evaluates conditions before each send; otherwise unresolved.
- **Headers.** One-click unsubscribe on every commercial email; who adds it: not recorded —
  integrator to confirm.
- **README.** Keep the no-adapter statement; order: events → templates (converted, escaped)
  → workflows → tests → activation.

## Go-live checklist items

The generated generic checklist (PRD §21.4) applies unchanged; add: confirm the renderer escapes
every output listed in `sending_code_must_escape`, with an adversarial-data test send.

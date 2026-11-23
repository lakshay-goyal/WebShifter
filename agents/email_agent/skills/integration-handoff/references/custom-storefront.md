Read this in step 2 when the handoff target is `custom-storefront` (a Next.js or other headless storefront with a delivery-only provider), together with `runtime-options.md`.

# Custom or headless storefront

Verified on 2026-11-11 — warn the operator if this is more than 90 days old.

Evidence tags: [V] verified against a cited source, [U] unverified, [A] assumption,
[R] this project's own analysis. Copy the tag and source ID with every statement you put
into a guide.

## Capabilities

Execution pattern P3 (PRD §11.5): the delivery provider only sends; a durable function
runtime, run by the integrator, provides the timer, the state check and the send.

| Area | What is recorded | Source |
|---|---|---|
| Workflow creation | None — needs a runtime (P3) | PRD §21.2 (Amazon SES, Postmark, SendGrid, Mailgun) |
| Template deployment | Template APIs | PRD §21.2 |
| Events | Storefront emits events to the runtime | PRD §21.2 |
| Handoff output | Handlebars or Mustachio templates; runtime reference; event contract | PRD §21.2 |
| Transactional email | Storefront code | PRD §11.6 |
| Abandoned checkout, delays and conditions, B2B reminders | Needs P3 runtime | PRD §11.6 |
| Stop on purchase | Guard at send (the PRD's own analysis [R]) | PRD §11.6, §11.5 |
| Marketing consent state | Storefront database | PRD §11.6 |
| Suppression, bounces, complaints | Provider suppression list plus storefront | PRD §11.6 |
| One-click unsubscribe headers | Sender must add them | PRD §11.6 |

## Escaping by provider (PRD §14.4)

| Provider | Syntax | Escapes by default |
|---|---|---|
| SendGrid | Handlebars `{{customer.first_name}}`, `{{#if}}`, `{{#each}}` | Yes [V][EM-25] — do not escape twice |
| Amazon SES | Handlebars | No [V][DL-6] — the sending code must escape every variable listed |
| Postmark | Mustachio `{{ customer.first_name }}` | Yes [V][DL-8] |
| Resend templates | `{{{FIRST_NAME}}}`; no logic; maximum 50 variables [V][EM-28] | Undocumented — conditional and loop content rendered by the sending code |
| Any other provider | Not recorded [U] | Not recorded — integrator to confirm |

## Vocabulary mapping

| Canonical | Custom storefront | Source |
|---|---|---|
| variable path (`customer.first_name`) | kept as the canonical path in Handlebars | PRD §14.4; adapter |
| event | event contract entry `{ event, occurred_at, data }` | this toolkit's own envelope, not a provider format |
| wait | the chosen runtime's delay primitive (`runtime-options.md`) | PRD §21.3 |
| exit condition | the runtime's early-exit mechanism plus guard at send | PRD §21.3, §11.5 [R] |

## Where the package holds what PRD §21.3 asks for

The custom-storefront package has the same file names as every other target; there are no
extra files. The four §21.3 items live here:

1. **Event contract** — `event-mapping.json`, a `contract` per event: a JSON example, `emitted_by`
   (`storefront` or `runtime (derived)`) and `emit_point`.
2. **Runtime recommendation** — each workflow section of `build-guide.md` lists, in its adapter
   notes, the runtime options and which recorded limits the workflow's waits exceed. The skill
   writes the recommendation itself, chosen by the delays involved and the hosting already in
   use (ask the operator if unknown).
3. **Reference interpreter outline** — runtime-neutral pseudocode in each workflow section of
   `build-guide.md` (P3 shape, guard at send [R], idempotency keys).
4. **Templates and escape list** — `templates/<email_id>/<lang>/email.hbs`, and
   `sending_code_must_escape` in `variable-mapping.json`.

## Known limits

- Maximum delay depends on the runtime chosen; `runtime-options.md` gives each option's recorded
  limits. Long win-back or replenishment delays exceed some free-tier limits (PRD §21.3).
- Whether Mustachio accepts these Handlebars templates as written: not recorded — integrator to confirm.

## What the adapter leaves unmapped

Provider choice, runtime choice, the storefront code locations beyond the `emit_point` named in
the contract, and header handling. Derived events (for example an abandonment detected by
waiting for an absent event) are produced by the runtime, not the storefront.

## Build-guide patterns (completing `[[TO-COMPLETE]]`)

- **Build guide, per workflow.** Steps: (1) emit each storefront event at its `emit_point`
  using the contract JSON; (2) implement the run in the chosen runtime following the interpreter
  outline: wait with the runtime's delay primitive, early exit on the exit events, re-evaluate
  the guard immediately before every send [R], use the idempotency key
  `{workflow_id}:{step_id}:{<dedupe key>}`; (3) render the template with the provider; escape
  each variable in `sending_code_must_escape` when the provider does not; (4) send. All manual.
- **Runtime recommendation.** One paragraph: the option chosen, why (longest wait versus the
  option's recorded limit, hosting in use), and its tags from `runtime-options.md`.
- **Capability gaps.** Exit conditions: `- Workaround: early exit in the runtime plus guard at
  send (PRD §11.5 [R])`.
- **Headers.** The sender must add one-click unsubscribe headers (PRD §11.6). List per
  commercial email. Separate streams or subdomains for commercial and transactional email are
  recommended where the provider supports it (for example Postmark message streams [V][DL-8]).
- **README.** Order: events → runtime → templates → headers and authentication → tests.

## Go-live checklist items

- Each storefront event emitted at its emit point and received by the runtime.
- Each workflow run end-to-end with a test contact, including the exit path (early exit and guard at send).
- Adversarial-data test send; every variable in `sending_code_must_escape` escaped by the sending code.
- One-click unsubscribe headers added by the sender on every commercial email.
- Suppression: provider list plus storefront consent state checked at send.
- Waits within the chosen runtime's limits.

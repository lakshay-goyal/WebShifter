<!-- emailkit:generated sha256=b7c10a940a7b863447e300ad6387ff8033ead77a89ddc9d07b43da10a9ff7a4f -->
# Handoff package — shopify

- Store: northwind-b1
- Target: shopify
- Adapter: shopify — Shopify native (notifications, Messaging, Flow)
- Adapter facts verified on: 2026-11-11; sources: SH-3, SH-5, SH-6, SH-8, SH-9, SH-10, SH-11, PRD §11.5, PRD §11.6, PRD §14.4, PRD §18.4, PRD §21.2
- Template syntax: shopify-liquid (files `email.liquid`)
- Escaping by the target: no — the sending code must escape (see variable-mapping.json, sending_code_must_escape). The templates escape for themselves: the transpiler adds the `escape` filter to every HTML output (PRD §14.4). `sending_code_must_escape` lists only outputs declared as trusted HTML, which carry no filter.
- Maximum delay: P90D
- Workflow API: none recorded — workflows are built by hand from build-guide.md
- Network: this package was written from local files only; no platform API was called and nothing has been pushed.

## Contents

- `build-guide.md` — per workflow, the exact canonical values and the configuration steps
- `event-mapping.json` — canonical event → name on the target (or unmapped)
- `variable-mapping.json` — canonical variable → name on the target (or unmapped), data contracts per email, variables the sending code must escape
- `capability-gaps.md`, `capability-gaps.json` — canonical features the target is not shown to express, with workarounds; excluded artifacts
- `templates/<email_id>/<lang>/email.liquid`, `email.txt` — transpiled templates; never edit them by hand
- `headers.md` — headers per email
- `go-live-checklist.md`

## Packaged

- `wf_abandoned_checkout` — Abandoned checkout recovery: em_abandoned_checkout_1/en, em_abandoned_checkout_2/en
- `wf_order_confirmation` — Order confirmation: em_order_confirmation_1/en
- `wf_welcome_series` — Welcome series: em_welcome_series_1/en, em_welcome_series_2/en, em_welcome_series_3/en

## Excluded

- none

## Order of work

1. Notifications (paste): `wf_order_confirmation` — paste `templates/em_order_confirmation_1/en/email.liquid` into the matching notification (type: not recorded — integrator to confirm).
2. Messaging / Flow automations (admin build): `wf_abandoned_checkout` and `wf_welcome_series`, each from its nearest built-in automation template, following `build-guide.md` and the deviations and gaps it lists (`capability-gaps.md`: three gaps unresolved); set headers per `headers.md`.
3. Test sends: work through `go-live-checklist.md`.
4. Activation by a named person.

## What is automated and what is manual

- Automated: nothing — this toolkit has no push command and made no network call. Shopify has no workflow API; `.flow` files are imported through the UI and must not be hand-edited [V][SH-9][SH-10]; notification templates are admin paste only, no API found [U]. No payloads are produced for Shopify.
- Native on Shopify (PRD §11.6): the triggers [V][SH-6], stop on purchase in recovery automations, marketing consent state, suppression, bounces and complaints.
- Manual: everything in `build-guide.md` — notification paste, automation build in the admin, waits, exit conditions, consent setting, headers, test sends and activation. Variable names other than `customer.first_name` (PRD §14.4), send window, frequency cap, entry filter, deduplication key and re-entry have no recorded Shopify setting — integrator to confirm or supply.

<!-- emailkit:generated sha256=13e2f9083c9e165890dd838985e68ccbf45815092c3544506cc3ff7738afe76c -->
# Handoff package — klaviyo

- Store: northwind-b1
- Target: klaviyo
- Adapter: klaviyo — Klaviyo (ESP flow engine)
- Adapter facts verified on: 2026-11-11; sources: KL-5, KL-7, KL-9, SEC-2, PRD §11.5, PRD §14.4, PRD §21.2
- Template syntax: klaviyo-django (files `email.html`)
- Escaping by the target: yes. Django-style engines escape output by default [V][SEC-2]; whether Klaviyo keeps that default is undocumented [U] — the go-live checklist carries an adversarial-data test send.
- Maximum delay: not recorded [U]
- Workflow API: POST /api/flows [V][KL-5] (creates a draft flow; 100 per day); POST /api/templates [V][KL-7] (HTML template) — payloads/ holds drafts whose body shape is unverified [U]
- Network: this package was written from local files only; no platform API was called and nothing has been pushed.

## Contents

- `build-guide.md` — per workflow, the exact canonical values and the configuration steps
- `event-mapping.json` — canonical event → name on the target (or unmapped)
- `variable-mapping.json` — canonical variable → name on the target (or unmapped), data contracts per email, variables the sending code must escape
- `capability-gaps.md`, `capability-gaps.json` — canonical features the target is not shown to express, with workarounds; excluded artifacts
- `templates/<email_id>/<lang>/email.html`, `email.txt` — transpiled templates; never edit them by hand
- `payloads/` — draft payloads; the body shape is unverified [U]
- `headers.md` — headers per email
- `go-live-checklist.md`

## Packaged

- `wf_abandoned_checkout` — Abandoned checkout recovery: em_abandoned_checkout_1/en, em_abandoned_checkout_2/en
- `wf_order_confirmation` — Order confirmation: em_order_confirmation_1/en
- `wf_welcome_series` — Welcome series: em_welcome_series_1/en, em_welcome_series_2/en, em_welcome_series_3/en

## Excluded

- none

## Order of work

1. Integration and metrics: confirm the store's Shopify integration delivers the trigger metrics [V][KL-9]; supply the unmapped metric names in `event-mapping.json` and unmapped variable names in `variable-mapping.json` (only `first_name` is recorded, PRD §14.4).
2. Templates: upload the six `email.html` files with their `email.txt` (by hand, or from `payloads/templates/` for `POST /api/templates` [V][KL-7]).
3. Flows (draft): build `wf_order_confirmation`, `wf_abandoned_checkout` and `wf_welcome_series` as draft flows following `build-guide.md`, including the exit-condition gaps in `capability-gaps.md`; set headers per `headers.md`.
4. Test sends: work through `go-live-checklist.md`.
5. Activation by a named person.

## What is automated and what is manual

- Automated: nothing in this toolkit — it has no push command and made no network call. API endpoints exist for flows (`POST /api/flows`, creates drafts, 100 per day [V][KL-5]) and templates (`POST /api/templates` [V][KL-7]); using them is for an integrator outside this toolkit, after an operator-approved push (vendor advises against pre-creating flows in customer accounts [V][KL-6]).
- The flow payloads in `payloads/flows/` use this toolkit's own envelope (`emailkit/klaviyo-flow-draft/1`); their `body` is the canonical data, not a Klaviyo request — the body shape is unverified [U] and the request body of either endpoint is not recorded — integrator to confirm.
- Manual: everything else — metric and variable names, entry filters, re-entry, waits, exit conditions (filter or exit condition, exact setting not recorded [U]), consent guard, send window, frequency, headers, test sends and activation. Maximum delay: not recorded — integrator to confirm.

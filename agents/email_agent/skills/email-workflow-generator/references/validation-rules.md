# Workflow validation rules

Read when `node kit/cli.mjs validate workflows --store <store_id>` reports a finding.
The command runs schema validation (`SCHEMA`) and then the semantic rules below,
implemented in `kit/lib/rules/workflows.mjs`. A file that fails the schema gets schema
findings only; fix those first.

Exit code 0 means no critical finding. Warnings are listed and do not block recording.

## WF-01 to WF-14 — the rules of PRD §18.6

IDs and severities are the PRD's.

| ID | Rule | Severity | What the toolkit checks, and the usual fix |
|---|---|---|---|
| WF-01 | `workflow_id`, `email_id` and step IDs are unique; file name matches `workflow_id` | critical | File name is `<workflow_id>.workflow.json`; no two files share a `workflow_id`; step IDs, exit-condition IDs and variable paths are unique within the file. (An `email_id` sent by two steps is reported under WF-03.) |
| WF-02 | `start_at` and every `next` reference an existing step; every step is reachable; every path ends in an `exit` step; no cycles | critical | Point every reference at an existing step; remove loops and orphans; end every path in an `exit` |
| WF-03 | Every `send_email.email_id` exists in the plan and is referenced by exactly one step across all workflows | critical | Use plan email IDs only, each in the workflow the plan assigns it to, each sent once; every email the plan lists for this workflow has a send step. New emails are added by the planner. |
| WF-04 | Trigger and all referenced events exist in the event catalogue | critical | Checked: `trigger.event`, `trigger.derivation.from` and `.absent`, every `event_occurred.event`, `integration.required_events` and `.custom_events`. Use catalogue names; if no event fits, stop for this workflow and report the gap. |
| WF-05 | Every fact used in a condition is declared in `variables` or is a built-in; operator matches type | critical | Declare the variable, or use a declared one; fit operator and literal to the type (`condition-language.md`). `$name` values in `match` must be declared variables too. |
| WF-06 | A `commercial` workflow has a `consent.basis` for every target market and a guard on `consent.marketing_email` | critical | One `consent.by_market` entry per profile market, never `not_required`, equal to the plan's basis and review flag; the guard requires `consent.marketing_email` `eq` `true` as a condition that always holds (not inside `any` or `not`) |
| WF-07 | A workflow triggered by an abandonment or reminder event has at least one exit condition | critical | Events with `requires_exit: true` in the catalogue. Add the scenario's exit condition. |
| WF-08 | No two workflows share the same trigger event, overlapping entry filters and audience without a declared priority or mutual exclusion | warning | Give both a different `priority`, or list one in the other's `mutually_exclusive_with`, or make the entry filters exclusive (the same fact required to equal different values). Reported on both files. |
| WF-09 | A `commercial` workflow declares a re-entry policy and a deduplication key | critical | `entry.dedupe_key` is the path of a declared variable; `after_interval` has `min_interval`. (The same defects in a transactional workflow are warnings.) |
| WF-10 | A `wait` precedes any second or later send in the same path; total sequence duration is within the declared maximum | warning | Put a wait between sends; keep the longest path's total wait within `max_duration` when it is declared |
| WF-11 | Every variable marked `required` has a declared source that the trigger event or profile can supply | critical | `store` → a `store.*` path; `customer_profile` → `customer.*`, `company.*` or `lead.*`; `event` → an object that catalogue events carry; `computed` → has a `description` (the footer variables `unsubscribe_url`, `preferences_url` and the `store.*` footer values are exempt). Otherwise make the variable optional with a fallback, or remove it and note the need in `integration.notes`. |
| WF-12 | Send windows and frequency caps are absent from transactional workflows | critical | Remove `send_window` and `frequency` |
| WF-13 | Durations are valid ISO 8601 and positive; time zones are valid IANA identifiers | critical | Every duration in the file is positive and at most one year; `send_window.fallback_timezone` is in the runtime's zone database; `trigger.offset` is a valid, possibly negative, duration |
| WF-14 | Timings taken from library defaults marked as assumptions carry `"confirmed": true` after Gate 2, otherwise a warning is raised | warning | A wait with `timing_source.kind: "assumption"` and no `confirmed: true`; a wait marked confirmed while the plan still lists the timing as unconfirmed; an unconfirmed assumed plan timing that is not a wait (a trigger offset). Have the operator confirm, record it in the plan, then mark it. |

## WFX-01 to WFX-11 — requirements the PRD and blueprint state without a number

These IDs are this toolkit's.

| ID | Rule | Severity | Source | Usual fix |
|---|---|---|---|---|
| WFX-01 | Every wait has a `timing_source`; a vendor recommendation cites its source ID | critical | Blueprint §3.5 checklist; PRD §11.3 | Add `timing_source`; add `evidence`, or change the kind to `assumption` |
| WFX-02 | Conditions nest at most three combinators deep | critical | PRD §18.5 | Flatten, or use a `branch` step |
| WFX-03 | No platform or vendor name appears in the file (`variables[].platform_map` excepted) | critical | PRD §18.1 | Describe the need neutrally; mapping belongs to the catalogue and the handoff |
| WFX-04 | A business-day wait is a whole number of days, and the profile defines `business_calendar` | warning | PRD §18.4 | Use whole days; have the calendar recorded in the profile |
| WFX-05 | The guard requires `recipient.suppressed` `eq` `false` | critical for commercial, warning for transactional | PRD §22.1; blueprint §3.5 step 5 | Add the test to the guard |
| WFX-06 | A transactional workflow does not depend on `consent.marketing_email` | critical | Blueprint §3.5, acceptance test WG-3 | Remove the test |
| WFX-07 | The workflow is in the plan and has the plan's `legal_class`, `scenario` and trigger event | critical | PRD §9.5 | Copy from the plan; changes to these belong to the planner |
| WFX-08 | `consent.footer_requirements` contains what the legal class, the markets and the plan require; a commercial workflow sets `consent.unsubscribe` to `required`; every footer element's variable is declared | critical | SEC-5; PRD §12.2 | Commercial: `sender_identity`, `postal_address`, `unsubscribe_link`, `preferences_link`. Canada, transactional too: `sender_identity`, `unsubscribe_link`. Declare `store.name`, `store.postal_address`, `unsubscribe_url`, `preferences_url` as needed. |
| WFX-09 | `sequence_summary` equals what `workflow summarize` derives | critical | PRD §18.7 | Run `node kit/cli.mjs workflow summarize --store <store_id>` |
| WFX-10 | `trigger.availability` equals the catalogue's value for the commerce platform; a `custom` or `unknown` trigger says what must be instrumented | warning | PRD §11.4 | Copy the availability; fill `integration.custom_events` or `integration.notes` |
| WFX-11 | `error_handling.idempotency_key` contains `{workflow_id}`, `{step_id}` and the deduplication key | warning | PRD §11.5, §18.7 | Use `{workflow_id}:{step_id}:{<dedupe key>}` |

## Platform names scanned by WFX-03

shopify, woocommerce, automatewoo, klaviyo, omnisend, brevo, mailchimp, customer.io,
activecampaign, sendgrid, postmark, mailgun, amazon ses, bigcommerce, magento, hubspot,
inngest, trigger.dev. The check is a word list: it cannot know every vendor, so keep
other vendor names out as well.

## What the rules cannot see

Whether an exit condition is the right one for the business, whether a variable will
really be present in the platform's event payload, whether two entry filters overlap in
practice (WF-08 only recognises filters that are provably exclusive), and whether a
`computed` variable can be computed as described. Say so in `workflows/README.md` where
it matters.

## Related command

`node kit/cli.mjs workflow summarize --store <store_id> [--only <workflow_ids>] [--check]`
derives `sequence_summary`: each send step with its position in path order and the
length of the longest sequence through it; branch alternatives share a position;
durations are excluded. It changes nothing else, rewrites no file whose summary is
already right, and refuses a file whose step graph is broken (reported as WF-02).
`--check` only reports files whose summary is out of date.

## RT-01 to RT-19 — the agency plugin runtime profile

`node kit/cli.mjs validate runtime --store <store_id>` checks the workflows and their
compiled templates against `agents/contracts/email/runtime-profile.v2.json`, the profile
both plugin runtimes (Shopify app, WordPress module) execute. It applies when the plan
has `runtime_profile`; `export-plugin` always runs it. Every finding is critical unless
noted: the import would be rejected, or a send would exit at send time.

| ID | Rule | Usual fix |
|---|---|---|
| RT-01 | The runtime executes the trigger | Mark the scenario `blocked_on_runtime` in the plan (PLAN-13); do not export it |
| RT-02 | No unsupported field (`send_window`, `priority`, `mutually_exclusive_with`, `audience.segment`, `min_gap_between_marketing_emails`, `min_interval`, `trigger.offset`, `at_local_time`); schema 1-0-0; safe IDs | Remove it; the client sets quiet hours and the cap in admin |
| RT-03 | `trigger.derivation` only where the trigger has one; `inactive_days` / `unengaged_days` 30–365 for win-back and sunset | Abandonment uses the client inactivity setting |
| RT-04 | Entry filter is exactly `<scope>.line_items_count gt 0`, recovery only | Remove other filters |
| RT-05 | Exit conditions are only the canonical `order_placed` (since `trigger_time`, match `customer.id`), and only on triggers that allow it | Consent and suppression are rechecked before every send |
| RT-06 | Guard is `all` of `consent.marketing_email eq true` / `recipient.suppressed eq false`; commercial needs consent, transactional must not use it | — |
| RT-07 | Suppression states `unsubscribed`, `bounced`, `complained`; transactional not `unsubscribed` | — |
| RT-08 | `dedupe_key` is `<scope>.id`; re-entry `once_per_subject`; scope per trigger | — |
| RT-09 | `error_handling` is exactly the runtime policy (`late_wake.then: exit`, idempotency key on the trigger scope) | Copy the skeleton's policy |
| RT-11 | 1–30 linear steps (`wait`, `send_email`, `exit`); waits 1 s–30 days, elapsed only, 30 days in total | — |
| RT-12 | Every declared or referenced variable is a runtime built-in for the trigger (warning when optional) | The silent send-time failure: use a built-in, or implement and test a client adapter first |
| RT-13 | A required variable is guaranteed at send time | Make it optional with a fallback |
| RT-14 | A value that can be empty (optional or non-guaranteed, including `item.image_url` and `item.variant_title`) is displayed with `\| default` | Add `\| default: "…"` |
| RT-15 | Templates use only the runtime language (render with the runtime renderer); subject is one line | No `if`, `upcase`, `truncate`; `date` takes `short` or `long` |
| RT-16 | Commercial HTML references and declares `store.postal_address`, `unsubscribe_url`, `preferences_url` | Use the standard footer |
| RT-18 | Package limits: 30 workflows, 100 emails, 500,000 characters per part, 5 MB bundle | Split the package |
| RT-19 | Arrays only for `cart|checkout|order.line_items` | — |

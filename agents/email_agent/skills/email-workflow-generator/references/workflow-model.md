# Workflow model

Read before filling in a workflow file (procedure step 3). Source: PRD §11.1, §11.2,
§11.5 and §18.1–18.2. Evidence tags as in the PRD.

A workflow file is **static and declarative**: no expressions, no code, no free-text
conditions, and no platform or vendor names. Platform mapping lives in the event
catalogue and in the handoff output. One file per workflow.

## 1. Concepts

The canonical model is the smallest set of concepts that every platform studied can express.

| Concept | Definition | In the file |
|---|---|---|
| **Trigger** | Exactly one event that starts a run for one subject (a customer, checkout, order, or company) | `trigger` |
| **Entry filter** | Conditions evaluated once, at trigger time | `entry.filter` |
| **Guard** | Conditions that must remain true for the run to continue; re-evaluated before every step and immediately before every send | `guard` |
| **Exit condition** | A named event or state that ends the run early (for example, order placed) | `exit_conditions[]` |
| **Step** | `wait`, `send_email`, `branch`, or `exit` | `steps[]`, `start_at` |
| **Re-entry policy** | Whether and when the same subject may start a new run | `entry.reentry` |
| **Deduplication key** | The identity that makes two triggers "the same" (for example, `checkout.id`) | `entry.dedupe_key` |
| **Suppression** | Lists and states that block sending regardless of workflow logic; always the platform's responsibility at run time, declared here | `suppression`, and `recipient.suppressed` in the guard |
| **Frequency cap** | A limit across workflows (for example, one marketing email per 16 hours) | `frequency` — commercial only |
| **Send window** | Allowed local hours and time-zone rule; needed for marketing, never applied to transactional or security email | `send_window` — commercial only |

**Guard at send.** In every execution pattern, immediately before each `send_email`
step the runtime re-evaluates the guard and exit conditions, the recipient's consent
for the workflow's legal class, suppression, and the frequency cap and send window
where declared. If any check fails, the step is skipped and the run exits with a
recorded reason. This is the PRD's analysis [R], not a vendor statement. It is why the
guard and the exit conditions must be complete in the file: cancelling on an event
alone is not sufficient, because cancellation events can be lost or arrive late.

## 2. Fields

Required by the schema unless marked optional.

| Field | Content |
|---|---|
| `schema`, `schema_version` | `"urn:emailkit:workflow"`, `"1-0-0"` |
| `workflow_id` | `wf_` + snake_case, unique per store, equal to the file name. Never changed once the file exists. |
| `revision` | Integer from 1; incremented on every accepted change to this file |
| `name` | Short human name |
| `scenario` | The library scenario ID from the plan |
| `status` (optional) | `draft`, `validated`, or `blocked_on_integration` (the trigger needs instrumentation the operator has not accepted yet) |
| `objective` | One sentence: the business objective |
| `legal_class` | `transactional` or `commercial` — exactly one per workflow, copied from the plan. The presentation tier of each email lives in the plan, not here. |
| `audience` | `business_model` (`b2c`, `b2b`, `both`); optional `segment` (a condition) and `description` |
| `consent` | `by_market`: an **array** of `{ market, basis, evidence, review_required, note }`, one per target market, copied from the plan (where it is an object keyed by market). `unsubscribe`: `required` or `not_required`. `footer_requirements`: the footer elements every email of this workflow must carry. |
| `trigger` | `event` (catalogue name), `subject`, `availability` (`native`, `derivable`, `custom`, `unknown`), optional `derivation` (`from`, `absent`, `window`, `description`) for derived events, optional `offset` and `at_local_time` for date-based triggers |
| `entry` | Optional `filter` (a condition); `dedupe_key`; `reentry` (`policy`: `never`, `always`, `after_interval`, `once_per_subject`; `min_interval` for `after_interval`; `scope`: `customer` or `subject`) |
| `guard` (optional in the schema, required by the rules) | A condition that must hold throughout |
| `exit_conditions` | Array of `{ id, description, when, outcome }`; may be empty only when the trigger needs no exit |
| `suppression` (optional) | `states` (`unsubscribed`, `bounced`, `complained`, `manually_suppressed`), optional `lists`, `note` |
| `frequency` (optional, commercial only) | `respect_global_cap`; optional `min_gap_between_marketing_emails` (duration) |
| `send_window` (optional, commercial only) | See `time-handling.md` |
| `priority`, `mutually_exclusive_with` (optional) | Needed when another workflow shares the trigger event and their audiences can overlap (rule WF-08) |
| `max_duration` (optional) | Upper bound for the total of all waits on any path |
| `start_at`, `steps` | The step graph; see §3 |
| `sequence_summary` | Derived by `node kit/cli.mjs workflow summarize`; never hand-written; excludes durations on purpose so that copy does not depend on timing |
| `variables` | The variable registry; see §4 |
| `integration` | `required_events`, `required_capabilities`, optional `custom_events`, `notes` |
| `error_handling` | `missing_required_variable`, `send_failure` (`retry`, `then`), optional `late_wake`, `idempotency_key` |
| `expected_outcome` | `primary_metric`, `definition` |
| `validation` (optional) | `last_checked_revision`, `result` |
| `provenance` (optional) | `scenario_library_version`, `generated_by`, `skeleton` |

### Re-entry and deduplication

- `dedupe_key` is the path of one declared variable. Two trigger events with the same value are the same trigger; the second is ignored while a run exists.
- `scope: "subject"` applies the policy to one trigger subject (this checkout, this order, this invoice); `scope: "customer"` applies it to the person across subjects.
- `once_per_subject` with scope `subject`: one run per checkout, cart or order. With scope `customer`: one run per person, ever (a welcome series).
- `after_interval` needs `min_interval`. The PRD's illustrative abandoned-checkout workflow uses `after_interval` with `P7D` and scope `customer` (§18.7); that value is an illustration, not a library default — use it only if the operator agrees.
- `always`: every new trigger starts a run. Usual for transactional workflows, where each event is its own message.

### Priority

Two workflows on the same trigger event whose entry filters and audiences can overlap
need either a different `priority` on each or `mutually_exclusive_with` on one of them.
The schema defines `priority` only as an integer. The skeletons give the transactional
workflow the higher number, and this skill treats the higher number as the workflow
that takes precedence [R]; the handoff states the order to the integrator.

## 3. Steps

| Type | Fields | Meaning |
|---|---|---|
| `wait` | `id`, `duration`, optional `calendar` (`elapsed` or `business_days`), `next`, `timing_source` | Pause the run |
| `send_email` | `id`, `email_id`, `next` | Send one planned email; the guard is re-checked first |
| `branch` | `id`, `cases[]` (`when`, `next`), `default` | Go to the first case whose condition holds, otherwise to `default` |
| `exit` | `id`, `outcome` | End the run |

Rules: step IDs are unique within the workflow; `start_at` and every `next`, case and
`default` name an existing step; every step is reachable; every path ends in an `exit`;
there are no cycles; a `wait` comes before any second or later send on a path; each
plan email is sent by exactly one step.

Every wait carries `timing_source`: `kind` (`vendor_recommendation`, `assumption`,
`operator`), `evidence` (the source ID, required for a vendor recommendation),
`confirmed` (for assumptions: `true` only after the operator confirmed the value at
Gate 2), optional `note`.

## 4. Variables

Each workflow declares its variables; each email lists the subset it uses. The
copywriter may use only what is declared here.

| Field | Purpose |
|---|---|
| `path` | Canonical name, for example `order.number`. Paths are unique within a workflow. An array variable lists `items` with relative paths (`title`, `price`). |
| `type` | `string`, `number`, `money`, `date`, `url`, `boolean`, `array`, `object` |
| `required` | If true, the email must not send when it is missing |
| `fallback` | Text used when optional and missing |
| `source` | `event`, `customer_profile`, `store`, `computed` |
| `pii` | `none`, `personal`, `sensitive`. Sensitive variables (reset links, one-time codes) may never appear in a subject or preview text. |
| `context` | Where it may appear: `html_text`, `html_attr`, `url`, `subject`. An empty list means it is used in conditions only. |
| `trusted_html` | Default false; leave it false |
| `example` | Synthetic value used in fixtures and previews; never real customer data |
| `description` | Required for a `computed` variable: how it is computed |
| `platform_map` | Target-specific names, filled by the handoff stage only; leave it out |

Declare every value an email displays, including the footer's: `store.name`
(`sender_identity`), `store.postal_address` (`postal_address`), `unsubscribe_url`
(`unsubscribe_link`), `preferences_url` (`preferences_link`), `store.contact_url`
(`contact_link`), `store.legal_name` (`legal_identity`).

A required variable needs a source that can supply it (rule WF-11): `store` for
`store.*` values; `customer_profile` for `customer.*`, `company.*` or `lead.*` values;
`event` for values of an object the catalogue's events carry (order, checkout, cart,
fulfillment, refund, payment, product, invoice, quote, inquiry, …); `computed` with a
description. A value none of these can supply is not declared; it is noted in
`integration.notes` as a need.

## 5. Availability

Each event has one of three availability classes on a given platform, plus `unknown`:

- **native** — the platform emits it and can trigger on it;
- **derivable** — it can be computed from native events plus a timer (all "abandoned" and "inactive" events);
- **custom** — the storefront must emit it;
- **unknown** — the catalogue has no record for this platform [U]; treat as custom and flag it.

A workflow whose trigger is `custom` on the target platform is still generated, but its
`integration` section lists the instrumentation work and the workflow is marked
`blocked_on_integration` until the operator accepts it.

## 6. What a workflow file never contains

Platform or vendor names; free-text conditions; code or expressions; copy, subject
lines or styling; real customer data; timestamps; variables that nothing can supply;
`platform_map` entries; a hand-written `sequence_summary`.

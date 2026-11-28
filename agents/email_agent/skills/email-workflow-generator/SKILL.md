---
name: email-workflow-generator
description: Writes canonical, platform-agnostic workflow JSON files (workflows/*.workflow.json) for each planned e-commerce email automation — trigger, entry filter, guard, exit conditions, wait/send/branch steps, re-entry, consent, variables, integration needs and error handling — and validates them against the schema and semantic rules. Use after the email plan is approved, or when a workflow's timing, conditions or steps need to change.
compatibility: Requires the email-kit toolkit in kit/ (Node.js 22.22+). No network access needed.
metadata:
  version: "1.0.0"
  stage: workflows
  short-description: Generate validated workflow JSON from the plan
---

# Email workflow generator

## Purpose

Turn each workflow in the approved plan into one canonical workflow file: a static,
declarative description of when a run starts, what must stay true, when it stops, what
is sent and after which delays. The file is platform-agnostic and is also the JSON
export — there is no separate exporter. Nothing here sends email or runs a workflow.

## When to use

- The plan is approved and files under `outputs/<store_id>/workflows/` are missing or stale.
- The operator changes a delay, a condition, a step or a re-entry rule of one workflow.
- A hand-edited workflow file needs to be validated and re-recorded.

Do not use to decide which scenarios exist or how emails are classified
(`email-strategy-planner`), to write copy (`email-copywriter`), or to map a workflow
onto a platform (`integration-handoff`).

## Inputs

| Input | Required | Path |
|---|---|---|
| Email plan, approved at Gate 2 | Yes | `outputs/<store_id>/plan/email-plan.json` |
| Business profile | Yes | `outputs/<store_id>/business-profile.json` (`markets`, `business_model`, `platform`, `business_calendar`) |
| Event catalogue | Yes | `kit/catalogue/events.json` |
| Skeletons | Yes | `skills/email-workflow-generator/assets/skeletons/` |
| Operator timing overrides | Optional | The conversation |

## Outputs

- `outputs/<store_id>/workflows/<workflow_id>.workflow.json` — one per plan workflow; schema `urn:emailkit:workflow`
- `outputs/<store_id>/workflows/README.md` — an index: workflow, scenario, trigger, emails, status, open points

Write nothing outside `outputs/<store_id>/workflows/`.

## Procedure

### 1. Preflight

    node kit/cli.mjs manifest status --store <store_id> --stage workflows

If the plan is missing or not approved, stop and say that `email-strategy-planner` and
Gate 2 come first. The status lists which workflow files are missing, stale or edited
by hand; work only on those. Ask before overwriting a file reported as `modified`.

### 2. Copy the skeleton

For each plan workflow to write, find its skeleton in
`assets/skeletons/INDEX.md` — the skeleton name is the workflow ID without `wf_` — and
copy `assets/skeletons/<name>.workflow.json` to
`outputs/<store_id>/workflows/<workflow_id>.workflow.json`. The file name must equal
`workflow_id`.

Skeletons hold structure and catalogue event names, not business specifics. Everything
in the following steps replaces or completes what the skeleton has. If the plan's
trigger event for a workflow is not in `kit/catalogue/events.json`, do not write the
file: report the gap and go on with the other workflows.

### 3. Fill in from the plan and profile

| Field | From |
|---|---|
| `workflow_id`, `scenario`, `legal_class` | The plan workflow entry, unchanged |
| `name`, `objective`, `expected_outcome` | Keep the skeleton's generic wording or sharpen it; no platform names, no invented facts |
| `audience.business_model` | The profile |
| `consent.by_market` | One array entry per profile market, copied from the plan's `consent_by_market` (market, basis, evidence, review flag) |
| `consent.footer_requirements` | The plan's `footer_requirements` for this workflow |
| `consent.unsubscribe` | `required` for commercial workflows and wherever the footer requires an unsubscribe link |
| `steps[].email_id` | The plan's `email_ids`, each sent by exactly one step |
| `provenance` | Keep `scenario_library_version` and `skeleton`; set `generated_by` to `email-workflow-generator@1.0.0` |

### 4. Trigger

Set `trigger.availability` from the catalogue for the profile's commerce platform
(`events[name].platforms[<platform>].availability`, otherwise `default_availability`).
For a derived event keep the `derivation` block and complete it. If the availability is
`custom` or `unknown`, list the event under `integration.custom_events`, describe the
instrumentation work in `integration.notes`, and set `status` to
`blocked_on_integration`. Time rules: `references/time-handling.md`.

### 5. Entry filter, guard and exit conditions

Write every condition in the condition language and in nothing else
(`references/condition-language.md`). Concepts: `references/workflow-model.md`.

- **Guard.** Every commercial workflow requires `consent.marketing_email` to be `true` and `recipient.suppressed` to be `false`. A transactional workflow requires only `recipient.suppressed` to be `false`; it never depends on marketing consent.
- **Exit conditions.** Every workflow whose trigger is an abandonment or reminder event (`requires_exit` in the catalogue) has at least one, taken from the plan scenario's exit condition (for example, the order was placed).
- **Entry filter.** Conditions checked once, at trigger time.

### 6. Steps

Steps are `wait`, `send_email`, `branch` and `exit`. Set `start_at`; give every path an
`exit` step; put a `wait` before any second or later send.

Use the timings of the plan: each plan timing `id` is the ID of the wait step it
belongs to. Give every wait a `timing_source`:

| Plan timing basis | `timing_source` |
|---|---|
| `vendor_recommendation` | `{ "kind": "vendor_recommendation", "evidence": "<source ID>" }` |
| `assumption`, confirmed at Gate 2 | `{ "kind": "assumption", "confirmed": true }` |
| `assumption`, not confirmed | `{ "kind": "assumption", "confirmed": false }` — and tell the operator; the validator warns until it is confirmed |
| `operator` | `{ "kind": "operator" }` |

Never mark a timing confirmed that the operator has not confirmed, and never record an
assumption as a vendor recommendation. Skeleton waits whose note says "Placeholder"
have no library value at all: use the operator's value or leave them unconfirmed.

### 7. Variables

Declare every value any email of this workflow may display, including `store.name`,
`store.postal_address`, `unsubscribe_url` and `preferences_url` when the footer needs
them. For each: `path`, `type`, `required`, `fallback` (optional variables), `source`
(`event`, `customer_profile`, `store`, `computed`), `pii` (`none`, `personal`,
`sensitive`), `context` (where it may appear), and a synthetic `example`. Array
variables list their `items`.

Declare only what the trigger event, the customer profile or the store settings can
plausibly supply. A `computed` variable needs a `description` of how it is computed.
Anything else the emails would like to show goes into `integration.notes` as a need,
not into `variables`. Never use real customer data as an example.

Skeleton examples are generic. Replace the examples of `store.*` variables with the
store's own values from the profile (`store.name` ← business name, `store.postal_address`
← the sender's postal address when it is `user_provided` or `verified`, `store.url` ←
the website URL): previews render these, and a preview that says "Example Store" misleads
the reviewer. Customer and order examples stay synthetic.

### 8. Run-time policy

- `entry.dedupe_key`: the path of a declared variable that identifies the trigger subject (for example `checkout.id`).
- `entry.reentry`: `policy` and `scope`; `after_interval` needs `min_interval`.
- Commercial workflows only: `frequency` (keep `respect_global_cap: true`) and, when the operator has given or confirmed allowed hours, `send_window` with an IANA `fallback_timezone`. Transactional workflows have neither.
- `priority` or `mutually_exclusive_with` when another workflow shares the trigger event.
- `error_handling`: keep the skeleton's policy (`late_wake.then` is `exit`); the idempotency key is `{workflow_id}:{step_id}:{<dedupe key>}`.
- `integration`: `required_events` (trigger, derivation and exit events), `required_capabilities`, `notes`.
- `frequency.respect_global_cap: true` means the send counts against, and waits for, the client's global cap of marketing emails; quiet hours always apply to commercial sends. Neither is ever a drop.

**Plugin runtime target** (the plan has `runtime_profile`). The workflow must also pass
`node kit/cli.mjs validate runtime --store <store_id>` (rules RT-01 … RT-19,
`references/validation-rules.md`). In practice: no `send_window`, `priority`,
`mutually_exclusive_with`, `audience.segment`, `min_gap_between_marketing_emails` or
`min_interval` (the client sets quiet hours and the cap in their admin); no
`trigger.derivation` on cart, checkout or browse abandonment (the client's inactivity
setting derives it); `trigger.derivation.inactive_days` / `unengaged_days` (30–365) on
win-back and sunset; exit conditions only the canonical `order_placed` (since
`trigger_time`, match `customer.id`) and only where the profile allows it; declare only
runtime built-ins for the trigger, and make non-guaranteed ones optional with a fallback.
A variable the runtime never supplies (for example `store.collection_url`) passes the
authoring rules but exits every send at send time: RT-12 is critical for that reason.

### 9. Summarise and validate

    node kit/cli.mjs workflow summarize --store <store_id>
    node kit/cli.mjs validate workflows --store <store_id>
    node kit/cli.mjs validate runtime --store <store_id>    # only when the plan has runtime_profile

`workflow summarize` derives `sequence_summary` from the steps; never write it by hand.
Fix critical findings and re-run both commands, at most three rounds per workflow
(`references/validation-rules.md` explains each rule ID). Warnings do not block; report
them.

### 10. Index and record

Write `workflows/README.md`: one table row per workflow (ID, scenario, trigger event
and availability, emails in order, legal class, status) and a short list of open
points — unconfirmed timings, markets flagged for review, integration work. Then:

    node kit/cli.mjs manifest record --store <store_id> --stage workflows

### Changing one workflow

Edit only that file. Increment its `revision`. Run step 9. A changed delay alters
neither `sequence_summary` nor any other file; if the operator gave the new value, set
that wait's `timing_source` to `{ "kind": "operator" }`. A change that adds or removes
an email belongs to the planner first.

### Never

- Write platform or vendor names into a workflow file.
- Write a condition as free text, or use an event that is not in the catalogue.
- Invent variables to make copy easier.
- Add a send window, a frequency cap or a marketing-consent guard to a transactional workflow.
- Hand-write `sequence_summary`, or change `workflow_id` after the file exists.

## Validation

`validate workflows` must exit 0 (no critical finding). It runs schema validation and
the semantic rules WF-01 to WF-14 of the canonical model plus WFX-01 to WFX-11. In short:

- file name equals `workflow_id`; IDs are unique; every step is reachable and every path ends in an exit; no cycles;
- every email in the plan is referenced by exactly one send step, in the workflow the plan assigns it to;
- every event is in the catalogue; every condition fact is a declared variable or a built-in, with an operator that fits its type;
- commercial workflows have a consent basis for every market, a marketing-consent guard, a re-entry policy and a deduplication key;
- abandonment and reminder triggers have an exit condition;
- every wait has a `timing_source`; durations are positive ISO 8601, at most one year; time zones are IANA identifiers;
- transactional workflows have no send window, frequency cap or marketing-consent guard;
- `sequence_summary` matches the steps.

## Failure handling

| Situation | What to do |
|---|---|
| Plan missing or not approved | Stop; name `email-strategy-planner` and Gate 2 |
| A needed event is not in the catalogue | Do not invent one. Do not write that workflow; report the gap and suggest a catalogue addition (a toolkit change, not something to do during a run) |
| A semantic rule still fails after three rounds | Leave the file, report its findings, continue with the other workflows; `manifest record` marks the stage `failed` and records the valid files |
| The operator asks for logic the condition language cannot express | Explain the limit; offer the nearest expressible form; note the request under open points in `workflows/README.md` |
| A hand-edited workflow is `modified` | Validate it as it is. If valid, record it; if not, report the findings and ask |
| A business-day delay but no `business_calendar` in the profile | Keep the delay; report that `business-discovery` must record working days and time zone |
| Exit code 2 from a command | Report what is missing and the fix command once; do not retry in a loop |

## Human approval

None of its own. Timings were shown and confirmed at Gate 2. If a timing is still an
unconfirmed assumption, or a timing changed after the gate, say so in the report so
that the orchestrator can ask the operator.

## Definition of done

Every plan workflow in scope has a file named after its `workflow_id`; `validate
workflows` reports no critical finding; `workflows/README.md` is written; the stage is
recorded. Running the skill again on an unchanged plan changes no file.

## References

- `references/workflow-model.md` — read before step 3: the concepts and every field of a workflow file.
- `references/condition-language.md` — read before writing any condition: grammar, operators, examples and anti-examples.
- `references/time-handling.md` — read when writing durations, business-day delays, send windows or date-based triggers.
- `references/validation-rules.md` — read when `validate workflows` reports a finding: what each rule ID means and how to fix it.
- `assets/skeletons/INDEX.md` — read in step 2: which skeleton belongs to which plan workflow, and what each leaves open.
- `assets/skeletons/<name>.workflow.json` — the skeleton files, one per library workflow.

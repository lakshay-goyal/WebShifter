---
name: email-strategy-planner
description: Produces plan/email-plan.json for an e-commerce store — which predefined email automation scenarios to include or exclude and why, plus a legal class (transactional or commercial) and presentation tier for every planned email, with consent basis per target market. Use after the business profile is approved, when scenarios are added or removed, or when markets or consent rules change.
compatibility: Requires the email-kit toolkit in kit/ (Node.js 22.22+). No network access needed.
metadata:
  version: "1.0.0"
  stage: plan
  short-description: Choose email scenarios and classify each email
---

# Email strategy planner

## Purpose

Decide which scenarios from the fixed scenario library this store gets, and classify
every planned email on two independent axes: legal class and presentation tier. Record
the reason for every decision, the consent basis for every workflow and market, and
every timing that still needs the operator's confirmation. The plan is what the
operator approves at Gate 2; workflows, copy and templates are all built from it.

## When to use

- The business profile is approved and `outputs/<store_id>/plan/email-plan.json` is missing or stale.
- The operator adds, removes or excludes a scenario ("they don't want browse abandonment").
- Markets, consent model, platform or business model changed in the profile.
- The operator asks which email flows the store should have, or how an email is classified.

Do not use to write workflow files (`email-workflow-generator`), copy (`email-copywriter`)
or the profile (`business-discovery`). Do not use for scenarios outside the library or
for anything generated at send time.

## Inputs

| Input | Required | Path |
|---|---|---|
| Business profile, approved at Gate 1 | Yes | `outputs/<store_id>/business-profile.json` |
| Site snapshot (platform signals, product categories) | Optional | `outputs/<store_id>/site/site-snapshot.json` |
| Operator's requested and excluded scenarios | Optional | Profile → `requirements`, or the conversation |
| Event catalogue | Yes | `kit/catalogue/events.json` |
| Platform capabilities | Yes | `kit/catalogue/capabilities.json` |
| Existing plan, when changing one | If present | `outputs/<store_id>/plan/email-plan.json` |

## Outputs

- `outputs/<store_id>/plan/email-plan.json` — schema `urn:emailkit:email-plan` (`kit/schemas/email-plan/`)
- `outputs/<store_id>/plan/plan-summary.md` — the same decisions as tables, for the operator

Write nothing outside `outputs/<store_id>/plan/`.

## Procedure

### 1. Preflight

    node kit/cli.mjs manifest status --store <store_id> --stage plan

If the profile is missing or not approved, stop and say that `business-discovery` and
Gate 1 come first. If a plan already exists, read it: you are changing it, not
replacing it (see step 10).

### 2. Read the profile

Read these parts of `business-profile.json` and nothing else: `business_model`,
`platform`, `markets`, `languages`, `consent`, `requirements`, `integrations`,
`design_direction`, and from `facts` only each fact's `id`, `category` and `status`.
Copy `store_id`, business model, platform, markets and languages into the plan header
exactly as the profile has them. Record `scenario_library_version` from
`references/scenario-library.md`.

If the commerce platform is unknown, plan against the generic capability set and
record every event's availability as `unknown`.

### 3. Decide every scenario

Open `references/scenario-library.md`, then the table for the business model:
`references/scenario-library-b2c.md`, `references/scenario-library-b2b.md`, or both.

Give **every** scenario in the library a decision and a one-sentence reason — including
the ones that belong to the other business model (`excluded`, "Business model is B2C.").

| Decision | When |
|---|---|
| `included` | Prerequisites are met, the trigger event is available on the platform (`native` or `derivable`, or confirmed by the operator), and the operator has not excluded it |
| `excluded` | The operator excluded it (reason "Operator exclusion."), it does not fit the business model, or a prerequisite cannot be met |
| `blocked_on_integration` | It fits, but the trigger is `custom` or `unknown` on the platform and not confirmed, or a data prerequisite is missing; say what is needed |
| `blocked_on_runtime` | The package targets the agency plugin runtime (`runtime_profile` is set) and that runtime does not execute the trigger; list no workflows or emails, name the missing trigger in the reason |

**Agency plugin runtime.** When the brief or profile says the package ships with an
agency boilerplate (Shopify app or WordPress module), set `"runtime_profile": "email/2"`
in the plan. The runtime executes only the triggers in
`agents/contracts/email/runtime-profile.v2.json` (`customer.login`, `customer.created`,
`customer.subscribed`, `cart.abandoned`, `checkout.abandoned`, `order.placed`,
`fulfillment.shipped`, `customer.inactive`, `customer.unengaged`, `customer.birthday`,
`inventory.back_in_stock`, `product.viewed`). Every other scenario (price drop, review
request, shipping out-for-delivery or delivered, loyalty, B2B quote and invoice flows,
verification and password reset, …) is `blocked_on_runtime`, not emitted; `validate plan`
reports **PLAN-13** until it is. Win-back and sunset need the inactivity window in days
(30–365) as a timing to confirm at Gate 2.

Look up each trigger event in `kit/catalogue/events.json`
(`events[name].platforms[<commerce platform>].availability`, otherwise
`default_availability`). Never use an event that is not in the catalogue.

A scenario the operator requested is never `excluded`; a scenario the operator excluded
is always `excluded`.

### 4. List workflows and emails

For each included scenario, add one workflow per row of its "Skeletons" column: a
workflow has exactly one trigger event and one legal class, so a scenario with several
triggers or mixed classes becomes several workflows. Name each `wf_<skeleton name>`.

For each workflow list its emails with stable IDs `em_<scenario>_<n>`, a one-sentence
purpose, the languages, and the classification inputs: `function`, `sender_persona`,
`desired_action`, `urgency`, `module_count`, `has_offer` (and `sequence_position`,
`needs_product_imagery` where they matter). Field-by-field guide: `references/plan-format.md`.

Set `has_offer: true` only when the profile holds an offer fact (discount, promotion,
coupon code, free-shipping threshold or price) that is `user_provided` or `verified`.
Otherwise plan the email without the offer and list the offer under `operator_supplies`.

### 5. Classify: legal class

Apply the decision procedure in `references/classification-rules.md` in order; the first
test that matches wins. Record `legal_class` and `legal_test_applied`. All emails of a
workflow share its legal class; if they would not, split the workflow.

### 6. Classify: presentation tier

Apply the tier rules in the same file in order, then the modifiers. Record
`presentation_tier`, `tier_rule_applied` and, if a modifier changed the result,
`tier_modifier` in a few words. Do not override an unexpected tier silently: if the
operator wants a different tier, record `tier_override` (`from`, `reason`) so that
Gate 2 shows it. `transactional` with `T3` is never allowed.

### 7. Consent basis and footer requirements

For each workflow and each market in the profile, look up the row in
`references/compliance-matrix.md` and record `basis`, `evidence` (the source ID) and
`review_required` under `consent_by_market`.

- A market outside the launch matrix (US, UK, Canada, Germany), or any row tagged [U]:
  use the strictest known basis (`express_opt_in`) and set `review_required: true`.
- `abandoned_checkout` for Germany or Canada: `express_opt_in` with `review_required: true`.
- Add one entry to `compliance_flags` for every `review_required: true`.
- Record `footer_requirements` per workflow from the same file.

This applies recorded rules. It is not legal advice; say so in the summary.

### 8. Timings

For every delay a workflow will have, add a `timings` entry: `id` (the wait step it
belongs to, `wait_1`, `wait_2`, …, or `trigger_offset`), `value` as an ISO 8601
duration, `basis`, `evidence` and `confirmed`.

- `vendor_recommendation` only where the library row carries [V] and a source ID; cite that ID.
- `assumption` where the library row carries [A], or gives no value; `confirmed: false`.
- `operator` when the operator gave the value; `confirmed: true`.

Never turn an assumption into a vendor recommendation. `confirmed` becomes `true` only
when the operator confirms the value at Gate 2.

### 9. What the operator must supply

List under `operator_supplies` everything an included scenario needs that the profile
does not hold with status `user_provided` or `verified`: offer details, loyalty or
referral programme rules, consumption periods, reorder cycles, the business calendar
for business-day delays. Mark each `missing` or `supplied` and name the scenarios,
workflows or emails it is `needed_for`. Put open points that are not supplies under
`open_questions`, and plain statements of what was assumed under `assumptions`.

### 10. Changing an existing plan

Keep every existing workflow ID and email ID and its meaning. Add new entries for new
scenarios; change a decision to `excluded` rather than deleting the scenario; never
reuse an ID for a different purpose. Unchanged inputs must produce an unchanged file.

### 11. Validate, summarise, record

    node kit/cli.mjs validate plan --store <store_id>

Fix findings and re-run, at most three rounds (`references/plan-checks.md` explains
each check ID). Then write `plan/plan-summary.md` with, in this order: one sentence
with the number of workflows and emails; a table of scenarios (decision, reason); a
table of emails (ID, purpose, legal class, tier); "Assumed timings to confirm"; "Needs
legal review" with the sentence "This plan applies recorded rules and is not legal
advice."; "Needed from you". Then:

    node kit/cli.mjs manifest record --store <store_id> --stage plan

### Never

- Invent an event, a scenario, an offer, a programme rule or a timing source.
- Mark an unverified compliance rule as settled, or drop a `review_required` flag.
- Classify by feel: every class and tier carries the number of the rule that decided it.
- Plan `transactional` with `T3`, or put two legal classes in one workflow.
- Change the meaning of an existing email ID.

## Validation

`validate plan` must exit 0. It checks the schema and rules PLAN-01 to PLAN-12:

- every library scenario has a decision and a reason;
- scenarios, workflows and emails reference each other correctly, one legal class per workflow;
- trigger events exist in the catalogue;
- legal class and tier agree with the recorded rule numbers and inputs; no `transactional` + `T3`;
- every commercial workflow has a consent basis for every profile market; markets outside the launch matrix carry `review_required`;
- timings are listed with a basis; vendor recommendations cite the library's source;
- nothing depends on a missing protected fact without being listed under `operator_supplies`;
- the plan header agrees with the profile, including operator exclusions.

Informational findings (assumed timings awaiting confirmation) do not block; they are
the list to show at Gate 2.

## Failure handling

| Situation | What to do |
|---|---|
| Profile missing or not approved | Stop; name `business-discovery` and Gate 1 |
| Platform unknown | Plan against the generic capability set; mark all events `availability: unknown`; flag it under `open_questions` |
| Market not in the compliance matrix | Use `express_opt_in`; set `review_required: true`; add a compliance flag |
| Operator requests a scenario whose prerequisite is missing | Decide `blocked_on_integration`; state what is needed |
| A needed event is not in the catalogue | Do not invent one; decide `blocked_on_integration` and report the gap (a catalogue addition is a toolkit change) |
| Classification rules give an unexpected tier | Keep the rule result, or record `tier_override` with a reason for Gate 2 |
| A protected fact is `needs_confirmation` | Plan without it; list it under `operator_supplies` |
| `validate plan` still failing after three rounds | `node kit/cli.mjs manifest record --store <store_id> --stage plan --failed --reason "<findings>"`; report the findings |
| The plan file was edited by hand (`modified`) | Validate it as it is; ask before overwriting |

## Human approval

**Gate 2 — plan approval.** After recording, show the operator, in this order and
nothing else: the number of workflows and emails; scenarios with decision and reason;
emails with legal class and tier; assumed timings to confirm; workflows and markets
that need legal review; scenarios `blocked_on_runtime` with the trigger the plugin
runtime lacks; what is needed from them. Ask: "Approve this plan, or tell me
what to change." Apply changes through this procedure and validate again. When the
operator approves, first record each timing they confirmed or replaced (`confirmed: true`,
or `basis: "operator"` with their value), validate and record the stage again. The
approval is then recorded with:

    node kit/cli.mjs manifest approve --store <store_id> --gate plan --by <name>

Workflow generation does not start before that.

## Definition of done

`plan/email-plan.json` validates with no critical finding; `plan/plan-summary.md` is
written; the stage is recorded; the operator has been shown Gate 2. Running the skill
again on unchanged inputs changes no file.

## References

- `references/scenario-library.md` — read first in step 3: how to read the library, its version, and which table to open.
- `references/scenario-library-b2c.md` — read when the business model is `b2c` or `both`: B2C and shared scenarios.
- `references/scenario-library-b2b.md` — read when the business model is `b2b` or `both`: B2B scenarios.
- `references/classification-rules.md` — read before steps 5 and 6: legal class tests, tier rules, modifiers, tier constraints.
- `references/compliance-matrix.md` — read before step 7: consent basis and footer elements per market, with evidence tags.
- `references/plan-format.md` — read when writing the JSON: every field, with an example.
- `references/plan-checks.md` — read when `validate plan` reports a finding: what each check ID means and how to fix it.

# Plan checks

Read when `node kit/cli.mjs validate plan --store <store_id>` reports a finding. The
command runs schema validation (`SCHEMA`) and then the rules below, implemented in
`kit/lib/rules/plan.mjs`. The PRD numbers no plan rules; the `PLAN-` IDs are this
toolkit's, one per item of the planner's validation checklist (blueprint §3.4).

Exit code 0 means no critical finding. Warnings and informational findings are listed
but do not block recording.

| ID | Checks | Severity | Typical fix |
|---|---|---|---|
| `SCHEMA` | The file is valid against `urn:emailkit:email-plan` | critical | Correct the field named by the pointer |
| `PLAN-01` | Every scenario of the library has a decision and a reason | critical | Add the missing scenario with `excluded` and a reason, or include it |
| | The recorded `scenario_library_version` is the installed one; a scenario ID is in the library; a B2B scenario is not included in a B2C plan | warning | Re-evaluate against the installed library; use library IDs |
| `PLAN-02` | An included scenario lists workflows; an excluded one lists none; every listed workflow is defined, names the same scenario, and belongs to exactly one scenario | critical | Make `scenarios.*.workflow_ids` and `workflows.*.scenario` agree |
| | Workflow IDs start with `wf_<scenario>` | warning | Rename before anything is generated from the plan |
| `PLAN-03` | Every email listed by a workflow is defined and names that workflow; every email belongs to exactly one workflow; an email has its workflow's legal class; email languages are plan languages | critical | Make `workflows.*.email_ids` and `emails.*.workflow_id` agree; split a workflow with mixed classes |
| | Email IDs follow `em_<scenario>_<n>` | warning | Rename before anything is generated from the plan |
| `PLAN-04` | Every trigger event exists in `kit/catalogue/events.json` | critical | Use a catalogue event, or decide `blocked_on_integration` and report the gap |
| | `availability` equals the catalogue's value for the commerce platform; the trigger is the library's trigger for the scenario | warning | Copy the catalogue value; note why a trigger differs |
| `PLAN-05` | Legal class agrees with the rules where the inputs decide it: tests 1–3 give `transactional` and 4–6 `commercial`; a security function (`function` one of `authentication`, `verification`, `password_reset`, `security_alert`, `one_time_code`) is test 1; an email with `has_offer: true` is not transactional; a scenario the library classes commercial is not planned transactional | critical | Re-apply the decision procedure in order |
| `PLAN-06` | Tier agrees with the rules where the inputs decide it: transactional email uses rule 1 or 2; commercial email uses rule 3, 4 or 5; a security function uses rule 1; rule 3 needs a named person or team and no product imagery; rule 4 needs two or more modules; a tier that differs from the rule's tier (1→T1, 2→T1, 3→T4, 4→T3, 5→T2) is explained by a `tier_modifier` that PRD §12.3 allows for these inputs, or by a `tier_override`; T3 needs rule 4, is not used in a B2B plan and not with high urgency unless overridden | critical | Re-apply the tier rules and modifiers; record the modifier, or an override with a reason |
| | `tier_override.from` is the tier the rules gave | warning | Record the rule's tier as `from` |
| `PLAN-07` | No email is `transactional` with tier `T3`; no override lifts this | critical | Use T1 |
| `PLAN-08` | Every commercial workflow has a consent basis for every profile market; the basis is never `not_required`; for a launch market it is one the matrix supports; `corporate_subscriber_exempt` is not used for a B2C audience; `needs_review` carries `review_required`; `abandoned_checkout` for Germany or Canada is `express_opt_in` with `review_required: true` | critical | Look the market up in `compliance-matrix.md` |
| | A transactional workflow has an entry for every market | warning | Add the entry (`not_required`, with the source) |
| `PLAN-09` | A market outside the launch matrix (US, UK, Canada, Germany) carries `review_required: true` on every workflow | critical | Set the flag |
| | Such a market uses `express_opt_in` or `needs_review` for commercial workflows; every `review_required` has a `compliance_flags` entry; flags name workflows that exist | warning | Use the strictest basis; add the flag |
| `PLAN-10` | A workflow with two or more emails lists its timings; timing IDs are unique; values are positive ISO 8601 durations of at most one year; a `vendor_recommendation` cites a source, and that source is the one the library gives for the scenario — a timing the library marks [A] or leaves to business data is never recorded as a vendor recommendation | critical | List the delays; record the basis the library gives |
| | An assumed timing is not yet confirmed | info | Nothing to fix: this is the list to show at Gate 2 |
| `PLAN-11` | An included scenario that needs a protected fact (`loyalty_referral`: programme rules) has that fact as `user_provided` or `verified` in the profile, or the plan lists it under `operator_supplies` as missing; an email with `has_offer: true` is backed by an offer fact with an allowed status | critical | Plan without the offer or fact and list it under `operator_supplies` |
| | `operator_supplies.needed_for` names IDs that exist in the plan | warning | Use scenario, workflow or email IDs |
| `PLAN-12` | The plan header (store, business model, markets, languages, platform) equals the profile; a scenario the operator excluded is `excluded`; a scenario the operator requested is not `excluded` | critical | Copy the header from the profile; follow the operator's requirements |

What the checks cannot see: whether a reason is true, whether a prerequisite is really
met, whether `function` and `desired_action` describe the email honestly, and whether a
basis fits how the store collects addresses. Those are the judgments Gate 2 exists for.

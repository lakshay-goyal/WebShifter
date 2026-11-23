# Scenario library — how to read it

Read this before deciding scenarios (procedure step 3). Then open the table for the
business model:

- `scenario-library-b2c.md` — B2C and shared scenarios (23). Open for `b2c` and `both`.
- `scenario-library-b2b.md` — B2B scenarios (7). Open for `b2b` and `both`.

Library version: **1.0.0**. Record it as `scenario_library_version` in the plan.

The library is PRD §11.3, unchanged. The toolkit holds the same list in machine-readable
form (`kit/lib/plan-scenarios.json`); `validate plan` checks the plan against it, and a
toolkit test keeps the two in step. The library is fixed: a scenario that is not in it
cannot be planned, and neither file may be edited during a run.

## Evidence tags

The tags mean what they mean in the PRD. Carry them into the plan; never drop or upgrade one.

| Tag | Meaning | In the plan |
|---|---|---|
| [V] plus a source ID such as [KL-10] | Verified on a primary source on 2026-11-11; here, a vendor's timing recommendation | `basis: "vendor_recommendation"`, `evidence: "<source ID>"` |
| [A] | An assumption made by the PRD | `basis: "assumption"`, `confirmed: false` until the operator confirms it at Gate 2 |
| [U] | Unverified; must be re-checked before it drives a decision | Flag for the operator; never state it as settled |
| No tag, timing "immediate" | No delay | No timing entry |
| No tag, timing from business data | The business must supply the value | `basis: "assumption"`, `confirmed: false`, and an `operator_supplies` item — or `basis: "operator"` once supplied |

Source IDs used by the library: [KL-2] abandoned cart flows, [KL-10] welcome series,
[KL-11] browse abandonment, [KL-12] win-back, [KL-13] replenishment (Klaviyo help
centre); [BR-6] Brevo help centre; [SH-15] Shopify marketing automation. They resolve in
PRD Appendix A.

**No vendor in scope publishes B2B timings [U].** Every B2B timing is therefore an
assumption [A] and is shown to the operator at Gate 2.

## Columns

| Column | How to use it |
|---|---|
| Scenario ID | The key under `scenarios` in the plan. Email IDs are `em_<scenario ID>_<n>`. |
| Trigger event | A canonical event from `kit/catalogue/events.json`. Look up its availability for the store's commerce platform. Several events mean several workflows. |
| Default sequence | The default number of emails and delays, with its evidence tag. You may adjust it; say why in the scenario's `reason` or the workflow's `notes`. Where it gives a range, pick a value inside the range and list it under `timings`. |
| Exit condition | What ends a run early. The workflow generator turns it into `exit_conditions`. |
| Legal class | The library's class. It is a starting point: apply the decision procedure in `classification-rules.md` to each email and record the test that decided it. A scenario the library classes "Commercial" is never planned as transactional. |
| Prerequisites | What must be true for `included`. If the operator wants the scenario but a prerequisite is missing, decide `blocked_on_integration` and say what is needed. |
| Skeletons | One workflow per skeleton, named `wf_<skeleton>`. The files are in `skills/email-workflow-generator/assets/skeletons/`. |

## Deciding

1. Operator exclusion (profile → `requirements.excluded_scenarios`, or said in the conversation): `excluded`, reason "Operator exclusion."
2. Wrong business model: `excluded`, reason "Business model is B2C." (or B2B).
3. Trigger event availability on the platform (catalogue): `native` or `derivable` → can be `included`. `custom` → the storefront must emit the event: decide `blocked_on_integration` and say what must be instrumented, unless the profile's `integrations` already lists the event. `unknown` → the catalogue has no record for this platform [U]: treat it as `custom` and flag it; include the scenario only if the operator confirms that the platform supplies the event, and say so in the reason. Always copy the catalogue's availability value into the plan.
4. Prerequisites in the row: met → `included`; not met → `excluded`, or `blocked_on_integration` if the operator asked for the scenario.
5. A scenario that needs a fact the profile does not hold as `user_provided` or `verified` (offer details, programme rules, consumption period, reorder cycle) may still be included: plan it without the fact and list the fact under `operator_supplies`. `loyalty_referral` is the strict case — the library requires programme rules that are `user_provided`.

When the operator states no requirements, the PRD defaults to "the recommended set for
the business model" (§9.1) without listing that set. This skill reads it as every
scenario of the business model whose prerequisites are met [R]. Gate 2 shows the result;
the operator removes what they do not want.

## Timings the library leaves open

- `welcome_series`: "Immediate, +3 days, +4 days" — the library does not say whether the offsets are counted from sign-up or from the previous email. Choose one reading, record it in the timing's description, and let the operator confirm it.
- `winback`: three emails; only the first has a timing rule (slightly after the average repurchase cycle, which the business's order history gives). The intervals between the emails are not in the library: list them as assumptions for the operator to set.
- `replenishment`, `b2b_reorder_reminder`: the delay comes from the consumption period or reorder cycle the business supplies. The library's "day 25 of a 30-day supply" is an example, not a default.
- `b2b_payment_reminder`: −3 days and +7 days are offsets from the invoice due date [A]; list them as timings with the ID `trigger_offset`.
- `sunset`: the engagement period that defines "unengaged" is not in the library; list it under `operator_supplies`.

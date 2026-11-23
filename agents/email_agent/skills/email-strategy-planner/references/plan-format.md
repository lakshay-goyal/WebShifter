# Plan format

Read when writing `plan/email-plan.json` (procedure steps 2 to 9). The schema is
`kit/schemas/email-plan/1-0-0.schema.json`; this file says what each field is for.

## Header

| Field | Value |
|---|---|
| `schema` | `"urn:emailkit:email-plan"` |
| `schema_version` | `"1-0-0"` |
| `store_id` | From the profile |
| `scenario_library_version` | From `scenario-library.md` |
| `business_model` | `b2c`, `b2b` or `both` — the profile's value |
| `platform` | `{ "commerce": …, "email": … }` — the profile's values; leave the object out if the platform is unknown |
| `markets` | The profile's markets (ISO 3166-1 alpha-2, for example `US`, `GB`, `CA`, `DE`) |
| `languages` | The profile's languages |

The header must equal the profile. If the profile is wrong, it is corrected by
`business-discovery`, not here.

## `scenarios`

One key per library scenario — all thirty.

```json
"abandoned_checkout": {
  "decision": "included",
  "reason": "Email is captured at checkout; consent basis recorded per market.",
  "workflow_ids": ["wf_abandoned_checkout"]
},
"browse_abandonment": { "decision": "excluded", "reason": "Operator exclusion." }
```

`decision` is `included`, `excluded` or `blocked_on_integration`. `reason` is one
sentence. `workflow_ids` is required for `included`, optional for
`blocked_on_integration`, absent for `excluded`. `prerequisites` (optional) lists
`{ "name", "met": true | false | null, "note" }` when it helps the operator see why.

## `workflows`

One key per workflow, `wf_<skeleton name>`.

```json
"wf_abandoned_checkout": {
  "scenario": "abandoned_checkout",
  "name": "Abandoned checkout recovery",
  "legal_class": "commercial",
  "trigger_event": "checkout.abandoned",
  "availability": "native",
  "consent_by_market": {
    "US": { "basis": "opt_out_regime", "evidence": "LG-1", "review_required": false },
    "CA": { "basis": "express_opt_in", "evidence": "LG-5", "review_required": true,
            "note": "Abandoned checkout for Canada is flagged for legal review." }
  },
  "email_ids": ["em_abandoned_checkout_1", "em_abandoned_checkout_2"],
  "timings": [
    { "id": "wait_1", "description": "Delay before the first reminder", "value": "PT1H",
      "basis": "vendor_recommendation", "evidence": "KL-2", "confirmed": true },
    { "id": "wait_2", "description": "Delay before the second reminder", "value": "P1D",
      "basis": "vendor_recommendation", "evidence": "KL-2", "confirmed": true }
  ],
  "footer_requirements": ["sender_identity", "postal_address", "unsubscribe_link", "preferences_link"]
}
```

| Field | Notes |
|---|---|
| `trigger_event` | A catalogue event. One per workflow. |
| `availability` | `native`, `derivable`, `custom` or `unknown`, copied from the catalogue for the commerce platform |
| `consent_by_market` | An object keyed by market, with an entry for every market in the header |
| `email_ids` | In sending order |
| `timings` | One entry per delay. `id` is the wait step it will become (`wait_1`, `wait_2`, …) or `trigger_offset`. `value` is a positive ISO 8601 duration of at most one year. Add `"calendar": "business_days"` for business-day delays. `basis` is `vendor_recommendation` (with `evidence`), `assumption` or `operator`. `confirmed` is `false` for an assumption until the operator confirms it. A workflow with one immediate email has an empty list. |
| `footer_requirements` | From `compliance-matrix.md` §4 |
| `notes` | Optional; why a library default was changed |

## `emails`

One key per email, `em_<scenario>_<n>`. An ID is never reused for a different purpose.

```json
"em_abandoned_checkout_1": {
  "workflow_id": "wf_abandoned_checkout",
  "purpose": "Remind the shopper what they left and give a direct way back.",
  "legal_class": "commercial",
  "legal_test_applied": 4,
  "classification_inputs": { "function": "recovery", "sender_persona": "brand",
    "desired_action": "return_to_checkout", "urgency": "medium", "module_count": 1,
    "has_offer": false, "sequence_position": 1 },
  "presentation_tier": "T2",
  "tier_rule_applied": 5,
  "languages": ["en"],
  "motion": "none"
}
```

Optional: `tier_modifier` (text), `tier_override` (`{ "from", "reason" }`), `modules`
(a list of content modules for T2 and T3 emails, in order, for the copywriter), `notes`.
Inputs and rules: `classification-rules.md`.

## Lists for Gate 2

| Field | Content |
|---|---|
| `operator_supplies` | `{ "item", "needed_for": [scenario, workflow or email IDs], "status": "missing" \| "supplied" }` |
| `assumptions` | Plain sentences: what was assumed and where |
| `compliance_flags` | `{ "workflow_id", "market", "reason" }` — one for every `review_required: true` |
| `open_questions` | Plain sentences: what the operator still has to decide |

## What does not belong in the plan

Step logic, conditions, variables, copy, subject lines, design choices, platform-specific
names, and timestamps. The plan names what will exist and how it is classified; later
stages fill it in.

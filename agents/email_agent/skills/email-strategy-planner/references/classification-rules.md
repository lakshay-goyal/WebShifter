# Classification rules

Read before classifying emails (procedure steps 5 and 6). Also read by
`email-quality-auditor`. Source: PRD §12.1–12.4, unchanged. Evidence tags as in the PRD:
[V] verified with source ID, [U] unverified, [A] assumption, [R] the PRD's recommendation.

Every planned email gets two independent labels. Neither is derived from the other.

- **Legal class** — `transactional` or `commercial`. Decides consent, footer and unsubscribe requirements.
- **Presentation tier** — `T1` to `T4`. Decides layout, imagery and the number of calls to action.

A plain, personal-looking win-back email is `commercial` + `T4`. A branded order
confirmation is `transactional` + `T1`. **`transactional` + `T3` is prohibited.**

## 1. Legal class

**Definition.** An email is `transactional` when its primary purpose is to complete,
confirm or service a transaction or account the recipient already has, or to protect
their security. Everything else is `commercial`.

**Decision procedure.** Apply in order; the first match wins. Record the number as
`legal_test_applied`.

| # | Test | Result |
|---|---|---|
| 1 | Does the email deliver a security or authentication function (one-time code, verification, password reset, security alert)? | `transactional` |
| 2 | Does it confirm or report the status of an order, payment, shipment, refund, return, subscription or invoice that already exists? | `transactional`, subject to test 5 |
| 3 | Does it give legally or contractually required information about an existing relationship (policy change, recall, account notice)? | `transactional`, subject to test 5 |
| 4 | Does it invite, encourage or remind the recipient to buy, return, review, refer or engage? | `commercial` |
| 5 | **Mixed-content test.** Does the subject line promote something, or does any promotional block appear before the transactional content, or does promotional content make up a substantial part of the body? | `commercial` |
| 6 | None of the above | `commercial` (the safe default) |

Tests 4 and 5 implement the US "primary purpose" rule and the UK "actively promotes"
rule [V][LG-1][LG-4]. Abandoned-cart, browse-abandonment, win-back, cross-sell and
review-request emails are classed `commercial`; the FTC guide does not name them
individually, so this is a conservative reading [U].

**Default policy [R].** Transactional emails contain no promotional blocks. If the
operator explicitly wants a cross-sell block in an order confirmation, the email is
reclassified `commercial` (test 5), gains the commercial footer, moves to a commercial
workflow, and the change is shown at Gate 2.

**How the numbers map.** Tests 1, 2 and 3 give `transactional`; tests 4, 5 and 6 give
`commercial`. An email that matches test 2 or 3 but fails the mixed-content test is
recorded with test 5.

## 2. Presentation tier

| Tier | Purpose |
|---|---|
| **T1 — Minimal transactional** | The reader must find one fact or take one action immediately |
| **T2 — Branded lifecycle** | Relationship-building with moderate visual identity |
| **T3 — Rich promotional** | Showcasing products or an offer |
| **T4 — Plain-text style** | Reads as a message from a person |

**Selection rules.** Apply in order; the first match wins. Record the number as
`tier_rule_applied`.

| # | Condition | Tier |
|---|---|---|
| 1 | The email carries a security or authentication function | T1 |
| 2 | Legal class is `transactional` | T1 |
| 3 | The sender persona is a named person or team, **and** the desired action is a reply or one low-effort action, **and** no product imagery is needed | T4 |
| 4 | The email's primary content is an offer or product showcase with two or more product or visual modules, **and** the offer details are `user_provided`, **and** verified product imagery is available | T3 |
| 5 | Otherwise | T2 |

**Modifiers.** Apply after the rules. When one changes the result, record it in
`tier_modifier` in a few words.

| Modifier | Effect |
|---|---|
| Business model is B2B | T3 becomes T2; sales follow-ups (quote, inquiry, nurture) become T4 |
| Urgency is high (payment failed, expiring quote) | Cap at T2 |
| No verified imagery or logo | Cap at T2 |
| Operator design direction is "minimal" | Cap at T2 |
| Email is step 3 or later in a recovery or win-back sequence | T4 is permitted as a deliberate change of register; record the reason |

A cap lowers T3 to T2; it does not change T1, T2 or T4.

If the rules and modifiers give a tier the operator does not want, do not change it
silently: record `tier_override` with `from` (the tier the rules gave) and `reason`.
No override permits `transactional` + `T3`.

## 3. Classification inputs

The inputs are fields of each plan email, so that the classification can be reproduced
and audited. `validate plan` re-applies the rules to them wherever they decide the outcome.

| Field | Values | Used by |
|---|---|---|
| `function` | A short snake_case word for what the email does. Use one of `authentication`, `verification`, `password_reset`, `security_alert`, `one_time_code` for a security or authentication function — these exact values make legal test 1 and tier rule 1 apply. Otherwise, for example: `order_status`, `payment_status`, `shipping_status`, `account_notice`, `recovery`, `welcome`, `nurture`, `review_request`, `cross_sell`, `winback`, `sales_followup`, `reminder`. | Legal tests 1–4; tier rule 1 |
| `sender_persona` | `brand`, `named_person`, `team`, `system` | Tier rule 3 |
| `desired_action` | The one thing the reader should do, for example `view_order`, `return_to_checkout`, `reply`, `reset_password` | Tier rule 3 |
| `urgency` | `low`, `medium`, `high` | Modifier: high urgency caps at T2 |
| `module_count` | Number of product or visual modules | Tier rule 4 needs two or more |
| `has_offer` | `true` only when an offer fact is `user_provided` or `verified` in the profile | Legal test 5; tier rule 4 |
| `needs_product_imagery` | Optional boolean | Tier rule 3 needs `false` |
| `sequence_position` | Optional; position of the email in its workflow, from 1 | Modifier: step 3 or later |

## 4. Tier constraints

What each tier may contain. The copywriter and the template builder work within these;
`content lint` checks block types and counts against them.

| Constraint | T1 | T2 | T3 | T4 |
|---|---|---|---|---|
| Layout | Single column | Single column, optional two-column product row | Single column with multi-column modules that stack | Single column, left-aligned text |
| Header | Small logo or wordmark | Logo, optional hero | Logo, hero | None or text wordmark |
| Images | Logo only; optional order item thumbnails | Up to 3 | Up to 8 | None (optional signature) |
| Calls to action | 1 primary | 1 primary, 1 secondary | 1 primary, up to 3 secondary | 1 text link or "just reply" |
| Motion | None | Optional single animated GIF with static first frame | Optional GIF; CSS enhancement for Apple Mail | None |
| Promotional blocks | Prohibited | Allowed | Allowed | Allowed in prose |
| Compiled HTML budget | 40 KB | 70 KB | 90 KB | 20 KB |
| Colour use | Neutral surface, brand colour on button and links only | Brand palette | Full palette | Text colours only |

The budgets are the PRD's targets [R], set below Gmail's clipping threshold of about
102 KB [V][EM-11] to leave room for link rewriting by the sending platform.

Record `motion` per email as `none`, `gif` or `css` within what the tier allows; use
`none` unless the operator supplied the asset.

## 5. Worked examples

| Email | Inputs that matter | Legal | Tier |
|---|---|---|---|
| Order confirmation | `function: order_status` | Test 2 → `transactional` | Rule 2 → T1 |
| Password reset | `function: password_reset` | Test 1 → `transactional` | Rule 1 → T1 |
| Abandoned checkout, first reminder | `function: recovery`, sender `brand`, one module, no offer | Test 4 → `commercial` | Rule 5 → T2 |
| Order confirmation with a cross-sell block the operator asked for | promotional block in the body | Test 5 → `commercial` | Rule 5 → T2 (never T1 by rule 2, because it is no longer transactional) |
| B2B quote follow-up from a named account manager, asking for a reply | sender `named_person`, action `reply`, no imagery | Test 4 → `commercial` | Rule 3 → T4 |
| Seasonal offer with three product modules, offer supplied, imagery verified, B2C | `has_offer: true`, `module_count: 3` | Test 4 → `commercial` | Rule 4 → T3 |
| The same in a B2B plan | — | Test 4 → `commercial` | Rule 4 → T3, modifier "B2B" → T2 |
| Third win-back email written as a personal note | `sequence_position: 3` | Test 4 → `commercial` | Rule 5 → T2, modifier "step 3 or later" → T4 |

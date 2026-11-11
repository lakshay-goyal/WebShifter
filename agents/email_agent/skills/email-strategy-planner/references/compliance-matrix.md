# Compliance matrix

Read before recording consent bases and footer requirements (procedure step 7). Source:
PRD §12.2 and §22.2, unchanged, with the evidence tags and source IDs of the PRD.

**This is not legal advice.** The planner applies the rules recorded here and flags
what a person must review. The delivery platform or integrator captures and proves
consent and carries final responsibility (PRD §22.1). Say so in the plan summary.

Legal class alone does not determine whether an email may be sent. Record a consent
basis per workflow and per market.

## 1. Matrix

Launch matrix: **US, UK, Canada, Germany** — the rows tagged [V]. Use the market code
`GB` for the United Kingdom (`UK` is accepted as the same market).

| Market | Commercial email to consumers | Commercial email to businesses | Transactional email | Evidence |
|---|---|---|---|---|
| US | No prior consent; opt-out, postal address, honest subject | Same — no B2B exception | No unsubscribe required | [V][LG-1] |
| UK | Consent, or soft opt-in for own similar products where details were obtained while selling or negotiating to sell | Corporate subscribers: no consent needed; identity and opt-out required. Sole traders are treated as individuals. | Permitted; must not promote | [V][LG-3][LG-4] |
| Germany | Prior express consent, or the four-condition existing-customer exception | Same statute applies | Permitted | [V][LG-2] |
| EU (general) | Consent or existing-customer soft opt-in; member states vary for legal persons | Varies by member state | Permitted | [U][LG-8] |
| Canada | Express or implied consent (purchase within 2 years, inquiry within 6 months); identification; unsubscribe | Narrow exemption only where organisations have a relationship and the message concerns the recipient's activities | Exempt from consent, but identification and unsubscribe still required | [V][LG-5][LG-6] |
| Australia | Express or inferred consent; identification; unsubscribe | Same | — | [U][LG-9] |

Rows tagged [U] could not be read on the primary source during research ([LG-8], [LG-9]
and the CRTC guidance on abandoned carts [LG-10] were not reachable). They are recorded
so that a reviewer knows where to start; they never settle a basis.

## 2. Consequences the planner applies

These three are stated in the PRD and are checked by `validate plan`:

1. An `abandoned_checkout` workflow targeting **Germany or Canada** is planned with `basis: "express_opt_in"` and `review_required: true`, and the workflow guards on that consent.
2. A workflow targeting **Canada** adds identification and unsubscribe elements to **transactional** emails as well.
3. Markets with [U] rules — every market outside the launch matrix — always produce a flag: `review_required: true` and an entry in `compliance_flags`. Use the strictest known basis, `express_opt_in`, until a person has reviewed it.

## 3. Recording a basis

`consent_by_market.<market>` takes `basis`, `evidence` (source ID), `review_required` and an optional `note`.

| `basis` | Use when | Markets where the matrix supports it |
|---|---|---|
| `not_required` | Transactional email | All launch markets (transactional column). Never for a commercial workflow. |
| `opt_out_regime` | Commercial email where no prior consent is needed | US [V][LG-1] |
| `soft_opt_in` | Own similar products, details obtained while selling or negotiating to sell (UK); the four-condition existing-customer exception (Germany) | UK [V][LG-3], Germany [V][LG-2] |
| `implied_consent` | Purchase within 2 years or inquiry within 6 months | Canada [V][LG-5] |
| `express_opt_in` | Prior express consent | Every market; the strictest basis, and the one to use when in doubt |
| `corporate_subscriber_exempt` | B2B email to corporate subscribers (UK), or the narrow organisational exemption (Canada). Not for consumers, and not for sole traders. | UK [V][LG-3][LG-4], Canada [V][LG-5][LG-6] |
| `needs_review` | The rule could not be established | Any; always with `review_required: true` |

Choosing between two supported bases depends on how the store actually collects
addresses (the profile's `consent.model` and `consent.notes`). This skill's default [R]:
if the profile does not show that the conditions of a lighter basis are met, record
`express_opt_in` and set `review_required: true`, so that a person decides.

Set `review_required: true` whenever: the market is outside the launch matrix; the row
or the consequence above says so; the basis is `needs_review`; or the choice of basis
rests on a condition the profile does not evidence.

## 4. Footer requirements

Record these per workflow as `footer_requirements`. Source: SEC-5 (PRD §22.2), the
matrix above and consequence 2.

| Legal class | Market | Required footer elements | Evidence |
|---|---|---|---|
| Commercial | Every market | `sender_identity`, `postal_address`, `unsubscribe_link`, `preferences_link` | SEC-5 [R]; postal address and opt-out for the US [V][LG-1]; identification and unsubscribe for Canada [V][LG-5]; identity and opt-out for UK corporate subscribers [V][LG-3] |
| Transactional | Canada | `sender_identity`, `unsubscribe_link` | [V][LG-5][LG-6] |
| Transactional | US | None required by the matrix ("No unsubscribe required") | [V][LG-1] |
| Transactional | UK, Germany | None recorded in the matrix; the email must not promote | [V][LG-4], [V][LG-2] |
| Either | Outside the launch matrix | Commercial: the commercial set above. Transactional: nothing recorded — flag for review. | [U] |

The postal address shown in a footer is resolved from a profile value that is
`user_provided` or `verified` (SEC-5). If `sender.postal_address` is
`needs_confirmation`, list it under `operator_supplies`: commercial emails cannot be
released without it.

Other elements (`contact_link`, `legal_identity`, `reason_for_email`) may be added when
the operator asks for them; the matrix does not require them.

## 5. Sources

| ID | Source |
|---|---|
| LG-1 | ftc.gov — CAN-SPAM Act compliance guide for business |
| LG-2 | gesetze-im-internet.de — UWG (Act against Unfair Competition), English text |
| LG-3 | ico.org.uk — how do we comply with the PECR electronic mail marketing rules |
| LG-4 | ico.org.uk — direct marketing guidance: identify direct marketing |
| LG-5 | laws-lois.justice.gc.ca — Act E-1.6 (CASL), full text |
| LG-6 | laws-lois.justice.gc.ca — regulations SOR/2013-221, full text |
| LG-8 | eur-lex.europa.eu — Directive 2002/58 (ePrivacy); not reachable during research |
| LG-9 | acma.gov.au — avoid sending spam; not reachable during research |
| LG-10 | crtc.gc.ca — CASL FAQ (com500/faq500); not reachable during research |

Full URLs: PRD Appendix A, "Law and security".

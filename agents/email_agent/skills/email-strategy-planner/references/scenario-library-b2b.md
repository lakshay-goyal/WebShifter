# Scenario library — B2B scenarios

Read when the business model is `b2b` or `both` (procedure step 3). Read
`scenario-library.md` first: it explains the columns and the evidence tags.

Library version: 1.0.0. Source: PRD §11.3.

**No vendor in scope publishes B2B timings [U].** Every timing below is the PRD's
assumption [A]. List each one under `timings` with `basis: "assumption"` and
`confirmed: false`; it is shown to the operator at Gate 2 and stays unconfirmed until
the operator confirms or replaces it.

| Scenario ID | Trigger event | Default sequence | Exit condition | Legal class | Prerequisites | Skeletons |
|---|---|---|---|---|---|---|
| `b2b_account_request_received` | `b2b.account_requested` | 1 email, immediate | — | Transactional | Request form exists | `b2b_account_request_received` |
| `b2b_account_approved` | `b2b.account_approved` | 1 email, immediate; onboarding +2 days [A] | — | Transactional (first); commercial (onboarding) | Approval process defined | `b2b_account_approved`, `b2b_account_approved_onboarding` |
| `b2b_quote_followup` | `b2b.quote_sent` | +2 business days, +5 business days [A] | Quote accepted, declined or expired | Commercial; consent basis differs for corporate recipients | Quote lifecycle events | `b2b_quote_followup` |
| `b2b_wholesale_inquiry` | `b2b.inquiry_received` | Acknowledgement immediate; follow-up +3 business days [A] | Reply received; account created | First transactional, follow-up commercial | Inquiry capture | `b2b_wholesale_inquiry_received`, `b2b_wholesale_inquiry_followup` |
| `b2b_payment_reminder` | `invoice.due_soon`, `invoice.due`, `invoice.overdue` | −3 days, due date, +7 days [A] | Invoice paid | Transactional | Payment terms data | `b2b_payment_reminder_due_soon`, `b2b_payment_reminder_due`, `b2b_payment_reminder_overdue` |
| `b2b_reorder_reminder` | `order.placed` (recurring buyer) | Based on account reorder cycle | Order placed | Commercial | Order cadence data | `b2b_reorder_reminder` |
| `b2b_lead_nurture` | `lead.captured` | 3 to 5 emails over 3 to 4 weeks [A] | Account requested; unsubscribed | Commercial | Lead capture with consent basis | `b2b_lead_nurture` |

## Notes on rows

- **Mixed legal classes.** `b2b_account_approved` and `b2b_wholesale_inquiry` each yield two workflows on the same trigger: the first email is transactional, the later one commercial. A workflow has exactly one legal class, so plan two workflows and give the commercial one its consent basis.
- **Several triggers.** `b2b_payment_reminder` is three workflows, one per invoice event. The −3 days and +7 days are offsets from the due date [A]: list them as timings with the ID `trigger_offset`.
- **Business days.** Delays given in business days are listed with `calendar: "business_days"`. They need the business calendar (working days, time zone) in the profile; if it is missing, add it to `operator_supplies`.
- **Consent for corporate recipients.** The basis differs by market: see the "Commercial email to businesses" column of `compliance-matrix.md`. There is no B2B exception in the US [V][LG-1]; in the UK corporate subscribers need no consent but sole traders are treated as individuals [V][LG-3][LG-4]; in Germany the same statute applies to businesses [V][LG-2]; in Canada only a narrow exemption exists [V][LG-5][LG-6].
- **Presentation tier.** With business model B2B, T3 becomes T2 and sales follow-ups (quote, inquiry, nurture) become T4 (`classification-rules.md`, modifiers).
- **`b2b_reorder_reminder`.** The delay comes from each account's reorder cycle; the library gives no default. List the cycle under `operator_supplies` and the delay as an unconfirmed assumption until it is supplied.
- **Shared scenarios.** The transactional scenarios in `scenario-library-b2c.md` (order confirmation, shipping updates, password reset and the others) apply to B2B stores too; decide them as well.

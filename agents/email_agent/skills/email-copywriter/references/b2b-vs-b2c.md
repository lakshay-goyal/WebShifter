# B2B and B2C copy

Read when the plan's business model is `b2b` or `both`, or when an email's
`sender_persona` is `named_person` or `team`. Sources: PRD §11.3 (B2B scenarios), §12.2
(consent for businesses), §12.3 (tier rules and modifiers); blueprint §3.6 (CW-6).
Lines marked [R] are this skill's writing guidance, not requirements of the PRD.

Which audience an email has is decided before you write: the workflow's
`audience.business_model`, and the email's `classification_inputs` and tier in the plan.
Do not change register on your own judgment of the store.

## What the plan already decided

| | B2C | B2B |
|---|---|---|
| Tier of a product or offer showcase | T3 where rule 4 applies | T3 becomes T2 (modifier) |
| Sales follow-ups (quote, inquiry, lead nurture) | — | T4: plain-text style |
| Sender persona | Usually `brand` | Often `named_person` or `team` for follow-ups; `brand` or `system` for account and invoice notices |
| Desired action | Usually a click | Often a reply, or one low-effort action |
| Timings | Vendor recommendations exist for common flows [V] | No vendor publishes B2B timings [U]; all are assumptions [A] confirmed by the operator — and none of them is ever stated in copy |

## Register and length

| | B2C | B2B |
|---|---|---|
| Voice | The profile's voice traits | The profile's voice traits, applied to a reader who is at work [R] |
| Address | The person: `{{ customer.first_name \| default: "there" }}` | The person, and the company where a variable for it is declared (`company.name`) [R] |
| Length | Short; the tier sets the amount of structure | Short. A T4 follow-up is two to four paragraphs [R] |
| Content | What the reader gets or should do | What happens next, what the reader needs to do, and who to talk to [R] |
| Facts | Only cited facts | Only cited facts — payment terms, delivery times and trade prices are protected facts like any other (PRD §9.4) |

Never invent trade terms. If the email would normally state payment terms or a lead
time and the profile has no such fact with an allowed status, leave it out and report
the gap.

## Calls to action

| Email | Call to action |
|---|---|
| Quote follow-up, wholesale inquiry follow-up, lead nurture (T4) | Ask for a reply, or one `text_link` (for example to the quote). No button, no imagery, no product row. An optional `signature` block with the sender's name and role. |
| Account request received, account approved (T1) | One primary `button` (sign in, view the account) or none; nothing secondary |
| Payment reminders (T1, transactional) | The invoice facts as `key_value` rows from variables (number, amount due, due date) and one `button` to pay or view the invoice. No promotional wording; state consequences or late fees only if they are cited facts. |
| Reorder reminder (commercial) | One primary action to reorder; no stated interval ("your usual 30 days") unless it is a cited fact or the file is `timing_sensitive` |

A reply-oriented email says who will read the reply. Use a person's name only if it is
supplied — as a declared variable, or in the profile's sender details. A `signature`
with an invented name is a fabricated fact.

## Consent and footer

The legal class and the consent basis are the planner's and are not visible in the
copy, with one exception: the footer. A commercial B2B email carries the same footer
elements as a commercial B2C email — there is no B2B exception in the US [V][LG-1], and
identity and opt-out are required for UK corporate subscribers [V][LG-3]. See
`footer-requirements.md`.

## Example: B2B quote follow-up (T4, commercial)

Blocks only; the variables are those the `b2b_quote_followup` skeleton declares.

```json
[
  { "type": "paragraph", "text": "Hi {{ customer.first_name | default: \"there\" }}," },
  { "type": "paragraph", "text": "I wanted to check that quote {{ quote.number }} reached you, and whether anything in it needs changing for {{ company.name }}." },
  { "type": "paragraph", "text": "If you have questions, just reply to this email." },
  { "type": "text_link", "label": "View the quote", "href": "{{ quote.url | url }}" },
  { "type": "signature", "name": "{{ store.name }}" }
]
```

No imagery, no button, one link, a request to reply, no statement of how long ago the
quote was sent, and no terms that are not cited facts.

# Footer requirements

Read before setting `footer.elements` (procedure step 6). Sources: PRD §12.2 (compliance
matrix and its consequences), §20.7 (K-05), §20.9 (X-02), §22.2 (SEC-5). Evidence tags
as in the PRD. **This is not legal advice**: the planner recorded these rules per
workflow and flagged what a person must review; the copywriter applies what is recorded.

The content file only **names** footer elements. Their wording and layout are the
template's; the values come from variables at send time.

## Elements

| Element | What it shows | Variable it needs |
|---|---|---|
| `sender_identity` | Who sent the email | `store.name` |
| `postal_address` | The sender's postal address | `store.postal_address` |
| `unsubscribe_link` | A visible unsubscribe link | `unsubscribe_url` |
| `preferences_link` | A link to email preferences | `preferences_url` |
| `contact_link` | How to contact the business | `store.contact_url` |
| `legal_identity` | The legal entity | `store.legal_name` |
| `reason_for_email` | Why the recipient receives this email | — |

Each variable must be declared by the email's workflow, listed in `variables_used`, and
repeated as a line in the plain text.

## What is required

`footer.elements` must contain at least the union of:

1. the workflow's `consent.footer_requirements` (which carries the plan's `footer_requirements`), and
2. the rows below for the email's legal class and the profile's markets.

| Legal class | Market | Required elements | Evidence |
|---|---|---|---|
| Commercial | Every market | `sender_identity`, `postal_address`, `unsubscribe_link`, `preferences_link` | SEC-5; US: postal address and opt-out [V][LG-1]; Canada: identification and unsubscribe [V][LG-5]; UK corporate subscribers: identity and opt-out [V][LG-3] |
| Transactional | Canada | `sender_identity`, `unsubscribe_link` — exempt from consent, but identification and unsubscribe are still required | [V][LG-5][LG-6] |
| Transactional | US | Nothing required by the matrix ("No unsubscribe required") | [V][LG-1] |
| Transactional | UK, Germany | Nothing recorded in the matrix; the email must not promote | [V][LG-4], [V][LG-2] |
| Either | Any other market | Commercial: the commercial row. Transactional: nothing recorded; the plan flags the market for review [U] | PRD §12.2 |

You may add elements beyond the required ones (for example `sender_identity` on every
transactional email, or `contact_link`) as long as the workflow declares their
variables. You may not leave a required one out.

## The postal address

SEC-5: the postal address in a commercial email is resolved from a value that is
`user_provided` or `verified`. The content file never contains the address itself —
only the element and, in the plain text, `{{ store.postal_address }}`. If the profile's
`sender.postal_address` is `needs_confirmation`, write the email as usual and report
it: the lint warns, and the email cannot be released until the operator supplies the
address.

## Plain text

X-02: the plain text contains, for commercial email, the unsubscribe and sender
identity lines. Write one line per footer element:

```text
{{ store.name }}
{{ store.postal_address }}
Unsubscribe: {{ unsubscribe_url | url }}
Email preferences: {{ preferences_url | url }}
```

A missing unsubscribe or sender identity line is a critical finding wherever the
element is required; a missing line for another element is a warning.

## What the footer is not

- Not a place for facts. Opening hours, phone numbers, registration numbers or policy summaries are protected facts: they go in a block with a claim, or nowhere.
- Not where unsubscribe mechanics live. Message headers (`List-Unsubscribe`, `List-Unsubscribe-Post`) and one-click unsubscribe are the sending platform's job; the handoff states them.
- Not optional for commercial email in any market, B2B included.

## Check

`content lint` reports a missing required element as **SEC-5** (critical), a footer
variable the workflow does not declare as **P-01**, and missing plain-text lines as
**X-02**. See `lint-checks.md`.

# Copy guidelines

Read before choosing an email's structure (procedure step 3) and when writing subject,
preview and body. Sources: PRD §9.3–9.4 (facts), §12.2 and §12.4 (classes and tiers),
§17.4 (time expressions), §20.6 (accessibility), §22.2 (SEC rules); blueprint §3.6.
Evidence tags as in the PRD. Where a line is this skill's writing guidance rather than
a requirement of the PRD, it is marked [R].

## 1. Structure per tier

The tier is in the email's plan entry (`presentation_tier`). Stay inside it; a different
structure means a different tier, and that is the planner's decision.

| | T1 — minimal transactional | T2 — branded lifecycle | T3 — rich promotional | T4 — plain-text style |
|---|---|---|---|---|
| Purpose | The reader must find one fact or take one action immediately | Relationship-building with moderate visual identity | Showcasing products or an offer | Reads as a message from a person |
| Opening | The fact, in the heading or first sentence ("We have received order {{ order.number }}") | A heading that says what this is, then one or two short paragraphs | Hero or heading that states the offer or theme | A greeting and the point, in the first two sentences |
| Typical blocks, in order | `heading`, `paragraph`, `key_value` and/or `line_items`, one `button` | `heading`, `paragraph`, optional `line_items` or one `product_row` (limit 2), `button`, optional `text_link` | `hero`, `paragraph`, `product_row` or `image` modules, `button`, up to three secondary links | `paragraph` × 2–4, optional `text_link`, optional `signature` |
| Calls to action | 1 primary; no secondary | 1 primary, 1 secondary | 1 primary, up to 3 secondary | 1 text link or "just reply"; no button |
| Images | None as blocks (the logo is the template's; order item thumbnails come from `line_items`) | Up to 3 | Up to 8 | None; `line_items` only without the image column |
| Promotional content | Prohibited | Allowed | Allowed | Allowed in prose |
| Security content (`code`, reset and verification links) | Only here; first, nothing competing above it | Never | Never | Never |

T2 and T3 follow the module list in the plan entry (`modules`) when it is present.
"Images" counts `image` blocks, a `hero` with an image, and each product of a
`product_row`.

**Position in the sequence.** `sequence_summary` gives the email's position ("2 of 2").
A later email may be shorter and may answer a likely hesitation; it must not say how
much time has passed (§5).

## 2. Subject and preview text

| Rule | Source |
|---|---|
| The subject says what the email is and reflects its content | SEC-6; honest subject line [V][LG-1] |
| A transactional subject names the transaction ("Order {{ order.number }} confirmed") and promotes nothing; a promotional subject on a transactional email is a critical finding | SEC-6; mixed-content test, PRD §12.2 |
| No "Re:" or "Fwd:", no deceptive urgency, no deceptive sender wording | Blueprint §3.6; PRD §22.1 |
| Aim for a subject under 50 characters and a preview of 40 to 90 characters (measured with example values) | Blueprint §3.6 — guidance, reported as a warning |
| The preview adds to the subject; it does not repeat it | [R] |
| Variables in the subject need `subject` in their `context`; `sensitive` variables never appear in subject or preview | P-03; SEC-9 |
| No rule here is based on "spam words": mailbox providers publish no such lists and the evidence does not support them | [V][EM-29][EM-34] |

## 3. Facts

| Status of a profile fact | May copy use it? |
|---|---|
| `user_provided` — stated by the operator | Yes |
| `verified` — found on the business's own site or document, with URL and quoted evidence | Yes |
| `inferred` — derived from indirect signals | Only for non-protected categories (tone, personas, description); never as a stated business fact |
| `needs_confirmation` | No. It blocks any sentence that needs it. |

Protected categories — usable only when `user_provided` or `verified` (PRD §9.4):

- prices, discounts, promotions, coupon codes, free-shipping thresholds;
- shipping times, delivery promises, stock availability;
- return, refund, warranty and guarantee terms;
- contact details: postal address, phone, support email, opening hours;
- legal identity: company name, registration and tax numbers;
- loyalty or referral programme rules;
- any claim about product performance, certification or origin.

How to write with facts:

1. A block that states a fact carries `claims: [{ "fact_id": "fact_…" }]`. One block, one statement, the fact's own figures.
2. When the fact is missing, omit the sentence or write a neutral alternative — "See our returns policy" as a `text_link` whose URL is a verified `policy_url` fact, cited in `claims`. Never a placeholder that looks like a real value ("within XX days").
3. Values that arrive with the event — order number, totals, line items, tracking link — are variables, not facts. They need no claim.
4. Never invent a discount, deadline, stock level, guarantee, delivery time, review count or testimonial. Active promotions are never inferred; they are supplied by the operator.
5. Numbers and superlatives ("best", "fastest", "#1") in uncited text are flagged. Cite the fact that supports them or write without them.

## 4. Voice and readability

- Follow `voice.value.traits` and avoid everything in `voice.value.avoid`. If the voice's status is `inferred`, write plainly and neutrally and report it.
- One idea per paragraph; two to four short paragraphs are usually enough. [R]
- Plain words, active verbs, the reader addressed directly. Say what happened and what to do next. [R]
- Headings describe the content; one main heading per email (`level: 1`), later headings in order (A-02).
- Text makes sense without images: a button label and the sentence before it carry the meaning. [R]
- Write each language natively from the same structure, not word for word (FR-27); keep placeholders identical.

## 5. Time

Content must not state elapsed time — "you left this an hour ago", "yesterday",
"it's been a while", "three days since your visit" — unless the content file declares
`timing_sensitive: true` (PRD §17.4). The delays belong to the workflow and can change
without the copy being touched; copy that names them would silently become wrong.
Prefer wording that is true at any delay: "your items are still saved".

Set `timing_sensitive: true` only when the email cannot work otherwise. The file then
depends on the workflow's delays and is flagged for rewriting whenever one changes.

Durations that are business facts ("returns within 30 days") are not elapsed time; they
are facts and need a claim.

## 6. Links and calls to action

- Link text describes its destination; no bare "click here" (A-04).
- A dynamic URL is a URL variable with the `url` filter: `{{ checkout.recovery_url | url }}`. A static URL is written out in full, over HTTPS, on the business's own domain (K-01), and — when it states where a policy lives — cited as a `policy_url` fact.
- No URL shorteners (K-02). Visible link text never shows a different domain from its target (K-04).
- The primary action appears once. T4 asks for a reply or offers one text link.
- Every call-to-action URL is repeated in the plain text (X-02).

## 7. Transactional email

- States the transaction and what the reader can do about it. Nothing else.
- No promotional block (`product_row`) and no promotional wording — no offers, recommendations, "shop now", discount language (default policy [R], PRD §12.2). If the operator wants promotion in a transactional email, the planner reclassifies it as commercial first.
- One-time codes and reset links: T1 only, first in the email, no other link above them; an expiry statement only if the expiry is a recorded fact (SEC-10).

## 8. Checklist before linting

- [ ] Subject and preview say what the email is.
- [ ] Every stated business fact has a claim; nothing else states one.
- [ ] Every optional variable has a default or sits in a conditional.
- [ ] No elapsed-time wording, or `timing_sensitive: true`.
- [ ] Blocks and calls to action fit the tier.
- [ ] Footer elements cover the legal class and markets.
- [ ] Plain text has every call-to-action URL and the footer lines.
- [ ] `variables_used` lists every variable used.

# Content file format

Read when writing `content/<email_id>.<lang>.content.json`. The schema is
`kit/schemas/email-content/1-0-0.schema.json`. A content file is structure plus words:
no HTML, no styling, no layout decisions.

## Top level

| Field | Content |
|---|---|
| `schema`, `schema_version` | `"urn:emailkit:email-content"`, `"1-0-0"` |
| `email_id` | The plan's email ID; with `lang` it forms the file name |
| `lang` | A planned language of this email, for example `en` |
| `dir` | Optional: `ltr` or `rtl` |
| `subject` | 1 to 150 characters; aim for under 50 |
| `preview_text` | 1 to 200 characters; aim for 40 to 90 |
| `timing_sensitive` | `false`, unless the copy states elapsed time and cannot avoid it |
| `blocks` | The body, in order; at least one block |
| `footer` | `{ "elements": [ … ] }` — names of the footer elements; optional `note` |
| `plain_text` | The plain-text version, written as text |
| `variables_used` | Every variable the file uses (order does not matter) |
| `notes` | Optional: remarks for the reviewer |

## Blocks

Every block has a `type`. Any block may carry `id` (a short snake_case name) and
`claims` (`[{ "fact_id": "fact_…" }]`, at least one entry when present).

| `type` | Fields | Use |
|---|---|---|
| `heading` | `text`; optional `level` 1–3 | One `level: 1` heading per email |
| `paragraph` | `text`; optional `style`: `normal`, `lead`, `muted` | Body text |
| `button` | `label`, `href`; optional `variant`: `primary` (default), `secondary` | The call to action |
| `text_link` | `label`, `href` | A secondary call to action, or the single link of a T4 email |
| `line_items` | `source` (an array variable); optional `limit` 1–10, `columns` from `image`, `title`, `quantity`, `price` | Order, checkout or cart items |
| `product_row` | `source` (an array variable); optional `limit` 1–4, `cta_label` | A row of products — a promotional block |
| `key_value` | `rows`: `[{ "label", "value" }]` | Order number, totals, dates |
| `list` | `items`: strings; optional `ordered` | Short lists |
| `image` | `src`, `alt`, `width`; optional `height`, `href` | A content image supplied by the business |
| `hero` | Optional `image` (`src`, `alt`, `width`, `height`), `heading`, `text` | Opening visual of T2 and T3 emails |
| `divider` | — | A separator |
| `code` | `value`; optional `label` | A one-time code; T1 only |
| `signature` | `name`; optional `role`, `text` | Sign-off of a T4 email |
| `conditional` | `if`, `blocks`; optional `else` | Show blocks only when a variable is present, or when one comparison holds |

`conditional.if` is a variable name (`order.tracking_url`: shown when the value is
present or true) or one comparison to a literal (`order.total_price >= 100`,
`customer.tier == "gold"`). No `and`, `or` or nesting inside the expression.

Images: use only images the business supplied or the snapshot captured; `alt` describes
the image, or is empty for decoration. The logo is added by the template, not here.

## Example

A T2 commercial email (the first abandoned-checkout reminder):

```json
{
  "schema": "urn:emailkit:email-content",
  "schema_version": "1-0-0",
  "email_id": "em_abandoned_checkout_1",
  "lang": "en",
  "subject": "Your coffee is still in the basket",
  "preview_text": "Pick up where you left off — your items are saved.",
  "timing_sensitive": false,
  "blocks": [
    { "type": "heading", "text": "Still thinking it over?", "level": 1 },
    { "type": "paragraph",
      "text": "Hi {{ customer.first_name | default: \"there\" }}, the items below are saved for you." },
    { "type": "line_items", "source": "checkout.line_items", "limit": 5 },
    { "type": "button", "label": "Return to checkout", "href": "{{ checkout.recovery_url | url }}" },
    { "type": "paragraph",
      "text": "Unopened items can be returned within 30 days of delivery.",
      "claims": [ { "fact_id": "fact_returns_window" } ] }
  ],
  "footer": { "elements": ["sender_identity", "postal_address", "unsubscribe_link", "preferences_link"] },
  "plain_text": "Hi {{ customer.first_name | default: \"there\" }},\n\nThe items in your basket are saved for you.\n\nReturn to checkout: {{ checkout.recovery_url | url }}\n\nUnopened items can be returned within 30 days of delivery.\n\n{{ store.name }}\n{{ store.postal_address }}\nUnsubscribe: {{ unsubscribe_url | url }}\nEmail preferences: {{ preferences_url | url }}",
  "variables_used": ["customer.first_name", "checkout.line_items", "checkout.recovery_url",
                     "store.name", "store.postal_address", "unsubscribe_url", "preferences_url"]
}
```

What to notice:

- The returns sentence is a business fact, so its block cites `fact_returns_window`, and the plain text repeats it in the same words. Without that fact in the profile, the sentence would not be there.
- `customer.first_name` is optional in the workflow, so it has a default.
- `checkout.line_items` appears in `variables_used` because a `line_items` block uses it as its `source`.
- The four footer variables appear in `variables_used` because of the footer elements, and in the plain text as lines.
- Nothing says how long ago the checkout was left.

## Plain text

- The same message as the blocks, in the same order, as readable text. Not a dump of the HTML.
- Every `button` and `text_link` URL written out, with the same placeholder: `Return to checkout: {{ checkout.recovery_url | url }}`.
- Lists of items use a loop: `{% for item in order.line_items limit: 5 %}- {{ item.title }} x {{ item.quantity }}\n{% endfor %}`.
- Footer lines last: `{{ store.name }}`, `{{ store.postal_address }}`, `Unsubscribe: {{ unsubscribe_url | url }}`, `Email preferences: {{ preferences_url | url }}` — those the footer has.
- No tags, no markdown emphasis. Line breaks are `\n` in the JSON string; the template builder wraps lines when it renders the text part.

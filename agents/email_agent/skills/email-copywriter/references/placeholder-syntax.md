# Placeholder syntax — pointer

Read before using any variable in a content file (procedure step 5).

**Single source:** `skills/email-template-builder/references/placeholder-syntax.md`.
Open that file for the full definition; it is maintained with the template builder so
that copy, templates and handoff agree. The parser every stage shares is
`kit/lib/placeholders.mjs`. The summary below is only what a copywriter needs day to
day; if it ever disagrees with the single source, the single source wins.

## Summary (PRD §14.4)

The neutral syntax is a restricted Liquid subset. Output is HTML-escaped by default;
there is no raw-HTML form.

| Construct | Allowed form | Notes |
|---|---|---|
| Output | `{{ customer.first_name }}` | The path must be declared in the workflow's `variables` |
| Default | `{{ customer.first_name \| default: "there" }}` | The default text is written here, in the content file |
| Formatting filters | `money`, `date: "<format id>"`, `upcase`, `truncate: n` | Allow-list only |
| URL context | `{{ checkout.recovery_url \| url }}` | Marks a value used as a whole URL; required in `href` |
| Conditional | `{% if order.tracking_url %} … {% else %} … {% endif %}` | Presence, boolean, or one comparison to a literal |
| Loop | `{% for item in order.line_items limit: 5 %} … {% endfor %}` | Only over variables of type `array`; inside, `item.title` is the item's `title` |

Everything else in Liquid — assignments, captures, includes, other filters, `elsif`,
`unless`, `and`/`or`, logic nested more than two levels — is rejected.

## Plugin runtime subset

When the plan has `runtime_profile` (the package ships with an agency boilerplate), the
runtime executes a smaller language, defined in
`agents/contracts/email/runtime-profile.v2.json` and checked as **P-09**:
`{{ v }}`, then at most one of `| url`, `| money`, `| date: "short"` / `"long"`, then an
optional final `| default: "…"`; and one loop form,
`{% for item in cart.line_items limit: 3 %} … {% endfor %}` (also `checkout.` and
`order.line_items`; limit 1–12; no nesting; item fields `title`, `variant_title`,
`quantity`, `price`, `image_url`, `url`). No `{% if %}`, no `conditional` blocks, no
`upcase` or `truncate`: give optional values a default instead.

## Rules for copy

- Use only variables the email's workflow declares. Never invent one; never write a value that looks real in place of a variable.
- An optional variable (`required: false`) needs `| default: "…"` or must sit inside a conditional on that variable — an inline `{% if %}` or a `conditional` block.
- A variable may appear only where its `context` allows: `subject` for the subject line, `html_text` for body text, `url` for links.
- A `sensitive` variable never appears in the subject or the preview text.
- Open and close `{% if %}` and `{% for %}` inside the same string. For whole blocks that depend on a variable, use a `conditional` block instead of tags.
- Use the same placeholders in the plain text as in the blocks, and the same ones in every language.
- Amounts, dates and counts come from variables with a formatting filter (`{{ order.total_price | money }}`); never type a number that stands for one.

## Checks

`content lint` reports syntax problems as **P-02**, undeclared variables as **P-01**,
context problems as **P-03**, optional variables without a default or conditional as
**P-05**, and sensitive variables in subject or preview as **SEC-9**. See
`lint-checks.md`.

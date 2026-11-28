# Neutral placeholder syntax

Source: PRD §14.4 and §14.5; rules P-01 to P-08 in PRD §20.8. This is the single
reference for placeholders: the copywriter, the template builder, the auditor and the
handoff stage all use it. Read it before placing placeholders in a source, and
whenever `template lint` or `content lint` reports a P- rule.

There is no cross-provider standard for placeholders [U], and escaping defaults differ
between sending platforms [V][DL-6][DL-8][EM-25]. Templates are therefore authored in
one neutral syntax and transpiled per platform at handoff. The neutral syntax is a
restricted Liquid subset: Shopify and Customer.io use Liquid natively, LiquidJS can
render it locally for previews, and it is readable in a review (PRD §14.4).

## Allowed constructs

| Construct | Allowed form | Notes |
|---|---|---|
| Output | `{{ customer.first_name }}` | The path must exist in the workflow's variable registry |
| Default | `{{ customer.first_name \| default: "there" }}` | The default text comes from the content file |
| Formatting filters | `money`, `date: "<format id>"`, `upcase`, `truncate: n` | Allow-list only |
| URL context | `{{ cart.recovery_url \| url }}` | Marks a value used as a whole URL |
| Conditional | `{% if order.tracking_url %} … {% else %} … {% endif %}` | Presence, boolean, or one comparison to a literal |
| Loop | `{% for item in order.line_items limit: 5 %} … {% endfor %}` | Only over registry variables of type `array` |
| Raw HTML | Not available | A variable is HTML only if the registry declares `trusted_html: true` |

The complete filter list is: `default`, `money`, `date`, `upcase`, `truncate`, `url`.

Everything else in Liquid is rejected by the placeholder linter (rule P-02):
assignments, captures, includes, any other filter, `elsif`, `unless`, and logic
nested more than two levels deep.

Inside a loop, `item.title` means the `title` field of the array's `items` in the
registry (`order.line_items[].title`). The loop variable may have any name except
`forloop`. Use only fields the registry lists for that array.

## Plugin runtime subset

When the plan has `runtime_profile`, templates are executed by the agency plugin runtime,
which implements only part of this language (`agents/contracts/email/runtime-profile.v2.json`,
golden cases in `render-vectors.json`, reference renderer `kit/lib/runtime-render.mjs`):

| Construct | Runtime form |
|---|---|
| Output | `{{ path }}`, then at most one of `\| url`, `\| money`, `\| date: "short"` or `"long"`, then optionally `\| default: "…"` last |
| Loop | `{% for item in cart.line_items limit: N %} … {% endfor %}` (or `checkout.` / `order.line_items`), N 1–12, no nesting; item fields `title`, `variant_title`, `quantity`, `price`, `image_url`, `url` |
| Not available | `{% if %}`, `else`, `upcase`, `truncate`, other loop sources |

`money` uses `<scope>.currency` (loop items: the loop's scope); `date` formats in the store
timezone. `item.image_url` and `item.variant_title` can be empty, so write
`{{ item.image_url | url | default: "<hosted https placeholder>" }}`. The runtime appends UTM
and `amid` parameters to store links at send time; never add UTMs in a template.
`validate runtime` (RT-14, RT-15) and `export-plugin` enforce this.

## Semantics: escaped by default

Every output is HTML-escaped unless the registry marks the variable `trusted_html`.
You never add an escape filter and never rely on a value containing markup. The
handoff stage makes escaping true on each target platform; it is not the template's
job.

## The variable registry

Each workflow declares its variables (`workflows/<workflow_id>.workflow.json` →
`variables`); each content file lists the subset it uses (`variables_used`).

| Field | Purpose |
|---|---|
| `path` | Canonical name, for example `order.line_items[].title` |
| `type` | `string`, `number`, `money`, `date`, `url`, `boolean`, `array`, `object` |
| `required` | If true, the email must not send when it is missing |
| `fallback` | Text used when optional and missing |
| `source` | `event`, `customer_profile`, `store`, `computed` |
| `pii` | `none`, `personal`, `sensitive` |
| `context` | Where it may appear: `html_text`, `html_attr`, `url`, `subject` |
| `trusted_html` | Default false |
| `example` | Synthetic value used in fixtures and previews |
| `platform_map` | Target-specific name, filled by the handoff stage |

## Context rules (P-03, P-04)

| Where the placeholder sits | Context it needs | Rule |
|---|---|---|
| Text of a heading, paragraph, cell, button label | `html_text` | — |
| `mj-title` (becomes `<title>`) | `subject` or `html_text` | — |
| An attribute value such as `alt` or `title` | `html_attr` | Use single quotes inside filters |
| `href` or `src` | `url` | The placeholder is the whole value and carries `\| url` |
| A `style` attribute or `<style>` block | never | P-03 / P-04 |
| A tag name, an attribute name, or loose inside a tag | never | P-04 |

For fields of an array's `items` that declare no `context`, the toolkit allows text
and attribute use, and URL use for fields of type `url`.

Variables marked `sensitive` may not appear in subject lines or preview text (PRD SEC-9).

## Optional variables (P-05, P-08)

A variable with `required: false` must be safe when missing. Use one of:

    Hi {{ customer.first_name | default: "there" }},

    {% if order.tracking_url %} … content that needs it … {% endif %}

Never leave an optional variable bare. The fallback text comes from the content
file; do not write your own.

## Where each construct goes in an MJML source

MJML documents `mj-raw` for templating languages, and its minifier can throw on
template tokens [V][EM-1][EM-2][EM-3]. The toolkit therefore compiles with minify and
beautify off, and rule P-06 checks on every build that the compiled HTML carries
exactly the placeholders of the source.

### Output and inline logic: inside text

    <mj-text mj-class="text"><p>Hi {{ customer.first_name | default: "there" }}, we have received order {{ order.number }}.</p></mj-text>

    <mj-text mj-class="text"><p>{% if order.is_gift %}Your gift is on its way.{% else %}Your order is on its way.{% endif %}</p></mj-text>

### URLs: the whole attribute value

    <mj-button mj-class="btn-primary" href="{{ order.status_url | url }}">View your order</mj-button>
    <a class="ek-link" href="{{ order.tracking_url | url }}">Track your parcel</a>
    <mj-image mj-class="card-img" src="{{ product.image_url | url }}" alt="{{ product.title }}" />

### Quotes inside attribute values, `mj-title` and `mj-preview`

A double quote inside a double-quoted attribute ends the attribute. Use single quotes
in the filter argument there. It is the same placeholder; only the quote style differs.

    <mj-image mj-class="img" src="{{ item.image_url | url }}" alt="{{ item.title | default: 'Product' }}" width="120px" />
    <mj-title>Thanks, {{ customer.first_name | default: 'there' }}</mj-title>

In `mj-title` and `mj-preview` also write `&` as `&amp;`, `<` as `&lt;` and a literal
`"` as `&quot;`.

### Block logic: `mj-raw` between sections

A conditional or loop that wraps whole blocks goes in `mj-raw` as a direct child of
`mj-body`, between sections. Each wrapped block is a complete `mj-section`.

    <mj-raw>{% if order.tracking_url %}</mj-raw>
    <mj-section mj-class="section">
      <mj-column>
        <mj-button mj-class="btn-secondary" href="{{ order.tracking_url | url }}">Track your parcel</mj-button>
      </mj-column>
    </mj-section>
    <mj-raw>{% endif %}</mj-raw>

    <mj-raw>{% for item in order.line_items limit: 5 %}</mj-raw>
    <mj-section mj-class="section-tight"> … one item … </mj-section>
    <mj-raw>{% endfor %}</mj-raw>

For columns side by side (a product row), the loop tags are `mj-raw` children of the
section, around one `mj-column`:

    <mj-section mj-class="section-cards">
      <mj-raw>{% for product in featured_products limit: 2 %}</mj-raw>
      <mj-column mj-class="card" width="50%"> … one product … </mj-column>
      <mj-raw>{% endfor %}</mj-raw>
    </mj-section>

### Where block logic must not go

- Not inside `mj-column` between components, and not between rows or cells of an
  `mj-table`: the tag would sit directly inside a `<table>`, where HTML does not allow
  text, and a platform that re-parses the HTML may move it.
- Not inside a tag or attribute name, and not in CSS (P-04).

## What the fixtures do

`template lint` and `template preview` render the compiled HTML with three fixtures
built from each registry variable's `example`: all values present; all optional
variables missing; and an adversarial set (strings containing `<script>`, quotes and
very long values). The local `money`, `date` and `url` filters only approximate what
the sending platform will print; they exist to check escaping and layout, not exact
formats. Date format ids understood locally: `short`, `medium`, `long`, `full`,
`time`, `datetime`.

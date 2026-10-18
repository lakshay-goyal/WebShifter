---
id: select
title: Select
type: component
status: reference
version: 0.4.0
tags: [design-system, forms]
---
# Select

Choose one item from a native option list.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/select-reference.html) · [CSS](reference/select.css) · [Metadata](select.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** short and medium fixed lists with stable values — sorting, ship-to country, gift options, delivery speed, order reasons.

**Avoid:** autocomplete, searchable lists or large remote datasets; use a combobox-style adapter or a text input instead. Avoid a select when only two or three options are needed — [radio groups](../radio/Radio%20Group%20-%20Component.md) show every choice without a second click.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Default control in a filter toolbar or form | `outline` | Sort products · Featured |
| Control on a tinted panel, cart summary or sidebar | `filled` | Ship to · India, Japan, Germany… |
| Dense cart or checkout row that should stay light | `underline` | Gift wrap · Recycled kraft wrap (USD 3) |
| Long list with named groups | any variant + `<optgroup>` | Asia / Europe groups |
| Dense desktop toolbar only | `data-size="sm"` / `.ss-input--sm` | Newest |
| Checkout and address forms | `data-size="lg"` / `.ss-input--lg` | Choose a country |
| An unfinished choice | placeholder option with `value=""` | Choose a speed |
| A choice that failed validation | `aria-invalid="true"` + message | We cannot ship to this address yet — choose another country |
| A choice the adapter confirmed | `data-state="success"` | Portugal is inside the standard shipping zone |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-input--outline\|filled\|underline` | Shared text-input variant; default is `outline`. |
| `class` | `ss-input ss-select` — the base class is unused on its own. |
| `data-size` / `ss-select--sm|lg` | `sm` (40px), default 44px, `lg` (52px); the shared `ss-input--sm|lg` classes stay accepted. |
| `id` + `<label for>` | Required visible label; `aria-label` only when a visible label is genuinely impossible. |
| `options` / `<optgroup label>` | Stable value plus human-readable label, ordered by business meaning. |
| `multiple` | Supported natively; the chevron and `appearance: none` apply to single selects only. |
| `required` / `aria-invalid` | Reject an empty selection; mark the control and describe the fix in the message. |
| message slot | `.ss-input-error` / `.ss-input-success` under the control; the `field` component adds the labelled version. |

## Variants, states and behavior

The three appearances come from the shared input variants; the select adds only the chevron, the reserved
end padding, sizes on `data-size`, and the cursor. Because the chevron is the single `background-image`
layer of a single select, it survives re-themed fills.

States: empty (a placeholder option with `value=""` reads muted while chosen where the engine supports
`:has()`, and the option list keeps its normal text colour), chosen, hover, focus-visible (the shared 3px
outline), disabled (muted and removed from the tab order), invalid (shared danger border and message)
and success (shared success border after a real check, for example a shipping-zone test). Keyboard
behavior, type-ahead, Escape and touch pickers belong to the platform, so keep the native element and
do not emulate the popup. A `change` event must not submit the surrounding form or navigate unless the
label says so.

## Accessibility

Always associate a visible label. Group long lists with `<optgroup>` rather than duplicating selects.
Preserve the native picker: replacing it with a `<div>` list breaks type-ahead, touch pickers and
assistive-technology announcements. Do not rely on colour alone for the invalid or success state — the
message carries the fix or the confirmation. Multiline option names are truncated by the platform;
keep option text short and put prices and time windows in the message, not in the selected value where
they would break layout.

## Responsive and content rules

The control fills its container and wraps its label above it, so it never overflows at 320px. Product
and country names can be long: keep option labels to a few words and let the control truncate. Never
truncate business-critical values such as currency codes. Reserve room for the chevron through
`--ss-select-padding-end` when a theme uses a larger indicator or shorter size.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-select-padding-end` | `--ss-space-10` | Space reserved for the chevron. |
| `--ss-select-chevron` | inline SVG data URI | Chevron image of a single select. |
| `--ss-select-chevron-size` | `.75rem` | Chevron width; height follows the image ratio. |
| `--ss-select-gap` | `--ss-space-2` | Space between label, control and help text. |
| `--ss-select-placeholder-color` | `--ss-color-text-muted` | Closed select while the placeholder option is chosen. |

Shape, fill, border and text colour come from the shared `text-input` hooks (`--ss-input-radius`,
`--ss-input-background`, `--ss-input-border-color`, `--ss-input-padding-x`, `--ss-input-min-block-size`,
`--ss-input-danger-color`, `--ss-input-success-color`). The default chevron is drawn at a mid tone so it
stays visible on light and dark surfaces; replace it through `--ss-select-chevron` for a brand-specific
mark.

## Dependencies and adoption

`text-input` (shared variants, sizes, states and message slots). No JavaScript. The platform adapter
owns the option data, validation on the server, dependent field updates and any submit-on-change
behavior; `multiple` and combobox behavior belong to the platform, not to this reference.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-912)

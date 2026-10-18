---
id: select
title: Select
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Select

Choose one item from a native option list.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/select-reference.html) · [CSS](reference/select.css) · [Metadata](select.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** short and medium fixed lists with stable values — sorting, ship-to country, gift options, order reasons.

**Avoid:** autocomplete, searchable lists or large remote datasets; use a combobox-style adapter or a text input instead. Avoid a select when only two or three options are needed — [radio groups](../radio/Radio%20Group%20-%20Component.md) show every choice without a second click.

| Need | Variant |
| --- | --- |
| Default control in a filter toolbar or form | `outline` |
| Control on a tinted panel, cart summary or sidebar | `filled` |
| Dense cart or checkout row that should stay light | `underline` |
| Long list with named groups | any variant + `<optgroup>` |
| Dense desktop toolbar only | `.ss-input--sm` |
| Checkout and address forms | `.ss-input--lg` |
| Choice out of range or missing | `aria-invalid="true"` + message |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-input--outline\|filled\|underline` | Shared text-input variant; default is `outline`. |
| `class` | `ss-input ss-select` — the base class is unused on its own. |
| `class` size | `ss-input--sm` (40px), default 44px, `ss-input--lg` (52px). |
| `id` + `<label for>` | Required visible label; `aria-label` only when a visible label is genuinely impossible. |
| `options` / `<optgroup label>` | Stable value plus human-readable label, ordered by business meaning. |
| `multiple` | Supported natively; the chevron and `appearance: none` apply to single selects only. |
| `required` / `aria-invalid` | Reject an empty selection; mark the control and describe the fix in the help text. |
| help slot | `.ss-input-error` under the control when the message explains an error. |

## Variants, states and behavior

The three appearances come from the shared input variants; the select adds only the chevron, the reserved
end padding and the cursor. Because the chevron is the single `background-image` layer of a single
select, it survives re-themed fills. The reference shows every variant, all three sizes, a disabled
control and an invalid control with its message.

States are native: empty (placeholder option), chosen, hover, focus-visible (the shared 3px outline),
disabled (muted and removed from the tab order) and invalid (danger border from the shared input plus a
danger-tone message). Keyboard behavior, type-ahead, Escape and touch pickers belong to the platform, so
keep the native element and do not emulate the popup. A `change` event must not submit the surrounding
form or navigate unless the label says so.

## Accessibility

Always associate a visible label. Group long lists with `<optgroup>` rather than duplicating selects.
Preserve the native picker: replacing it with a `<div>` list breaks type-ahead, touch pickers and
assistive-technology announcements. Do not rely on colour alone for the invalid state — the message
carries the fix. Multiline option names are truncated by the platform; keep option text short.

## Responsive and content rules

The control fills its container and wraps its label above it, so it never overflows at 320px. Product
and country names can be long: keep option labels to a few words and let the control truncate. Never
truncate business-critical values such as currency codes. Reserve room for the chevron through
`--ss-select-padding-end` when a theme uses a larger indicator.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-select-padding-end` | `--ss-space-10` | Space reserved for the chevron. |
| `--ss-select-chevron` | inline SVG data URI | Chevron image of a single select. |
| `--ss-select-chevron-size` | `.75rem` | Chevron width; height follows the image ratio. |
| `--ss-select-gap` | `--ss-space-2` | Space between label, control and help text. |

Shape, fill, border and text colour come from the shared `text-input` hooks (`--ss-input-radius`,
`--ss-input-background`, `--ss-input-border-color`, `--ss-input-padding-x`,
`--ss-input-min-block-size`). The default chevron is drawn at a mid tone so it stays visible on light
and dark surfaces; replace it through `--ss-select-chevron` for a brand-specific mark.

## Dependencies and adoption

`text-input` (shared variants, sizes and states). No JavaScript. The platform adapter owns the option
data, validation on the server, dependent field updates and any submit-on-change behavior;
`multiple` and combobox behavior belong to the platform, not to this reference.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-912)

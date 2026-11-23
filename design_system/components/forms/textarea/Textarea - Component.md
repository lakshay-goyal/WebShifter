---
id: textarea
title: Textarea
type: component
status: reference
version: 0.5.0
tags: [design-system, forms]
---
# Textarea

Capture multiline plain text.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/textarea-reference.html) · [CSS](reference/textarea.css) · [Metadata](textarea.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** order or delivery notes, gift messages, product personalisation, return reasons and support messages — free text that may run to several lines.

**Avoid:** single-line values (`text-input`), rich text with formatting, and limits you cannot explain to the shopper.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Checkout notes and support forms | `outline` (default) | Order note · Anything we should know? |
| Message inside a bordered panel such as a cart drawer | `filled` | Gift message · Gift wrap the tote and add a card |
| Editorial layout with a visible label above | `underline` | Review · How did the fit work out? |
| A visible length limit | `maxlength` + `.ss-textarea-meta` | Illustrative limit: 200 characters |
| The limit reached | counter `data-state="limit"` | 37/37 |
| A draft the adapter saved or a field it confirmed | `data-state="success"` | Preview passed: 25 characters |
| A field that failed validation | `aria-invalid="true"` + `.ss-input-error` | Add one more sentence so the seller can process the return |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-input .ss-textarea` | Both classes are applied together; the input class supplies the surface, the textarea class the height and resize. |
| `data-variant` / `ss-textarea--*` | `outline` (default), `filled`, `underline`. |
| `data-resize` / `ss-textarea--*` | `vertical` (default), `none`, `auto`. CSS ships `vertical` and `none`; `auto` is adapter-guided growth or `field-sizing: content` where supported. |
| `rows` | Default 4 in the reference; `--ss-textarea-min-height` is the effective minimum. |
| `maxlength` | Optional; state it in the meta row and keep the counter honest. |
| `.ss-textarea-meta` | Hint and count row under the field, linked with `aria-describedby`; the `field` component can host the same numbers in `.ss-field-meta` + `.ss-field-counter`. |
| `.ss-textarea-meta-count` | Tabular count; add `data-state="limit"` (or `.ss-textarea-meta-count--limit`) at the limit. |
| `.ss-input-error` / `.ss-input-success` | Inline message slots from `text-input`; pair with `aria-invalid="true"` or `data-state="success"` and `aria-describedby`. |

## Variants, states and behavior

The three surfaces match `text-input`: filled and underline override the same
`--ss-input-background` and `--ss-input-border-color` hooks, so a project rethemes both components at
once. Vertical resize stays enabled by default (and is the only axis whose sizing CSS ships in this
reference without a browser feature check), and the minimum height (`--ss-textarea-min-height`,
8rem) only sets the starting block size. `--ss-textarea-max-height` caps both the resize handle and
`field-sizing` growth; `data-resize="auto"` grows with content in supporting browsers and otherwise
stays at the default resize until the adapter grows it.

Invalid, disabled, readonly and success reuse the input states: danger border plus a specific message
for invalid, muted text and no tab stop for disabled, selectable text for readonly, success border
after a real check. The reference shows each variant, two `rows` values, all three resize values, both
counter tones and every inactive state.

The counter is application state. Update it on input without announcing every keystroke — expose the
remaining characters through a polite status region only when the limit is close, and switch the
counter to `data-state="limit"` when the documented limit is reached. Sample values in the reference
match their counters exactly (54 characters for 54/200).

## Accessibility

A visible label is required. Describe the field with `aria-describedby` pointing at both the hint and
the message elements (and the counter id when it exists). Never remove paste, selection or vertical
resize: they are assistive-technology features, not decoration. If the limit is enforced, block
submission with a specific message instead of truncating the shopper's words silently. Success is
announced by its message, never by colour alone.

## Responsive and content rules

The textarea is fluid, keeps its resize axis and wraps long unbroken strings. Do not set a fixed
height in inline styles — a longer value would scroll inside a box the shopper cannot grow; use
`--ss-textarea-min-height` and `--ss-textarea-max-height` instead. Keep the meta row wrapping: hint on
the first line, count at the inline end when space allows.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-textarea-min-height` | `8rem` | Minimum height before the user resizes. |
| `--ss-textarea-max-height` | `none` | Growth cap for the resize handle and field-sizing growth. |
| `--ss-textarea-meta-color` | `--ss-color-text-muted` | Hint and character-count row. |
| `--ss-textarea-meta-limit-color` | `--ss-color-danger` | Counter once `data-state="limit"` is set. |
| `--ss-input-*` | input defaults | Surface, border, radius, padding and success/invalid tones come from `text-input`. |

## Dependencies and adoption

`text-input` supplies the surface, variants, states and the success message slot; keep both classes on
the element. The platform adapter owns the live character count, the submit-side length validation,
draft saving and any auto-growth behavior.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-892)

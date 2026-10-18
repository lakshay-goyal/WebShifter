---
id: textarea
title: Textarea
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Textarea

Capture multiline plain text.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/textarea-reference.html) · [CSS](reference/textarea.css) · [Metadata](textarea.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** order or delivery notes, gift messages, product personalisation, return reasons and support messages — free text that may run to several lines.

**Avoid:** single-line values (`text-input`), rich text with formatting, and limits you cannot explain to the shopper.

| Need | Variant |
| --- | --- |
| Checkout notes and support forms | `outline` (default) |
| Message inside a bordered panel such as a cart drawer | `filled` |
| Editorial layout with a visible label above | `underline` |
| A visible length limit | `maxlength` + `.ss-textarea-meta` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-input .ss-textarea` | Both classes are applied together; the input class supplies the surface, the textarea class the height and resize. |
| `data-variant` / `ss-textarea--*` | `outline` (default), `filled`, `underline`. |
| `rows` | Default 4 in the reference; `--ss-textarea-min-height` is the effective minimum. |
| `maxlength` | Optional; state it in the meta row and keep the counter honest. |
| `.ss-textarea-meta` | Hint and count row under the field, linked with `aria-describedby`. |

## Variants, states and behavior

The three surfaces match `text-input`: filled and underline override the same
`--ss-input-background` and `--ss-input-border-color` hooks, so a project rethemes both components at
once. Vertical resize stays enabled, and the minimum height (`--ss-textarea-min-height`, 8rem) only
sets the starting block size.

Invalid, disabled and readonly reuse the input states: danger border plus a specific message for
invalid, muted text and no tab stop for disabled, selectable text for readonly. The reference shows
each variant, the count row with sample text, and both inactive states.

The counter is application state. Update it on input without announcing every keystroke — expose the
remaining characters through a polite status region only when the limit is close. The sample value in
the reference is 54 characters, so the static `54/200` row is accurate for that content.

## Accessibility

A visible label is required. Describe the field with `aria-describedby` pointing at both the hint and
the message elements. Never remove paste, selection or vertical resize: they are assistive-technology
features, not decoration. If the limit is enforced, block submission with a specific message instead
of truncating the shopper's words silently.

## Responsive and content rules

The textarea is fluid, keeps `resize:vertical` and wraps long unbroken strings. Do not set a fixed
height in inline styles — a longer value would scroll inside a box the shopper cannot grow. Keep the
meta row wrapping: hint on the first line, count at the inline end when space allows.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-textarea-min-height` | `8rem` | Minimum height before the user resizes. |
| `--ss-textarea-meta-color` | `--ss-color-text-muted` | Hint and character-count row. |
| `--ss-input-*` | input defaults | Surface, border, radius and padding come from `text-input`. |

## Dependencies and adoption

`text-input` supplies the surface, variants and states; keep both classes on the element. The platform
adapter owns the live character count, the submit-side length validation and any draft saving.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-892)

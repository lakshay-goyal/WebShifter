---
id: text-input
title: Text input
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Text input

Capture a short single-line value with native form semantics.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/text-input-reference.html) · [CSS](reference/text-input.css) · [Metadata](text-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** names, email, phone, postcodes and short identifiers — any single-line value that native validation and autofill can describe.

**Avoid:** multiline text (use `textarea`), a constrained set of options (`select`, radio group) or a search field with its own status output (`search-input`).

| Need | Variant |
| --- | --- |
| Standard checkout, account and support fields | `outline` (default) |
| Dense forms on a panel that already has borders | `filled` |
| Editorial or minimal layout with a visible label above | `underline` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-input--*` | `outline` (default), `filled`, `underline`. |
| `data-size` / `ss-input--sm|lg` | `sm` 40px, default 44px, `lg` 52px; padding and text size follow. |
| label | Required and visible; `<label for>` points at the input id. |
| `.ss-input-group` | Optional wrapper that positions a leading `.ss-input-icon` or a trailing `.ss-input-action`. |
| `.ss-input-error` | Message under the field; pair it with `aria-invalid="true"` and `aria-describedby`. |
| `type`, `autocomplete`, `inputmode` | Purpose-specific hints. Keep the optional trailing control from replacing the label. |

## Variants, states and behavior

Variants set `--ss-input-background` and `--ss-input-border-color`; the base rule reads them, so a
project can retheme one appearance without touching the others. Underline removes the side borders and
inline padding, and filled uses the subtle surface instead of a border.

Hover deepens the border, focus turns it to the action color, and invalid switches it to danger; the
shared focus-visible outline from the foundation is never removed. Disabled fields mute their text,
leave the tab order and stay visible; readonly fields keep the value selectable and still submit it.
The reference shows all three variants, three sizes, invalid, disabled, readonly, a leading icon and a
trailing action that uses a native reset button, so the sample needs no script.

## Accessibility

Every field needs a persistent visible label — a placeholder is not a label. Native `type` and
`autocomplete` keep platform autofill and validation working. Invalid fields carry
`aria-invalid="true"` and describe themselves with the message id; keep typed text after a failed
submit. Icons inside the group are decorative (`aria-hidden="true"`); interactive trailing controls
need their own accessible name.

## Responsive and content rules

The input is fluid with `min-inline-size:0`, so it shrinks inside flex and grid layouts without
scrolling the page. Readonly and disabled values are configured states — never shorten them with
`text-overflow` alone. Long unbroken values wrap in the message, not inside the field.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-input-radius` | `--ss-radius-control` | Corner radius of every variant. |
| `--ss-input-background` | `--ss-color-surface` | Field fill; filled and underline declare their own. |
| `--ss-input-border-color` | `--ss-color-border` | Resting border of the outline and filled variants. |
| `--ss-input-border-color-hover` | `--ss-color-text-muted` | Border while the pointer is over the field. |
| `--ss-input-padding-x` | `--ss-control-padding-x` | Inline padding. |
| `--ss-input-min-block-size` | `--ss-component-text-input-min-block-size` | Control height. |
| `--ss-input-color` | `--ss-component-text-input-color` | Entered text color. |

## Dependencies and adoption

No dependencies — shared tokens and base styles only. `field` composes this component with a label,
help and error; `select`, `date-input`, `file-input`, `search-input` and `textarea` reuse the same
classes, so keep `.ss-input` on any control that shares the surface. The platform adapter owns
validation, submission, server errors and any trailing action behavior.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-844)

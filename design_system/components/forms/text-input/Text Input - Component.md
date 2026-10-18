---
id: text-input
title: Text input
type: component
status: reference
version: 0.4.0
tags: [design-system, forms]
---
# Text input

Capture a short single-line value with native form semantics.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/text-input-reference.html) · [CSS](reference/text-input.css) · [Metadata](text-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** names, email, phone, postcodes, coupon codes and short identifiers — any single-line value that native validation and autofill can describe.

**Avoid:** multiline text (use `textarea`), a constrained set of options (`select`, radio group) or a search field with its own status output (`search-input`).

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Standard checkout, account and support fields | `outline` (default) | Email address · name@example.com |
| Dense forms on a panel that already has borders | `filled` | Full name · Alex Morgan |
| Editorial or minimal layout with a visible label above | `underline` | Order reference · SS-10482 |
| Currency, unit or percentage context | `outline` + `.ss-input-affix` | USD 50 per card |
| Code entry with an immediate apply action | `.ss-input-group[data-attached]` | Discount code · Apply |
| A value the adapter confirmed | `data-state="success"` | Address verified — standard delivery is available |
| A value that failed validation | `aria-invalid="true"` (`ss-input--invalid` alias) | Enter an email address such as name@example.com |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-input--*` | `outline` (default), `filled`, `underline`. |
| `data-size` / `ss-input--sm|lg` | `sm` 40px, default 44px, `lg` 52px; padding and text size follow. |
| label | Required and visible; `<label for>` points at the input id. |
| `.ss-input-group` | Optional wrapper; positions a leading `.ss-input-icon` or a trailing `.ss-input-action`. |
| `.ss-input-affix` | Static prefix or suffix (currency, unit, short text). `.ss-input-affix--end` flips the padding to the trailing side. |
| `.ss-input-affix-button` | Small in-field button for a clear action; needs its own `aria-label`. |
| `.ss-input-group[data-attached]` | Input plus attached trailing `.ss-button` — the coupon-code pattern. The group paints the surface; the input keeps its padding. |
| `.ss-input-error` / `.ss-input-success` | Inline message slot; pair with `aria-invalid="true"` or `data-state="success"` and `aria-describedby`. The `field` component supplies the full labelled version. |
| `type`, `autocomplete`, `inputmode` | Purpose-specific hints. Keep the optional trailing control from replacing the label. |

## Variants, states and behavior

Variants set `--ss-input-background` and `--ss-input-border-color`; the base rule reads them, so a
project can retheme one appearance without touching the others. Underline removes the side borders and
inline padding, and filled uses the subtle surface instead of a border. Sizes set padding, text size
and minimum height only.

States: hover deepens the border; focus turns it to the action color and keeps the shared focus-visible
outline; invalid switches it to `--ss-input-danger-color`; success to `--ss-input-success-color`;
disabled mutes text, uses the subtle surface and leaves the tab order; readonly keeps the value
selectable and still submits it. Invalid and success borders survive hover and focus through the
`--ss-input-border-color-hover` hook.

Composition: when a group contains a static `.ss-input-affix` or carries `data-attached`, the group
paints border, radius and background from the same `--ss-input-*` hooks while the inner input goes
borderless — set the variant class on the group (`class="ss-input-group ss-input--filled"`) and keep
the input and button as direct children. `.ss-input-action` remains the absolute-positioned trailing
control; do not combine it with a trailing affix.

## Accessibility

Every field needs a persistent visible label — a placeholder is not a label. Native `type` and
`autocomplete` keep platform autofill and validation working; use the checkout tokens
(`email`, `tel`, `name`, `address-line1`, `address-level2`, `postal-code`). Invalid fields carry
`aria-invalid="true"` and describe themselves with the message id; keep typed text after a failed
submit. Success is announced by its message, not by colour. Icons inside the group are decorative
(`aria-hidden="true"`); interactive trailing or affix controls need their own accessible name and a
target of at least 24px (36px where the layout allows).

## Responsive and content rules

The input is fluid with `min-inline-size:0`, so it shrinks inside flex and grid layouts without
scrolling the page. Readonly and disabled values are configured states — never shorten them with
`text-overflow` alone. Keep affix text short and language-neutral (`USD`, `%`, `kg`); a long suffix
must wrap out of the field instead of shrinking it. Long unbroken values wrap in the message, not
inside the field.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-input-radius` | `--ss-radius-control` | Corner radius of every variant, the group surface and the attached button. |
| `--ss-input-background` | `--ss-color-surface` | Field fill; filled and underline declare their own. |
| `--ss-input-border-color` | `--ss-color-border` | Resting border of the outline and filled variants and of a surface-painted group. |
| `--ss-input-border-color-hover` | `--ss-color-text-muted` | Border while the pointer is over the field or its group. |
| `--ss-input-padding-x` | `--ss-control-padding-x` | Inline padding. |
| `--ss-input-min-block-size` | `--ss-component-text-input-min-block-size` | Control height. |
| `--ss-input-color` | `--ss-component-text-input-color` | Entered text color. |
| `--ss-input-danger-color` | `--ss-color-danger` | Invalid border, hover/focus and the group surface around an invalid input. |
| `--ss-input-success-color` | `--ss-color-success` | Success border, hover/focus, the success message and the group surface around a successful input. |
| `--ss-input-affix-color` | `--ss-color-text-muted` | Currency prefix, unit suffix and affix text. |
| `--ss-input-affix-padding` | `--ss-space-3` | Space between an affix and the field edge. |
| `--ss-input-affix-gap` | `--ss-space-2` | Space between an affix and the field value. |

## Dependencies and adoption

No hard dependencies — shared tokens and base styles only. `field` composes this component with a
label, help, counter and message slots; `select`, `date-input`, `file-input`, `search-input` and
`textarea` reuse the same classes, so keep `.ss-input` on any control that shares the surface. The
platform adapter owns validation, submission, server errors, coupon application and any trailing or
affix action behavior.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-844)

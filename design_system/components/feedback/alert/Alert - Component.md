---
id: alert
title: Alert
type: component
status: reference
version: 0.3.0
tags: [design-system, feedback]
---
# Alert

Present contextual feedback that remains visible.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/alert-reference.html) · [CSS](reference/alert.css) · [Metadata](alert.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** messages that stay in the layout until the situation changes — promo-code rejections, address and payment warnings, delivery notes, order confirmations.

**Avoid:** short-lived confirmations (use `toast`), field-level messages already covered by a form field, and marketing copy that is not a result.

| Need | Variant |
| --- | --- |
| Message is the only content in the region | `soft` (default) |
| Context inside a card, form or summary | `outline` |
| Dense layouts, per-field messages, stacked results | `rail` |
| Quiet policy or production note without colour | tone `neutral` |
| A finished action to trust | tone `success` |
| Attention needed before continuing | tone `warning` |
| Blocking failure such as a declined payment | tone `danger` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-alert--soft\|outline\|rail` | Paint level; default is `soft`. |
| `data-tone` / `ss-alert--info\|neutral\|success\|warning\|danger` | Colour pair for fill, ink, border and icon; `info` by default. |
| `data-dismissible` | Marks an alert the adapter may remove; the reference never removes it. |
| icon | Decorative inline SVG with `aria-hidden="true"`; optional. |
| title / message | One specific outcome plus the next step. Both optional, at least one required. |
| actions | Links styled by the alert; one action per alert. |
| `.ss-alert-close` | Icon button for dismissal; needs an explicit name such as `aria-label="Dismiss"`. |

## Variants, states and behavior

All variants share one anatomy: optional icon, `.ss-alert-body` with title and message, optional close
button. `soft` fills the region with the tone's subtle colour, `outline` keeps the surface and draws the tone
on the border, and `rail` drops the full border for an inline-start accent (`--ss-alert-rail-width`,
`--ss-alert-rail-color`). Tones set `--ss-alert-ink` and `--ss-alert-fill`; `outline` and `rail` paint
`--ss-alert-surface` instead. The reference shows all five tones, all three variants, a dismissible alert, an
action link, multi-paragraph content and a message-only alert.

The reference is static. Dismissal, live insertion and re-announcement belong to the platform adapter:
insert the container first, then fill it with the result, and keep the alert until the message is resolved or
dismissed. Re-announcing on every rerender is worse than not announcing at all.

## Accessibility

Use `role="status"` for results the shopper can wait for — add to cart, filter applied, wishlist saved — and
reserve `role="alert"` for urgent, corrective messages such as a declined payment. Both roles belong on the
message container and should exist in the DOM before the text changes; keep the close button outside the
live region so dismissal is not announced as a result.

Never encode meaning in colour alone: the icon and the wording carry it. The close button needs an
accessible name, and dismissal that removes information needs an adjacent confirmation or undo. Decorative
icons stay `aria-hidden="true"`, and links inside an alert inherit the tone colour and stay underlined.

## Responsive and content rules

The alert is a wrapping flex row: the body takes the remaining width, the icon and close button never
shrink, and `overflow-wrap:anywhere` keeps long codes such as `SPRING-SALE-2026-EXTENDED-DRAFT` inside a
320px column. Keep one outcome and one action per alert; move lists of errors into a validation summary
linked from the fields, and keep multi-paragraph bodies on the `--ss-space-1` gap.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-alert-ink` | `--ss-component-alert-ink` | Text and icon colour; each tone sets its own. |
| `--ss-alert-fill` | `--ss-component-alert-fill` | Background of the soft variant; each tone sets its own. |
| `--ss-alert-surface` | `--ss-color-surface` | Background of the outline and rail variants. |
| `--ss-alert-border-color` | `transparent` | Border; the outline variant uses `currentColor`. |
| `--ss-alert-rail-width` | `--ss-space-1` | Inline-start accent thickness in the rail variant. |
| `--ss-alert-rail-color` | `currentColor` | Inline-start accent colour in the rail variant. |
| `--ss-alert-radius` | `--ss-radius-control` | Corner radius of every variant. |
| `--ss-alert-padding` | `--ss-component-alert-padding` | Inner padding. |
| `--ss-alert-gap` | `--ss-space-3` | Space between icon, body and close button. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependency IDs. The reference close button and the
action link are inert by design — the platform adapter owns dismissal, undo, server errors and the
authoritative order or cart state.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1362)

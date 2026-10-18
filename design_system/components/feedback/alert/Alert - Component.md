---
id: alert
title: Alert
type: component
status: reference
version: 0.4.0
tags: [design-system, feedback]
---
# Alert

Present contextual feedback that remains visible.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/alert-reference.html) · [CSS](reference/alert.css) · [Metadata](alert.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** messages that stay in the layout until the situation changes — delivery thresholds, stock warnings, promo-code rejections, address and payment failures, consent and shipping notes.

**Avoid:** short-lived confirmations (use `toast`), field-level messages already covered by a form field, and marketing copy that is not a result.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Message is the only content in the region | `soft` (default) | Free delivery over $50 |
| Context inside a card, form or summary | `outline` | Order confirmed |
| Dense layouts, per-field messages, stacked results | `rail` | Only 2 left in stock |
| Full-width site strip: shipping promo, sale or cookie notice | `banner` | Free shipping this week |
| Quiet policy or production note without colour | tone `neutral` | Made-to-order item |
| Context that helps the shopper continue | tone `info` (default) | Free returns within 30 days |
| A finished action to trust | tone `success` | Payment received |
| Attention needed before continuing | tone `warning` | Check the delivery address |
| Blocking failure such as a declined payment | tone `danger` | Payment failed |
| Running promotion or campaign strip | tone `sale` | Sample offer applied |

`data-variant` and the matching `ss-alert--*` class are interchangeable. Tones exist as both `data-tone="…"` and `ss-alert--…` class hooks, except `sale`, where the class form `ss-alert--sale` is the tone and the banner-style paint is `data-variant="banner"`.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-alert--soft\|outline\|rail\|banner` | Paint level; default is `soft`. `banner` stretches to the full width, squares the corners and drops the inline border. |
| `data-tone` / `ss-alert--info\|neutral\|success\|warning\|danger\|sale` | Colour pair for fill, ink, border and icon; `info` by default. |
| `data-dismissible` | Marks an alert the adapter may remove; the reference never removes it. |
| icon | Decorative inline SVG with `aria-hidden="true"`; optional. |
| title / message | One specific outcome plus the next step. Both optional, at least one required. |
| actions | `.ss-alert-actions` row holding one or two links styled by the alert. |
| `.ss-alert-close` | Icon button for dismissal; needs an explicit name such as `aria-label="Dismiss"`. |

## Variants, states and behavior

All appearances share one anatomy: optional icon, `.ss-alert-body` with title and message, optional
`.ss-alert-actions` row, optional close button. `soft` fills the region with the tone's subtle colour,
`outline` keeps the surface and draws the tone on the border, `rail` drops the full border for an
inline-start accent (`--ss-alert-rail-width`, `--ss-alert-rail-color`), and `banner` becomes a full-width
strip: `inline-size:100%`, square corners, no inline border, centred content with the actions row inline.
Tones set `--ss-alert-ink` and `--ss-alert-fill`; `outline`, `rail` and `banner` paint
`--ss-alert-surface` instead of the fill. The reference shows all four appearances, six tones, a
dismissible alert, one- and two-action rows, multi-paragraph content and a message-only alert.

The reference is static. Dismissal, live insertion and re-announcement belong to the platform adapter:
insert the container first, then fill it with the result, and keep the alert until the message is resolved or
dismissed. Re-announcing on every rerender is worse than not announcing at all. A dismissed banner needs
persistence (cookie or profile setting) and a way back, such as a link in the footer.

## Accessibility

Use `role="status"` for results the shopper can wait for — add to cart, filter applied, wishlist saved — and
reserve `role="alert"` for urgent, corrective messages such as a declined payment. Both roles belong on the
message container and should exist in the DOM before the text changes; keep the close button outside the
live region so dismissal is not announced as a result.

Never encode meaning in colour alone: the icon and the wording carry it. The close button needs an
accessible name, and dismissal that removes information needs an adjacent confirmation or undo. Decorative
icons stay `aria-hidden="true"`, and links inside an alert inherit the tone colour and stay underlined. The
banner is not a dialog: it must never trap focus or sit over the content that a keyboard user needs next.

## Responsive and content rules

The alert is a wrapping flex row: the body takes the remaining width, the icon and close button never
shrink, and `overflow-wrap:anywhere` keeps long codes such as `SPRING-SALE-2026-EXTENDED-DRAFT` inside a
320px column. The banner wraps its icon, body and close button onto extra lines on narrow screens while
staying centred. Keep one outcome and one action per alert; move lists of errors into a validation summary
linked from the fields, and keep multi-paragraph bodies on the `--ss-alert-body-gap` rhythm. One banner per
page, placed above the header.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-alert-ink` | `--ss-component-alert-ink` | Text and icon colour; each tone sets its own. |
| `--ss-alert-fill` | `--ss-component-alert-fill` | Background of the soft and banner variants; each tone sets its own. |
| `--ss-alert-surface` | `--ss-color-surface` | Background of the outline, rail and banner variants. |
| `--ss-alert-border-color` / `--ss-alert-border-width` | `transparent` / `--ss-border-thin` | Border paint and thickness; the outline variant uses `currentColor`. |
| `--ss-alert-rail-width` / `--ss-alert-rail-color` | `--ss-space-1` / `currentColor` | Inline-start accent in the rail variant. |
| `--ss-alert-radius` | `--ss-radius-control` | Corner radius of every variant; the banner sets `0`. |
| `--ss-alert-padding` | `--ss-component-alert-padding` | Inner padding; `--ss-alert-banner-padding` overrides it on the banner. |
| `--ss-alert-gap` | `--ss-space-3` | Space between icon, body and close button. |
| `--ss-alert-icon-size` / `--ss-alert-icon-offset` | `1.25rem` / `.125rem` | Decorative icon size and its optical offset from the first line. |
| `--ss-alert-body-gap` | `--ss-space-1` | Space between title, message and actions inside the body. |
| `--ss-alert-title-size` | `--ss-type-lead` | Title size; the body text stays at the inherited size. |
| `--ss-alert-actions-gap` / `--ss-alert-actions-margin` / `--ss-alert-actions-justify` | `--ss-space-2` / `--ss-space-2` / `flex-start` | Action row spacing and alignment. |
| `--ss-alert-close-size` | `2rem` | Touch target of the close button; grows with the control radius on coarse pointers. |
| `--ss-alert-banner-radius` / `--ss-alert-banner-padding` / `--ss-alert-banner-justify` | `0` / `--ss-space-3 --ss-component-alert-padding` / `center` | Banner corners, padding and content alignment. |
| `--ss-alert-align` | `flex-start` | Cross-axis alignment of the row (the banner sets `center`). |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependency IDs. The reference close button and the
action links are inert by design — the platform adapter owns dismissal, persistence, undo, server errors and
the authoritative order, stock or cart state.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1362)

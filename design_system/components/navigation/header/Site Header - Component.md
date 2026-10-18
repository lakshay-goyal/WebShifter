---
id: header
title: Site header
type: component
status: reference
version: 0.3.0
tags: [design-system, navigation]
---
# Site header

Provide site identity and primary navigation.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/header-reference.html) · [CSS](reference/header.css) · [Metadata](header.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** storefronts, agency sites and public applications that need identity, navigation and a cart entry point.

**Avoid:** a dense application command bar — that is a different composition with different keyboard rules.

| Need | Variant |
| --- | --- |
| Wide catalogue with search and a departments row | `marketplace` |
| Small catalogue, larger wordmark, visible cart label | `boutique` |
| Checkout or campaign surface: identity, search, cart only | `minimal` |
| Empty cart | same header; hide the count bubble or show `0` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-header--*` | `marketplace`, `boutique` or `minimal`. |
| `ss-header-bar` | First row: brand, optional search and `.ss-header-actions`. |
| `ss-header-brand` | Text link home; keep a real accessible name instead of an image-only mark. |
| `ss-header-nav` | Second-row departments (`marketplace`) or the inline primary nav (`boutique`). |
| `ss-header-icon` | Icon-only control; **requires** `aria-label`. Local to the header so the component keeps its dependency on `cluster` only. |
| `ss-header-cart` / `ss-header-cart-count` | Cart link plus count bubble; the bubble is decorative in markup, so the cart carries its own label. |
| `ss-header-search` | Search affordance rendered as a button; the platform opens its own search overlay or input. |

## Variants, states and behavior

The three variants share one bar structure; only the padding, fill and where the nav sits change, so
switching is a single attribute. The reference shows all three, cart counts of zero and twelve,
icon-only buttons, hover and focus-visible states, and a sticky note.

Clicks and taps navigate normally — nothing in the header is scripted. Hover changes background,
border and color only. Focus-visible uses the shared 3px outline. Sticky behavior is an adapter
decision: the platform sets `position:sticky`, `inset-block-start:0` and `z-index:var(--ss-layer-sticky)`
and owns the scroll offset it introduces; the component ships no position rules.

## Accessibility

Give every `<nav>` a unique `aria-label` (`Primary`, `Departments`) and every icon-only control an
`aria-label`; the icons themselves are `aria-hidden="true"`. The cart’s accessible name must include
the count — either through an `aria-label` such as “Cart, 3 items” or through visible label plus
screen-reader text. A skip link precedes the header in the page composition. Never remove the
navigation links from the tab order to save space on mobile; wrap and reflow instead.

## Responsive and content rules

The bar wraps: on 320px the brand stays first and the actions wrap beneath it without horizontal
overflow. The search affordance grows on wide screens and never shrinks below `min(12rem,100%)`. Keep
the wordmark short, avoid oversized logo images, and let navigation labels wrap rather than
truncating them.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-header-padding` | `--ss-space-4` | Bar padding; each variant sets its own. |
| `--ss-header-background` | `--ss-color-surface` | Header fill. |
| `--ss-header-border-color` | `--ss-color-border` | Bottom rule and cart edge. |
| `--ss-header-gap` | `--ss-component-header-gap` | Space between bar groups. |
| `--ss-header-link-radius` | `--ss-radius-small` | Navigation link radius. |
| `--ss-header-actions-gap` | `--ss-space-2` | Gap between action controls, passed to the cluster layout. |
| `--ss-header-count-background` | `--ss-color-action` | Cart count bubble fill. |

## Dependencies and adoption

Depends on the `cluster` layout: `.ss-header-actions` and `.ss-header-nav-list` are rendered with
`.ss-cluster`, and the header tightens the cluster gap through its own hook. Disclosure navigation,
search inputs and account menus are composed inside the header by the platform adapter, which also
owns cart counts, authentication state and the sticky decision.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1174)

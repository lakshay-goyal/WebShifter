---
id: header
title: Site header
type: component
status: reference
version: 0.4.0
tags: [design-system, navigation]
---
# Site header

Provide site identity and primary navigation.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/header-reference.html) · [CSS](reference/header.css) · [Metadata](header.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** storefronts, agency sites and public applications that need identity, navigation and a cart entry point.

**Avoid:** a dense application command bar — that is a different composition with different keyboard rules.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Wide catalogue with search and a departments row | `marketplace` (default) | Search products, New in, Bags, Sale |
| Small catalogue, larger wordmark, visible cart label | `boutique` | Shop, Collections, About |
| Checkout or campaign surface: identity, search, cart only | `minimal` | Cart, Search |
| Merchandised promotion with a strip above the bar | `promo` | Free shipping on orders over USD 50 |
| Stop the header when the page scrolls | `data-sticky` | — |
| Empty cart | same header; hide the count bubble at zero | Cart, empty |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-header--*` | `marketplace` (default), `boutique`, `minimal` or `promo`. |
| `data-sticky` | Ships `position:sticky`, `inset-block-start:0` and `z-index:var(--ss-layer-sticky)`. |
| `ss-header-announcement` | Promo strip above the bar; 48–64px desktop, 40–48px mobile, top safe-area inset included. |
| `ss-header-announcement-message` | One short sentence plus at most one link; real offer data only. |
| `ss-header-bar` | First row: brand, optional search and `.ss-header-actions`. |
| `ss-header-brand` | Text link home; keep a real accessible name instead of an image-only mark. |
| `ss-header-nav` | Second-row departments (`marketplace`) or the inline primary nav (`boutique`). |
| `ss-header-nav-list` | Link row; `data-columns` turns it into a mega-row of department columns. |
| `ss-header-nav-group` | Column heading inside a mega-row; never a link. |
| `ss-header-icon` | Icon-only control; **requires** `aria-label`. Local to the header so the component keeps its dependency on `cluster` only. |
| `ss-header-cart` / `ss-header-cart-count` | Cart link plus count bubble; the bubble is decorative in markup, so the cart carries its own label. |
| `ss-header-cart-live` | Visually hidden polite live region (`aria-live="polite"`) carrying “Cart, 3 items”; updated by the adapter after the authoritative response. |
| `ss-header-search` | Search affordance rendered as a button; the platform opens its own search overlay or input. |
| `data-dismissible` / dismiss button | Marks the announcement strip the adapter may remove; the reference never removes it. |

The promotion strip is the same dismissible pattern as the alert banner: `ss-header-announcement`, an optional link, and a real `<button class="ss-header-icon" aria-label="Dismiss announcement">`. Dismissal, the 30-day memory and the promotion data are adapter work; the component only encodes the geometry and the honest copy rules.

## Variants, states and behavior

The four variants share one bar structure; only the padding, fill, where the nav sits and whether a
promotion strip is present change, so switching is a single attribute. The reference shows all four,
cart counts of zero, twelve and 99+, the live count announcement, the quiet icon cluster, a sticky
example and the mega-row composition.

Clicks and taps navigate normally — nothing in the header is scripted. Hover changes background,
border and color only. Focus-visible uses the shared 3px outline. `data-sticky` ships the position
rule (`position:sticky`, `inset-block-start:0`, `z-index:var(--ss-layer-sticky)`); the platform still
owns the scroll offset a sticky bar introduces for anchors and dialogs, and should keep the bar one
row tall so it does not eat the viewport on a narrow screen.

Cart count rules, encoded in markup and CSS: the bubble is hidden at zero (`data-count="0"` hides it,
or simply do not render it), the visible number caps at `99+` while the link keeps the real count in
its accessible name (`aria-label="Cart, 156 items"`), figures are tabular so the row does not jump,
and the count is announced from the polite live node `.ss-header-cart-live` with the same sentence.
Do not put `aria-live` on the decorative bubble: it is `aria-hidden`, so the live region would be
inert, and an unhidden bubble would announce a bare number. Update the live node from the
authoritative cart response; keep the previous value and revert when the request fails rather than
showing a stale optimistic number.

The promotion strip is one short sentence plus at most one link and one dismiss button. It is 48–64px
tall on desktop and 40–48px on mobile — a band it holds for one or two short lines — and it carries
the top safe-area inset so it stays clear of notches in standalone mobile contexts. A longer sentence
belongs on the page the promotion applies to, not in the strip. Only run it while the promotion is
genuinely live, and let the adapter remember the dismissal per browser for about 30 days. Never stack
two announcement strips.

## Accessibility

Give every `<nav>` a unique `aria-label` (`Primary`, `Departments`) and every icon-only control an
`aria-label`; the icons themselves are `aria-hidden="true"`. The cart’s accessible name must include
the count — either through an `aria-label` such as “Cart, 3 items” or through visible label plus
screen-reader text. The visible count bubble is decorative, so the live announcement sits in its own
polite node and is spoken once, with context. A skip link precedes the header in the page
composition. The dismiss control in the promotion strip needs an explicit name (“Dismiss
announcement”), and removing the strip must not be the only way a visitor learns about the offer —
the same promotion belongs on the page it applies to. Never remove the navigation links from the tab
order to save space on mobile; wrap and reflow instead.

## Responsive and content rules

The bar wraps: on 320px the brand stays first and the actions wrap beneath it without horizontal
overflow. The search affordance grows on wide screens and never shrinks below `min(12rem,100%)`.
Search and cart stay in the bar on every breakpoint — they never move into the mobile drawer, which
is a separate composition built from `disclosure-nav`. Keep the wordmark short, avoid oversized logo
images, and let navigation labels wrap rather than truncating them. Keep four to seven top-level
destinations (ten is the ceiling) and the same order on desktop and mobile; mega-row columns top out
at five columns and ten links per column.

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
| `--ss-header-announcement-background` | `--ss-color-text` (`promo` uses `--ss-color-sale`) | Promotion strip fill. |
| `--ss-header-announcement-color` | `--ss-color-surface` (`promo` uses `--ss-color-on-action`) | Promotion strip text and dismiss ink. |
| `--ss-header-announcement-min-block-size` | `3rem`, `2.5rem` below 48rem | Promotion strip height floor. |
| `--ss-header-announcement-padding-block` | `--ss-space-2`, `--ss-space-1` below 48rem | Promotion strip block padding; the top safe-area inset is added on top. |
| `--ss-header-z-index` | `--ss-layer-sticky` | Stacking level of a `data-sticky` header. |

## Dependencies and adoption

Depends on the `cluster` layout: `.ss-header-actions` and `.ss-header-nav-list` are rendered with
`.ss-cluster`, and the header tightens the cluster gap through its own hook. The actions region is
composed with the [icon button](../../actions/icon-button/Icon%20Button%20-%20Component.md)
family (quiet paint plus `ss-icon-button-badge`), and the mobile menu is a
[disclosure navigation](../disclosure-nav/Disclosure%20Navigation%20-%20Component.md) composition
inside a drawer. Search inputs and account menus are composed inside the header by the platform
adapter, which also owns cart counts, authentication state, promotion data, dismissal memory and the
`data-sticky` decision. Reference status means the reference markup and the CSS position rule ship
here; live data, optimistic-count reverts and assistive-technology acceptance still belong to the
project.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1174)

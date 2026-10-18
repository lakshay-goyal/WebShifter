---
id: link
title: Link
type: component
status: reference
version: 0.4.0
tags: [design-system, actions]
---
# Link

Navigate to a resource with a meaningful destination.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/link-reference.html) · [CSS](reference/link.css) · [Metadata](link.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** navigation with a real URL — policies, categories, support, order tracking, end-of-rail calls to action and deal links.

**Avoid:** triggering actions or form submission; use the button component and style an anchor only when it truly navigates.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Link inside body copy and policy lines | `inline` (default) | Returns policy, delivery estimator |
| Header, footer and menu rows | `navigation` | New in, Apparel, Help centre |
| Small legal and secondary text that recedes | `subtle` | Privacy policy, Terms of service |
| "View all products" style rail link | `cta` | View all new arrivals |
| Quiet link in a meta row, caption or order reference | `muted` | Order SS-2041, Shipping details |
| Deal and coupon link | `inline` + `data-tone="sale"` | See today's deals, Verify coupon |

Sizes are `sm` (small type for dense rows) and `md` (default, inherits the surrounding size); `small` and `medium` remain accepted aliases.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-link--*` | `inline` (default), `navigation`, `subtle`, `cta`, `muted`; each rule sets the ink, weight and decoration hooks. |
| `data-size` / `ss-link--*` | `sm` renders `--ss-type-small`; `md` (default) inherits the parent font size. |
| `data-tone="sale"` / `ss-link--sale` | Deal ink from `--ss-color-sale`; the offer wording must carry the meaning too. |
| `aria-current="page"` | Marks the active destination in menus and trails; navigation items also get weight and an underline. |
| `aria-disabled="true"` | Action-style anchors only; the adapter prevents navigation. |
| `href` | Required real destination; the platform adapter owns routing, locale prefixes and external-link handling. |
| label | Descriptive; never "click here". External destinations announce themselves in the label or adjacent copy. |
| icon-start / icon-end | Decorative direct-child SVG before or after the label, sized by `--ss-link-icon-size` (default `1em`); hide it with `aria-hidden="true"`. |

## Variants, states and behavior

Inline links are underlined by default so color is never the only signal. Navigation links rest as
plain text at medium weight, underline on hover and, for the current page, become bold with a
persistent underline. Subtle links recede to small muted text for legal areas. CTA links are bold,
rest un-underlined and underline on hover. Muted links stay at body size with a translucent rule
that the project can retune — they are the voice for order numbers, captions and dense meta rows.

States: hover shifts ink (and adds the underline where the variant defines it) without moving the
line; `:visited` tints follow the `--ss-link-visited-color` mix of the resting ink toward the text
color; focus-visible uses the shared 3px foundation outline. `aria-current="page"` wins over the
visited tint so the "you are here" cue stays stable. Disabled action-style anchors drop to 55%
opacity and lose the underline; they stay focusable so the reason can be read, and the adapter must
prevent the navigation — active feedback belongs to the button component, not to a styled anchor.

## Accessibility

Use `<a>` with a real `href`. Do not suppress the focus outline. Underlines satisfy WCAG 1.4.1 in
body copy; in menus, hover-only underlining is acceptable because the current item is also bolded,
and the navigation variant underlines the current page. Deal links keep their meaning in words
("see today's deals"), because the sale tone is a reinforcement, not the message. Long localized
URLs and labels wrap with `overflow-wrap:anywhere`.

## Responsive and content rules

Menus wrap rather than clip; use `.ss-link-list` for row layouts. Keep labels short enough for a
320px viewport. In dense PDP policies, prefer one inline link per paragraph so tap targets stay
separated by at least 8px of text. Icons scale from `--ss-link-icon-size` and align to the text
baseline; keep them decorative unless the link is icon-only, which needs an accessible label.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-link-color` | `--ss-color-action` | Resting ink; each variant sets its own. |
| `--ss-link-color-hover` | `--ss-color-action-hover` | Hover ink. |
| `--ss-link-visited-color` | resting ink mixed 72% toward `--ss-color-text` | Visited tint. |
| `--ss-link-decoration-color` | `currentColor` | Underline color; muted and sale set a lighter mix. |
| `--ss-link-underline-offset` | `.2em` | Underline distance. |
| `--ss-link-font-size` | `inherit` | Label size; `sm` sets `--ss-type-small`. |
| `--ss-link-font-weight` | `inherit` | Label weight; navigation sets medium, CTA and current set bold. |
| `--ss-link-icon-size` | `1em` | Decorative icon size in either slot. |
| `--ss-link-icon-gap` | `--ss-space-1` | Space between an icon-start or icon-end icon and the label. |
| `--ss-link-list-gap` | `--ss-space-4` | Gap inside `.ss-link-list`. |

## Dependencies and adoption

Shared tokens and base styles only. The platform adapter owns URL generation, locale prefixes,
external-link handling and analytics, and must prevent navigation on `aria-disabled` action anchors.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-46)

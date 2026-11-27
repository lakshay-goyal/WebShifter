---
id: color-block-card
type: pattern
status: reference
version: 0.5.0
---
# Colour-block product card

Product card whose media sits on a solid colour block, with variant name, price, plan options and a pill action.

[Pattern category](../Commerce%20-%20Pattern%20Library.md) · [Runnable composition](reference/color-block-card-reference.html) · [Composition CSS](reference/color-block-card.css)

Expressiveness: **expressive** · Industries: beverage, food, beauty, furniture, apparel, dtc · Mood: bold, playful · Variants: `media-block`, `full-tone`

## Content and anatomy

`article` labelled by its title, media block on `data-tone` feature colour, optional sticker (for example "Limited edition"), title containing the single product link, meta line, price (price component markup), optional plan `fieldset` with radios, and an add button whose accessible name includes the product.

Variants on the list (`data-variant`): `media-block` (colour media, surface body; Aura Bora style) and `full-tone` (the whole card takes the field and the button becomes an inverse pill).

## Flow and state ownership

The title link is stretched over the card with `::after`; the plan fieldset and the button sit above that overlay (`z-index`) so each control keeps native semantics and there is still exactly one link per card. Plan selection and add-to-cart state belong to the platform adapter (Shopify selling plans, WooCommerce subscriptions).

## Failure and edge cases

No plan options: omit the fieldset. Long variant names wrap. Out of stock: disable the button with a visible reason and keep the link. Do not put interactive elements inside the link.

## Accessibility and motion

One focusable link per card and a focus ring drawn on the card via `:has(:focus-visible)`. The image is decorative (`alt=""`) because the title names the product; give it real alt text if the image adds information. Feature pairs and sticker pairs are contrast-checked by `tools/validate.py`. Hover zoom only runs without reduced motion.

## Kit counterparts

SH: the colour-block ProductCard the kits team is adding to `packages/components` (counterpart of `product-card`). WP: the `product-card` component plus a tone attribute. Not shipped yet; use this contract as the target.

## Customize and adapt

Choose the brand, mode and density first. The look comes from theme tokens: feature colour pairs, `semantic.display.*`, `semantic.radius.feature`, `semantic.shape.*`, `semantic.rotate.*` and `semantic.motion.*` (see `themes/bold-dtc`, `themes/playful-pop`, `themes/furniture-warm`). Override those in a project theme rather than hard-coding colours. Change composition through a named variant when hierarchy changes. Preserve DOM reading order, labels and focus handling. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Passes axe WCAG 2.2 AA at 1280px and has no horizontal overflow at 320px in every shipped brand and mode. Also verify 200% text, long labels, keyboard operation, reduced motion and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [button](../../../components/actions/button/Button%20-%20Component.md)
- [price](../../../components/commerce/price/Price%20-%20Component.md)
- [image](../../../components/content/image/Responsive%20Image%20-%20Component.md)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

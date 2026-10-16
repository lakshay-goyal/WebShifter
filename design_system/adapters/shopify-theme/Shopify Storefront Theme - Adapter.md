# Shopify storefront theme adapter

[Adapters](../Platform%20Adapters%20-%20Overview.md) · [Product purchase contract](../../patterns/commerce/purchase-panel/Product%20Purchase%20Panel%20-%20Pattern.md)

**Status:** illustrative snippets and guidance; no Shopify theme installation or live cart flow has been validated here. Consult the project’s Shopify vault for exact theme/API versions and current editor behavior.

Shopify themes have distinct assets, reusable snippets, sections, blocks and templates. Map small UI units to snippets and composed merchant-configurable units to sections/blocks within the actual theme architecture. [Official theme architecture](https://shopify.dev/docs/storefronts/themes/architecture)

## Implementation map

| Central source | Theme implementation |
| --- | --- |
| Tokens and selected CSS | Exported CSS asset; theme-level data attributes |
| Button | [shopify-button.liquid](reference/shopify-button.liquid) snippet |
| Product card | [shopify-product-card.liquid](reference/shopify-product-card.liquid) snippet using real product data |
| Hero or product grid | Section or theme block selected for the existing theme |
| Merchant identity controls | Limited editor settings mapped into semantic variables |
| Product/collection page | Theme template composing reusable sections |

Export a selected dependency closure with `tools/export.py`. Copy its flattened CSS into theme assets and include it once with the theme’s asset helpers. Copy/translate fragments into snippets; raw standalone HTML wrappers are preview scaffolding. Resolve placeholder imagery into actual platform media.

## Data and behavior

Use real product and variant records. Format money with platform filters rather than hardcoding currency strings. A purchase form must submit a valid sellable variant and quantity, reconcile platform cart responses and preserve error recovery. Use the project’s native product/cart implementation where it already meets the contract.

The sample product card deliberately navigates to the product page instead of guessing a variant for quick-add. Product URLs, image sources and text are escaped appropriately; platform-generated money markup is rendered through its formatter. Review currency presentation and accessibility in the actual store.

## Customization

Map approved theme settings into `--ss-color-action`, `--ss-color-on-action`, font and radius roles in a late-loaded root rule. Keep light/dark pairings explicit. Do not expose every CSS property as a merchant setting; provide a coherent set of supported choices. Section reloads can rerun initialization, so adapt scripts into idempotent theme modules with cleanup.

## Surface boundary

Checkout UI extensions use their own supported component APIs and extension constraints. Reuse semantic intent within those APIs; do not inject arbitrary theme CSS into their internals. Verify supported targets and capabilities for the selected API version. [Checkout UI extension documentation](https://shopify.dev/docs/api/checkout-ui-extensions/latest)

## Acceptance before shipping

Check the actual theme editor, section duplication/reload, unique IDs, locale/currency output, sold-out and unavailable variants, quantity constraints, real cart mutations, errors, focus and mobile layouts. Record the tested theme/version and deviations in the project manifest.

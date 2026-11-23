# Commerce journeys

[Guides](Agent%20Workflows%20-%20Overview.md) · [Page recipes](../templates/Page%20Recipes%20-%20Library.md) · [State matrix](../foundations/Interaction%20States%20-%20Foundation.md) · [Ecommerce UX rules](Ecommerce%20UX%20-%20Core%20Rules.md)

A page can look finished while the journey between pages is broken. This guide maps the default storefront journey to the contracts in this vault and to the branches a real application must handle. It describes reusable expectations; the platform adapter owns live data and the client project owns acceptance.

## Default journey

| Step | Shopper intent | Surfaces | Reusable contracts | Exit condition |
| --- | --- | --- | --- | --- |
| 1. Discover | Find a category or idea | Home, navigation, campaign page | `header`, `hero`, `feature-grid`, `product-grid`, `testimonial`, `site-footer` | A category, search or product is opened |
| 2. Narrow | Compare a manageable set | Collection, search results | `collection-filters`, `product-card`, `pagination`, `empty-state` | A product is opened |
| 3. Evaluate | Decide on a product and options | Product detail | `media-gallery`, `purchase-panel`, `variant-picker`, `price`, `rating`, `delivery-promise`, `accordion` | Options and quantity are valid |
| 4. Add | Put a fully specified item in the cart | Product detail, quick add | `button` busy/success, `quantity-selector`, cart feedback | Authoritative cart confirms the line |
| 5. Review | Check items, fees and totals | Cart page or drawer | `cart-summary`, `cart-item`, `alert`, `price` | Totals are authoritative and the shopper continues |
| 6. Pay | Complete address, delivery and payment | Platform checkout | Handoff contract; `checkout-handoff` recipe | Platform confirms payment |
| 7. Confirm | Know the order worked and what happens next | Confirmation, account, email | `order-confirmation-page`, `order-status`, `stepper` | Order identity and next step are clear |
| 8. Recover | Track, change or return | Account, order details, support | `order-status`, `empty-state`, `alert` | Request is resolved or handed to support |

Keep the task order stable across brands. Composition, imagery, copy and density can change; the required information and recovery path cannot.

## Branch matrix

| Branch | Where it appears | Required response | Contracts |
| --- | --- | --- | --- |
| Sold-out or unavailable variant | Product detail, quick add | Disable the combination, name the reason, keep other choices usable | `variant-picker`, `purchase-panel`, `alert` |
| Price or stock changed | Product detail, cart, checkout handoff | Recheck before payment, show the change, require acknowledgement | `alert`, `price`, `cart-summary` |
| Add-to-cart pending or failed | Product detail, quick add | Keep the selection, show busy, announce failure, allow retry | `button`, `toast`, `alert` |
| Empty cart | Cart | Explain, offer a route back to discovery, do not show checkout as ready | `empty-state`, `button` |
| Rejected coupon | Cart | Keep the entered code, explain rejection, keep totals correct | `form-validation`, `alert` |
| Search or filter with no matches | Search, collection | Keep the query, offer clear filters or a broader term | `empty-state`, `collection-filters` |
| Search request failed | Search | Distinguish failure from no results; offer retry | `alert`, `search-input` |
| Quantity cap or removed line | Cart | Explain the limit, preserve the rest of the cart | `cart-item`, `quantity-selector` |
| Checkout unavailable | Cart, checkout handoff | Explain the condition, keep the cart recoverable | `alert`, `checkout-handoff` |
| Payment rejected or expired | Platform checkout | Platform owns the message; preserve the order context on return | Platform contract |
| Abandoned cart | Cart, recovery message | Restore within the authorised account or tenant only | `cart-summary`, adapter |
| Login required | Account, saved items, restricted action | Explain the requirement and return to the same task after sign-in | `auth-form`, `alert` |
| Offline or timeout | Any request | Do not show success; retain input; reconcile after reconnect | `alert`, `toast` |
| Order delayed or partially shipped | Confirmation, order status | Show the last authoritative update and the next step | `order-status`, `stepper` |

## Journey acceptance

- Complete the journey with a keyboard and with a screen reader at 320px and 200% text.
- Test every branch that can occur in the selected platform and product type; do not ship a branch that only exists in the reference.
- Confirm that success is announced only after an authoritative response and that retry cannot duplicate a charge or a cart mutation.
- Preserve filter, scroll and focus context when returning from detail to results.
- Test with the real currency, locale, tax, shipping and inventory rules of the client.
- Record the platform surface and version. A Shopify checkout, a WooCommerce checkout and a headless React checkout do not share one editable surface.

## What is not universal

Checkout steps, payment methods, authentication, order-management screens and fulfilment messaging are platform or application responsibilities. Treat the recipes as information-order contracts, not as evidence that a platform accepts arbitrary markup. See [platform adapters](../adapters/Platform%20Adapters%20-%20Overview.md) and the [implementation inventory](../governance/Ecommerce%20Scope%20-%20Implementation%20Inventory.md).

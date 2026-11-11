# Reusable ecommerce coverage

Reviewed 2026-11-11 against the read-only sibling Shopify repository and the
installed WooCommerce 11.2.2 plugin. This is a feature/ownership audit of the
relevant plugin subsystems, templates and extension contracts, not a claim that
every line of WooCommerce or every third-party extension has been audited.

| Shopify surface or rule | WordPress/WooCommerce implementation | Client tuning |
| --- | --- | --- |
| Hydrogen storefront | Native block theme + `apps/wordpress` workspace | Theme tokens, Site Editor, selected modules |
| Embedded admin | Woo wp-admin products, customers, orders, coupons, settings | Native capabilities and client branding |
| Shared UI | 76 PHP/CSS/Gutenberg components, six layout primitives | Manifest props/slots/CSS variables |
| Store sections | 21 reference section counterparts plus native adapters | Section-specific inspector controls |
| Home | Hero → eight new arrivals → three categories | Three independent blocks; no agency portfolio default |
| Product | Gallery, native purchase form, details, real reviews, recommendations | Simple/variable/grouped/external forms owned by Woo |
| Collections/search | Category/tag/attribute/search templates, filters, sort, numbered pages | Slugs, facets, product IDs, columns, limits |
| Cart/drawer | Native Woo Mini-Cart and Cart Blocks | Native totals, coupon and shipping state |
| Checkout | Native Checkout Block and Store API | Native gateways, stock/address validation, terms |
| Customer accounts | Native My Account and endpoints | Orders, downloads, addresses, password recovery |
| Order status | Native order confirmation and authenticated account order details | Woo status/CRUD/HPOS; no fabricated delivery events |
| Catalogue rules | `ProductRepository`, `Collections`, `Filters`, `Pagination`, `Search` | Published visibility, sale/featured selection, bounded paging |
| Money | `Money` + Woo formatting/tax helpers | Store currency, precision and tax display |
| Variants/availability | `Variants` + native Woo variation forms/AJAX | Product attributes, stock/backorders; no Shopify variant IDs |
| Related/cross-sell | `Recommendations` | Woo related products, curated upsells/cross-sells; cart excludes existing items |
| Saved/history | `Wishlist`, `RecentlyViewed` | User/session storage and opt-out settings |
| Auth/permissions | `Auth`, `Permission`, `Orders`, `Rest` | Customer ownership, nonce checks and bounded auth routes |
| Checkout/form rules | `Checkout`, `Validation` | Guest/account/phone policy and optional consent field |
| Newsletter | Real form filter; native optional order consent | Supply the provider/form, purpose and list |
| Trust/FAQ/testimonials/plans | Reusable components and live section controls | Supply actual policies/proof; pricing cards are presentation |
| SEO/analytics/consent | Selected service modules + native Woo product structured data | Client metadata, provider IDs and consent configuration |
| CRM/email/jobs/media | Existing selectable modules + native Woo emails/Action Scheduler | Real endpoints, SMTP and client-specific jobs |
| AI/mobile/agents | Optional headless, AI abilities and MCP modules | Separate clients/providers are not provisioned by the template |
| One-command local runtime | `bun run dev` → Compose + safe setup/seed + source watch | WordPress, MariaDB, Mailpit; no credentials copied from Shopify |

The machine-readable equivalent map in `config/storefront-parity.json` covers
all 68 Shopify component source files. Equivalent names follow the native
library: `purchase-panel` → `product-detail`, `cart-summary` → `order-summary`,
`collection-filters` → `product-filters`, `dashboard-toolbar` → `shop-toolbar`,
`order-status` → `order-list` plus native Woo order details, and `consent-banner`
→ the consent module. Pricing comparison and form validation have dedicated
native components. Coverage does not mean identical props between PHP and React.

## WooCommerce ownership and extension points

The installed plugin was inspected at `includes/` (products, variations,
shipping, tax, gateways, coupons, cart, customer and structured data),
`src/StoreApi/`, `src/Blocks/`, `src/Internal/` (including order storage), and
`templates/` for the contracts used here. Keep its business engines intact:

- Products include simple, variable, grouped, external, virtual and downloadable
  configuration. Native add-to-cart handlers and downloads enforce their rules.
- WC cart/session, coupons, shipping zones/methods, tax settings and payment
  gateways compute checkout state. The Store API carries shopper nonces/tokens.
- WC order/customer CRUD and HPOS own orders, statuses, refunds and account data.
  Administrative refunds use native Woo tools and the chosen gateway.
- Native Checkout Fields APIs store and validate client fields. Company/phone
  policies reach both classic and Block Checkout; optional marketing consent
  records a choice without claiming to subscribe a customer.
- Native reviews preserve verified-purchase checks, rating rules and moderation.
  Product structured data is generated by Woo, not invented by a component.
- Woo order-confirmation blocks enforce order-key/customer access. Theme
  templates retain those blocks and gateway/additional-information hooks.

Bookings, subscriptions, memberships, marketplaces, bundles, multi-currency,
carrier labels and provider-specific payment integrations need the corresponding
client-selected extensions/accounts/licenses. They are not included merely by
installing WooCommerce. Digital product controls are native; a mobile app or
Shopify POS equivalent needs its own application/integration.

## Build a client without forking the feature code

1. Copy `config/clients/example-store.json` to the client's composition. Select
   services, brand values and real provider configuration. Scaffold a separate
   client repo/database with the existing CLI.
2. Generate/apply client tokens using `packages/design-tokens`' documented
   commands. Keep PHP logic in modules and presentation in the theme.
3. Insert **Store home**, **Store campaign** or **Store support** from Patterns.
   Select a section to choose categories/tags, sale/featured flags, ordered IDs,
   card columns, hero image/actions or FAQ/quote/plan/link content. List controls
   accept JSON and retain the last valid value if editing is invalid.
4. Configure native Woo product types, currency/tax, shipping zones and real
   payment gateways for that client. Use recommendations configured on products.
5. Run `bun run check`, `bun run test:storefront` and `bun run test:commerce`.
   The last two are development-only fixture workflows. Perform actual provider
   acceptance tests against the client's gateways and credentials before launch.

```php
echo agency_storefront_render('product-grid', [
    'title' => 'Selected products', 'category' => 'essentials',
    'columns' => 3, 'limit' => 6, 'showWishlist' => true,
]);
echo agency_storefront_render('recommendations', ['strategy' => 'cart', 'limit' => 4]);
$selection = agency_commerce_variant($productId, ['Size' => 'Small']);
```

Cart/Checkout templates continue rendering their assigned page content, so
merchant block configuration and native extension behavior are retained. Seed
migration 2 updates only empty/previously seeded/known legacy pages; merchant
edits are preserved. Existing products, orders and catalogues are never replaced
by the demo seed.

Contracts consulted: [Store API](https://developer.woocommerce.com/docs/apis/store-api/),
[template hierarchy](https://developer.woocommerce.com/docs/theming/block-theme-development/template-hierarchy/),
and [additional checkout fields](https://developer.woocommerce.com/docs/block-development/extensible-blocks/cart-and-checkout-blocks/additional-checkout-fields/).

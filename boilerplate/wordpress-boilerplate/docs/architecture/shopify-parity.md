# Shopify / WordPress parity

Reviewed against the sibling Shopify source on 2026-11-11. Shopify was read only.
`config/storefront-parity.json` preserves the reviewed source hashes and the
21 section types. Refresh the snapshot deliberately when the reference changes.
Since 2026-12-05 it also lists `sourceCoverage` (the WordPress files that port
each hashed Shopify file) and `pageModules` (product, collection and home layout
modules mapped to blocks or patterns); see `expressive-commerce.md`.

| Shopify ownership | WordPress counterpart |
|---|---|
| Hydrogen storefront app | `apps/wordpress` workspace + native block theme |
| Embedded Shopify admin | Native wp-admin + WooCommerce product/order administration |
| Shared React components | `@agency/components` in `modules/components`: PHP, CSS, Gutenberg |
| Commerce core and Storefront adapters | `@agency/commerce-core` in `modules/commerce`: Woo CRUD + REST |
| Shared design tokens | `packages/design-tokens` -> theme.json + semantic CSS |
| Root Bun/Turbo dev | Root Bun watcher + Docker Compose (WP, MariaDB, Mailpit) |
| Checkout redirect to Shopify | WooCommerce Checkout Block + configured native gateways |
| Customer Account API | WooCommerce My Account, WordPress users and authenticated order endpoints |
| Storefront collection | Public WooCommerce product category with real media and counts |
| Mobile / agent service | Optional headless and AI/MCP service modules; separate apps/providers are not implemented |
| Shopify Functions/extensions | Native Woo hooks, service modules and WordPress plugins, with provider-specific activation |

Presentation follows the reviewed Shopify source: Inter/system fonts, evergreen
`#126747`, warm `#f8f7f3` canvas, white surfaces, 1216px header/20px header gutters, 1280px section containers/16px section gutters,
64px header, 44px controls, 8px controls/12px media, 4:5 product cards. Home has
hero -> new arrivals -> category grid. Search/account/cart share that chrome.
Catalogue content and product photography come from the selected Woo store.

The native component library has 76 components; six layouts and nine content
patterns were added to the prior 59-component library. The existing commerce
sections and all service modules remain independently reusable. Shopify's
section catalogue maps directly to `agency-storefront/<type>` for:

`hero`, `product-grid`, `collection-grid`, `product-details`, `product-gallery`,
`product-accordion`, `filters`, `breadcrumbs`, `faq`, `newsletter`, `footer`,
`promo-banner`, `recently-viewed`, `wishlist`, `free-shipping`, `cart-summary`,
`value-props`, `testimonials`, `rich-text`, `product-reviews`, `trust-badges`.

Live adapters use the commerce domain classes. `agency-ui/*` components offer
richer appearance/content configuration; core Gutenberg blocks compose arbitrary
editorial content. `/sections/` uses actual catalogue data; `/design-system/`
uses clearly identified component examples. Both are noindex.

The default theme uses Woo's official Mini-Cart, Cart and Checkout Blocks and
native product variation forms. This preserves gateway scripts, Store API
nonces, cart sessions, stock validation, address fields and order storage. The
legacy custom commerce renderers remain available, but are not substituted for
the native checkout. Company/phone policy now uses native Woo option filters for both checkout surfaces. Optional order consent uses Woo's supported additional-field API.

A newsletter form requires the `agency_storefront_newsletter_form` filter;
without one the live section is omitted. Customer testimonials and commercial
policies must be supplied per client. The demo gateway is offline/local only.
AI/MCP, headless receivers/mobile apps, external CRM/CDN, real payments,
production shipping/tax, email providers and deployment require their own
configuration and acceptance. No inactive service is presented as running.

Official references reviewed:

- [Woo block theme development](https://developer.woocommerce.com/docs/theming/block-theme-development/theming-woo-blocks)
- [Woo template hierarchy](https://developer.woocommerce.com/docs/theming/block-theme-development/template-hierarchy/)
- [Woo product page theming](https://developer.woocommerce.com/docs/theming/block-theme-development/product-page-theming/)
- [Dynamic WordPress blocks](https://developer.wordpress.org/block-editor/getting-started/fundamentals/static-dynamic-rendering/)


The current section contract is `inc/section-contracts.php`, shared by PHP and
Gutenberg. The home seed is three independently editable blocks (migration 2).
All 68 reference component files have native counterparts in the parity map;
see [full ecommerce coverage and client recipes](ecommerce-features.md). The
library now includes pricing comparison and accessible form validation, and
20 commerce service classes. Additional native templates cover category, tag,
attribute, product search, account and gated order confirmation. The hero and
section spacing follow the currently used `HeroSection`/shared patterns; the
older unused Shopify `HomeHero` file is not the typography reference.

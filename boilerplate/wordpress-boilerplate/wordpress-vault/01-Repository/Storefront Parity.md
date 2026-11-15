---
title: "Storefront parity"
type: "repository"
updated: "2026-11-15"
status: "repository-observation"
summary: "Commerce-first native WordPress workspace, 84 components, 39 live adapters and shared expressive composition contracts."
sources: []
repo_paths: ["apps/wordpress", "bin/dev.mjs", "bin/storefront-parity.mjs", "config/storefront-parity.json", "modules/commerce", "modules/components", "wordpress/themes/agency-block-theme", "docs/architecture/shopify-parity.md", "docs/verification/storefront-parity.md"]
tags: ["wordpress", "01-repository", "commerce", "design-system"]
api_versions: []
---

# Storefront parity

The 2026-11-11 baseline replaces the agency portfolio homepage with a native
WooCommerce store. The sibling Shopify source was read only. The root is a Bun
workspace monorepo with `apps/wordpress`, `@agency/components` and
`@agency/commerce-core` under `modules`, and `packages/design-tokens`. Docker
Compose starts WordPress, MariaDB and Mailpit; storefront/admin/REST/checkout
are native surfaces of one application. `bun run dev` bootstraps as needed,
starts the stack and watches module/config changes.

The baseline selects **19 of 28** service modules, adding commerce, WooCommerce
and search to the previous marketing baseline. The marketing example explicitly
excludes commerce/Woo. The component library has **76** manifests: the previous
59 plus six layouts and nine storefront patterns. The theme registers 32 live
section/page adapters, including all **21** types in Shopify's section catalogue.
Use `/design-system/` for component examples and `/sections/` for live data;
both pages are noindex. The read-only reference hashes and token contract are
in `config/storefront-parity.json`.

Home uses a collection-led hero, eight new arrivals, three categories and shared
search/account/cart chrome. Native Woo Mini-Cart, Cart/Checkout Blocks and
variation forms retain framework session, gateway, stock and validation logic.
Cart/Checkout templates render assigned page content. Business logic remains in
20 commerce classes, including Pagination, Search, Recommendations, Variants and Validation. The latter
reads/writes up to 15 product IDs in a session-only first-party cookie and can
be disabled with `commerce.recently_viewed_enabled`.

The safe seed preserves edited pages and existing catalogues. Only an empty
development catalogue receives official Woo demo images/products, a $5 shipping
rate and an offline local test gateway. Seed hashes allow upgrades of untouched
starter pages. Client scaffolding now includes Compose, app workspaces and the
parity snapshot; no vault export was added.

## Verification and limits

See `docs/verification/storefront-parity.md` for current evidence. Structural and
PHP checks, 11 CLI tests, 76 individual/combined block renders, HTTP routes,
root dev startup/watcher and native Store API checkout passed. The purchase
check verifies stock rejection, variation, quantity/removal, coupon, shipping,
$41 persisted order and emptied cart; it cancels/trashes the local test order.
Desktop and 390px mobile homepage layouts were reviewed in Brave; keyboard mobile navigation and native Mini-Cart opening passed. Gutenberg Home shows three independent section blocks and its product-grid inspector exposes the new controls. Full accessibility, tablet interaction, real gateways/refunds, external providers and production shipping/tax still require client acceptance. Contract
parity does not claim pixel equality between different live catalogues.

Newsletter is omitted until a real form is provided through
`agency_storefront_newsletter_form`. Optional AI/MCP/headless modules do not
create or activate mobile/agent apps. Earlier verification entries remain dated
historical evidence, not descriptions of the current composition.

## Repository evidence

- [Architecture mapping](../../docs/architecture/shopify-parity.md)
- [Verification record](../../docs/verification/storefront-parity.md)
- [Commerce contracts](../../modules/commerce/README.md)


## Reusable section and native policy follow-up

The theme now shares per-section attribute contracts between PHP and Gutenberg,
including complex content lists and real catalogue selection. The parity map
records all 68 Shopify component source equivalents. Pricing comparison and
form-validation components bring the library to 76; three commerce patterns
support store home, campaigns and support pages. Recommendations include native
curated upsells/cross-sells. Native reviews and product JSON-LD are present.

WooCommerce 11.2.2 is Composer-locked and active. Company/phone option filters
apply to native Checkout Blocks and Store API schemas. Guest/registration
restrictions and optional order consent also use native Woo configuration/API.
Public catalogue queries exclude drafts, hidden listing entries and protected
products; product-by-ID routes reject draft/protected content. Security preserves
theme/plugin asset versions while suppressing core version disclosure.

Local first wp-admin initialization exposed pending order synchronization before
Woo's automatic HPOS enablement. Native `wp wc hpos sync` resolved it; the local
store now reports HPOS enabled. No raw order-table writes were used. Development
seeding disables Woo coming-soon mode so the preview remains browsable after
first admin initialization. Production visibility is unchanged.

See [feature ownership and client recipes](../../docs/architecture/ecommerce-features.md).

## Product-page presentation follow-up

The native product page now uses `sections/product-details.php`,
`sections/product-gallery.php` and scoped `assets/product.css`/`product.js`.
Gallery media uses native Woo responsive image sizes instead of catalogue
thumbnail DTOs, with gallery theme supports and explicitly enqueued scripts for
the block theme. Size buttons and quantity controls progressively enhance native
form values; Woo remains authoritative. Off-product/editor previews use static
full-size component media, so gallery JS is not required in the editor.
Recommendations are an independent block in the single-product template.

Browser checks covered real variation/quantity submission and Mini-Cart state,
cleanup of the test cart, image lightbox and 390px responsive presentation. See
[verification](../../docs/verification/storefront-parity.md) for evidence/scope.

## Expressive component/adapter follow-up (2026-11-15)

The registry is now 84 components and the live registry 39 section/page adapters,
including all 21 original reference types plus editorial-story, logo-cloud,
marquee, product-spotlight, product-comparison, reviews-section and
purchase-options. Live Hero and product grids consume shared renderers; collection
variants and Woo spotlight mapping are also forwarded. Version-2 family and four
recipe contracts are synchronized with Shopify rather than asserting identical
interaction behavior. Strict parity/contract checks pass. This follow-up ran no
new browser or commerce acceptance flow, so the evidence above stays historical.

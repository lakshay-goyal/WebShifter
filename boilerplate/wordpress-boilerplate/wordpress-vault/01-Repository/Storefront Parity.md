---
title: "Storefront parity"
type: "repository"
updated: "2026-11-11"
status: "repository-observation"
summary: "Commerce-first native WordPress workspace, 74 components, 20 Shopify section counterparts and scoped purchase-path evidence."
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
excludes commerce/Woo. The component library has **74** manifests: the previous
59 plus six layouts and nine storefront patterns. The theme registers 29 live
section/page adapters, including all **20** types in Shopify's section catalogue.
Use `/design-system/` for component examples and `/sections/` for live data;
both pages are noindex. The read-only reference hashes and token contract are
in `config/storefront-parity.json`.

Home uses a collection-led hero, eight new arrivals, three categories and shared
search/account/cart chrome. Native Woo Mini-Cart, Cart/Checkout Blocks and
variation forms retain framework session, gateway, stock and validation logic.
Cart/Checkout templates render assigned page content. Business logic remains in
15 commerce classes; Collections and RecentlyViewed were added. The latter
reads/writes up to 15 product IDs in a session-only first-party cookie and can
be disabled with `commerce.recently_viewed_enabled`.

The safe seed preserves edited pages and existing catalogues. Only an empty
development catalogue receives official Woo demo images/products, a $5 shipping
rate and an offline local test gateway. Seed hashes allow upgrades of untouched
starter pages. Client scaffolding now includes Compose, app workspaces and the
parity snapshot; no vault export was added.

## Verification and limits

See `docs/verification/storefront-parity.md` for current evidence. Structural and
PHP checks, 11 CLI tests, 74 individual/combined block renders, HTTP routes,
root dev startup/watcher and native Store API checkout passed. The purchase
check verifies stock rejection, variation, quantity/removal, coupon, shipping,
$41 persisted order and emptied cart; it cancels/trashes the local test order.
The live desktop homepage was reviewed in Brave. Mobile automation failed;
mobile/tablet interaction, accessibility, real gateways/refunds, external
providers and production shipping/tax still require client acceptance. Contract
parity does not claim pixel equality between different live catalogues.

Newsletter is omitted until a real form is provided through
`agency_storefront_newsletter_form`. Optional AI/MCP/headless modules do not
create or activate mobile/agent apps. Earlier verification entries remain dated
historical evidence, not descriptions of the current composition.

## Repository evidence

- [Architecture mapping](../../docs/architecture/shopify-parity.md)
- [Verification record](../../docs/verification/storefront-parity.md)
- [Commerce contracts](../../modules/commerce/README.md)

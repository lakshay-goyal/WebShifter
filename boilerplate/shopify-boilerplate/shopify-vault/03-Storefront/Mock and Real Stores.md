---
title: "Mock and real store modes"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Understand automatic mock fallback, production environment checks, and what mock checkout cannot prove."
sources: ["mock-shop", "hydrogen-data", "hydrogen-oxygen"]
repo_paths: ["apps/storefront/AGENTS.md", "apps/storefront/app/lib/shop.ts", "apps/storefront/app/lib/storefront.ts", "apps/storefront/.env.example", "packages/commerce/src/index.ts"]
tags: ["shopify", "storefront"]
api_versions: []
---

# Mock and real store modes

`shouldUseMockShop` selects mock mode if `MOCK_SHOP=1`, the private Storefront token is missing, or the configured store domain is `mock.shop` or a subdomain. Otherwise the private SSR client uses the configured real store. The default real-domain constant is an example, not a client installation.

## Mock mode

The storefront creates a **public, tokenless** client. A `*.mock.shop` domain selects that sample store; otherwise it uses `mock.shop`. Mock supports fictional catalog/cart development. It does not demonstrate real payment, real order creation, Customer Account OAuth, merchant settings, plan eligibility, production analytics, or extension activation. It rejects private tokens.

Choose an appropriate sample catalog for UI work and keep product data server-derived. Avoid baking mock handles, currency, image ratios, option names, brand names, or payment badges into reusable components. Account UI must tolerate unavailable accounts rather than manufacturing signed-in state.

## Real mode

Link the Hydrogen storefront and pull its environment. Required real SSR values include the store domain and private Storefront token; a storefront ID enables Shopify analytics identity. Customer accounts also need the shop ID, public Customer Account client ID, a session secret, HTTPS, and registered callbacks. Read `.env.example` names, not production secret values.

Public mobile configuration is separate. `packages/commerce` restricts endpoints to a `myshopify.com` hostname and requires a public token; it is not the mock client used by Hydrogen. Do not loosen that validation merely to reuse mock behavior across apps without an explicit design.

## Release checks

Because missing private credentials silently enable mock mode in the current implementation, a deploy that renders successfully may still show sample products. Confirm the queried real domain, mode, published catalog, shop identity, market, checkout domain, and customer account availability in a deployment checklist. Do not print the token to prove it is configured.

Test real product → variant → cart → hosted checkout and verify the authoritative order in the appropriate test environment. A mocked checkout URL, local cart test, or browser screen that looks complete is not proof of paid commerce.

## Related notes

[[03-Storefront/Analytics and Consent]] · [[08-Operations/Environments and Deployment]] · [[09-Playbooks/Launch a Client Store]]

## Official sources

- [mock-shop](https://shopify.dev/docs/storefronts/headless/mock-shop) · [[90-Sources/mock-shop]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-oxygen](https://shopify.dev/docs/storefronts/hydrogen/deploy/oxygen) · [[90-Sources/hydrogen-oxygen]]

## Repository evidence

- [apps/storefront/AGENTS.md](../../apps/storefront/AGENTS.md)
- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [apps/storefront/app/lib/storefront.ts](../../apps/storefront/app/lib/storefront.ts)
- [apps/storefront/.env.example](../../apps/storefront/.env.example)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)

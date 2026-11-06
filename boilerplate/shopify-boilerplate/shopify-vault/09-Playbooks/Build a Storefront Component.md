---
title: "Playbook — build a storefront component"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "A repeatable component workflow that preserves design, data, state, accessibility, and commerce correctness."
sources: ["hydrogen-products", "hydrogen-cart", "hydrogen-collections", "hydrogen-types", "hydrogen-production"]
repo_paths: ["apps/storefront/AGENTS.md", "apps/storefront/app/components", "apps/storefront/app/tokens.css", "apps/storefront/package.json"]
tags: ["shopify", "playbooks"]
api_versions: []
---

# Playbook — build a storefront component

## Read

Root and storefront `AGENTS.md` → [[01-Repository/Version Matrix]] → [[03-Storefront/UI and Design Consistency]] → the product/cart/search/account note matching the feature. Inspect the nearest existing component, its fragment/loader/provider, and actual semantic classes before inventing abstractions.

## Implement

1. State the user task and affected route/component. Identify loading, empty, disabled, unavailable, pending, error, and confirmed-success states.
2. Reuse the existing loader data and normalized shop identity. If new data is required, modify the owning typed GraphQL fragment/query after reading the exact official schema.
3. Use the selected variant/current cart result. Preserve URL state, progressive forms, cart/product providers, handler endpoints, and returned mutation errors.
4. Reuse semantic tokens, typography, layout, dialog helpers, and reduced-motion behavior. Avoid hardcoded client identity, price strings, inventory, or duplicated palettes.
5. Keep server-only data and credentials out of props/loader serialization. Keep customer/account/cart state private and per request.
6. Optimize images and dependencies according to measured needs; do not add a library for an interaction the template already supports.

## Verify

Run storefront typecheck and production build. Review at narrow and wide widths with real long titles, absent images, sold-out and invalid variants, multiple currencies, and slow/error responses. Test keyboard/focus, back/forward/reload, reduced motion, and form behavior before JavaScript where supported.

For commerce-affecting changes, test actual add/update/remove/checkout and confirm returned identity/totals; a screenshot is insufficient. If accounts/market/analytics are touched, test the complete corresponding flow. Record manual evidence separately from local checks.

## Persist knowledge

Update the owning wiki note, capability/consistency register, any data contract, and append [[log]] when behavior or a decision changed. Keep examples generic in the boilerplate; client-specific brand/content belongs in the client repo. Use [[templates/Feature Brief]] for nontrivial work.

## Related notes

[[03-Storefront/Accessibility]] · [[03-Storefront/Media and Performance]] · [[08-Operations/Verification Matrix]]

## Official sources

- [hydrogen-products](https://shopify.dev/docs/storefronts/hydrogen/products) · [[90-Sources/hydrogen-products]]
- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]
- [hydrogen-collections](https://shopify.dev/docs/storefronts/hydrogen/collections-search) · [[90-Sources/hydrogen-collections]]
- [hydrogen-types](https://shopify.dev/docs/storefronts/hydrogen/data-fetching/typed-queries) · [[90-Sources/hydrogen-types]]
- [hydrogen-production](https://shopify.dev/docs/storefronts/hydrogen/production-checklist) · [[90-Sources/hydrogen-production]]

## Repository evidence

- [apps/storefront/AGENTS.md](../../apps/storefront/AGENTS.md)
- [apps/storefront/app/components](../../apps/storefront/app/components)
- [apps/storefront/app/tokens.css](../../apps/storefront/app/tokens.css)
- [apps/storefront/package.json](../../apps/storefront/package.json)

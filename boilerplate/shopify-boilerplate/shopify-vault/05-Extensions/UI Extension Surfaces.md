---
title: "Admin, checkout, account, and POS UI extensions"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use each target’s supported UI, APIs, capabilities, authentication, and activation path."
sources: ["admin-extensions", "checkout-extensions", "checkout-capabilities", "account-extensions", "pos-extensions", "extension-performance"]
repo_paths: ["apps/admin/extensions/merchant-tools", "apps/admin/extensions/checkout-tools", "apps/admin/extensions/account-tools", "apps/admin/extensions/pos-tools"]
tags: ["shopify", "extensions"]
api_versions: ["2026-07", "2026-10"]
---

# Admin, checkout, account, and POS UI extensions

## Surface contracts

| Surface | Local example | What to verify |
|---|---|---|
| Admin | Product-details action | Selected-resource context; target-specific components; backend permissions |
| Checkout | Purchase checkout block | Plan/editor placement; reactive buyer/cost state; allowed changes/capabilities |
| Customer accounts | Order-status block | Customer/order authorization; supported target data and editor placement |
| POS | Product-details action and block | Device version, product/cart APIs, locations/staff permissions and connectivity |

Each extension runs in Shopify's environment. Use the provided `shopify` APIs/signals and versioned web components/Preact patterns matching its scaffold. Do not assume access to arbitrary host DOM/CSS, normal React browser hooks, or the same target APIs across all surfaces. The storefront's Tailwind design system is not imported into Shopify checkout.

## Capabilities and backend calls

The checkout/account TOML currently enables `api_access` and comments out network access. Enabling external fetch or blocking behavior requires the target's documented capability/permission flow; do not silently assume it. Declare needed metafields in TOML as required for the chosen version.

When calling an app backend, use the supported extension authentication flow and verify the token server-side for shop/audience/expiry and authorized action. Direct API access is a managed capability in supported surfaces; it never means shipping raw Admin tokens. Keep protected customer data within approved purposes and access.

## Behavior and performance

Subscribe to supported state and handle null/missing context, delayed data, errors, and permission/eligibility changes. Avoid repeated mutations or loops from reactive renders. Checkout applies rate/performance constraints; an extension must not make checkout depend on slow external services. Respect target bundle limits and trim dependencies.

Place explanatory UI where it helps the buyer/merchant act. Actual discount/shipping/payment enforcement belongs in the supported backend/Function contract, not a hidden client-only condition.

## Activation and QA

Confirm Admin placement on a real product, checkout/account editor placement on an eligible store, and POS placement on a real test device. Test unsupported/no-context states, missing scopes, denied network calls, long content, localization, keyboard/touch behavior, and actual mutations. A generated sample message proves only rendering.

## Related notes

[[05-Extensions/Extension Lifecycle]] · [[02-Architecture/Identity and Trust Boundaries]] · [[08-Operations/Performance Plan]]

## Official sources

- [admin-extensions](https://shopify.dev/docs/api/admin-extensions/2026-07) · [[90-Sources/admin-extensions]]
- [checkout-extensions](https://shopify.dev/docs/api/checkout-ui-extensions/2026-10) · [[90-Sources/checkout-extensions]]
- [checkout-capabilities](https://shopify.dev/docs/api/checkout-ui-extensions/2026-10/configuration) · [[90-Sources/checkout-capabilities]]
- [account-extensions](https://shopify.dev/docs/api/customer-account-ui-extensions/2026-10) · [[90-Sources/account-extensions]]
- [pos-extensions](https://shopify.dev/docs/api/pos-ui-extensions/2026-10) · [[90-Sources/pos-extensions]]
- [extension-performance](https://shopify.dev/docs/apps/build/app-extensions/optimize-bundle-size) · [[90-Sources/extension-performance]]

## Repository evidence

- [apps/admin/extensions/merchant-tools](../../apps/admin/extensions/merchant-tools)
- [apps/admin/extensions/checkout-tools](../../apps/admin/extensions/checkout-tools)
- [apps/admin/extensions/account-tools](../../apps/admin/extensions/account-tools)
- [apps/admin/extensions/pos-tools](../../apps/admin/extensions/pos-tools)

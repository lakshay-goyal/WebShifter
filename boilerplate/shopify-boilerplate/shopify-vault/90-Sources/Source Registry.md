---
title: "Official source registry"
type: "hub"
updated: "2026-11-06"
status: "guidance"
summary: "Catalog of captured official documentation, review scope, exact versions, redirects, and immutable local snapshots."
sources: []
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Official source registry

The source catalog is curated in `source-catalog.json`; retrieval and review metadata lives in `raw/source-manifest.json`. The archive contains official Markdown, preserved byte-for-byte with SHA-256 hashes. Prior failed fetch attempts remain in the manifest as history; the current successful snapshot is linked below.

**Review depth is explicit:** section-reviewed means relevant portions were inspected; outline-reviewed means navigation/relevance triage. Neither label claims field-by-field analysis of large API references. Capturing a new source alone does not update this registry or synthesize topic notes—follow [[00-Start/Maintenance]].

| Source | Declared API | Review | Snapshot |
|---|---|---|---|
| [[90-Sources/docs-home|docs-home]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/docs-home-040833375125.md) |
| [[90-Sources/apps-overview|apps-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/apps-overview-60e92a206d76.md) |
| [[90-Sources/storefronts-overview|storefronts-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/storefronts-overview-e63fe5ae62d9.md) |
| [[90-Sources/agents-overview|agents-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/agents-overview-8e3caf248727.md) |
| [[90-Sources/api-overview|api-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/api-overview-1184174cdc7c.md) |
| [[90-Sources/versioning|versioning]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/versioning-c02c3156f46b.md) |
| [[90-Sources/limits|limits]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/limits-3e62fc6bb408.md) |
| [[90-Sources/auth-overview|auth-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/auth-overview-1f7a2b6bf12b.md) |
| [[90-Sources/scopes|scopes]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/scopes-07f0fdb877e9.md) |
| [[90-Sources/pagination|pagination]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/pagination-558a6a3f679e.md) |
| [[90-Sources/search-syntax|search-syntax]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/search-syntax-420e0839e529.md) |
| [[90-Sources/gids|gids]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/gids-543de9494bc0.md) |
| [[90-Sources/response-codes|response-codes]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/response-codes-efc7fac68397.md) |
| [[90-Sources/idempotency|idempotency]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/idempotency-ab3fd92496a5.md) |
| [[90-Sources/admin-api|admin-api]] | 2026-10 | section-reviewed | [local](../raw/shopify/2026-11-06/admin-api-cca75e775d45.md) |
| [[90-Sources/storefront-api|storefront-api]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-api-a284298a09f9.md) |
| [[90-Sources/customer-api|customer-api]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/customer-api-c2a48de52083.md) |
| [[90-Sources/hydrogen-overview|hydrogen-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-overview-b5a67ec2912b.md) |
| [[90-Sources/hydrogen-data|hydrogen-data]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-data-7d9c29a9c5dc.md) |
| [[90-Sources/hydrogen-handlers|hydrogen-handlers]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-handlers-f8f15717de59.md) |
| [[90-Sources/hydrogen-products|hydrogen-products]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-products-65525a45aeec.md) |
| [[90-Sources/hydrogen-collections|hydrogen-collections]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-collections-010f277fc1ee.md) |
| [[90-Sources/hydrogen-cart|hydrogen-cart]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-cart-9088af09c484.md) |
| [[90-Sources/hydrogen-drawer|hydrogen-drawer]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-drawer-ceac2fc15fd6.md) |
| [[90-Sources/hydrogen-account|hydrogen-account]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-account-a210fe9e74b2.md) |
| [[90-Sources/hydrogen-markets|hydrogen-markets]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-markets-ff9655c7cb97.md) |
| [[90-Sources/hydrogen-analytics|hydrogen-analytics]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-analytics-186764c9b52d.md) |
| [[90-Sources/hydrogen-shoppay|hydrogen-shoppay]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-shoppay-486ae48d5bf5.md) |
| [[90-Sources/hydrogen-deploy|hydrogen-deploy]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-deploy-9bfaad67934f.md) |
| [[90-Sources/hydrogen-migrate|hydrogen-migrate]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-migrate-3e72c018643d.md) |
| [[90-Sources/hydrogen-api|hydrogen-api]] | 2026-10 | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-api-34e5a539daf1.md) |
| [[90-Sources/headless-overview|headless-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/headless-overview-05dcaa221506.md) |
| [[90-Sources/mock-shop|mock-shop]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/mock-shop-8c59bab4cab9.md) |
| [[90-Sources/oxygen|oxygen]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/oxygen-fd7b397a0e7c.md) |
| [[90-Sources/storefront-auth|storefront-auth]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-auth-a284298a09f9.md) |
| [[90-Sources/storefront-cart-create|storefront-cart-create]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-cart-create-f567e204e200.md) |
| [[90-Sources/storefront-cart-lines|storefront-cart-lines]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-cart-lines-6367ded1ff6a.md) |
| [[90-Sources/storefront-buyer|storefront-buyer]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-buyer-65bfb2a9d50e.md) |
| [[90-Sources/storefront-product|storefront-product]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-product-5fa180d9730d.md) |
| [[90-Sources/storefront-variant|storefront-variant]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-variant-3657bfccdbb6.md) |
| [[90-Sources/storefront-image|storefront-image]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-image-8009a3dfcca8.md) |
| [[90-Sources/storefront-menu|storefront-menu]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-menu-91eb754464db.md) |
| [[90-Sources/storefront-pages|storefront-pages]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-pages-aa93655bff20.md) |
| [[90-Sources/storefront-search|storefront-search]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-search-b4c3fe4222dc.md) |
| [[90-Sources/storefront-predictive|storefront-predictive]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-predictive-e2ec3463defe.md) |
| [[90-Sources/storefront-localization|storefront-localization]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-localization-82c54f782925.md) |
| [[90-Sources/storefront-events|storefront-events]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/storefront-events-e3751485a483.md) |
| [[90-Sources/web-components|web-components]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/web-components-dab17841da8d.md) |
| [[90-Sources/customer-privacy|customer-privacy]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/customer-privacy-317614627670.md) |
| [[90-Sources/customer-headless|customer-headless]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/customer-headless-5bddbad82451.md) |
| [[90-Sources/mobile-overview|mobile-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/mobile-overview-3af9dcaaba0c.md) |
| [[90-Sources/checkout-kit|checkout-kit]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-e2b97ce063bc.md) |
| [[90-Sources/checkout-kit-lifecycle|checkout-kit-lifecycle]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-lifecycle-1c29ce4d7846.md) |
| [[90-Sources/checkout-kit-auth|checkout-kit-auth]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-auth-ce5709566cab.md) |
| [[90-Sources/checkout-kit-preload|checkout-kit-preload]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-preload-005b9c4c20c3.md) |
| [[90-Sources/checkout-kit-payments|checkout-kit-payments]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-payments-0b4229d39f23.md) |
| [[90-Sources/app-router|app-router]] | v4 | section-reviewed | [local](../raw/shopify/2026-11-06/app-router-3783127a1bee.md) |
| [[90-Sources/app-auth|app-auth]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-auth-2cf5e5dfdc6f.md) |
| [[90-Sources/session-tokens|session-tokens]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/session-tokens-5b0eb30e51a1.md) |
| [[90-Sources/access-tokens|access-tokens]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/access-tokens-a22c6f37c136.md) |
| [[90-Sources/app-config|app-config]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-config-094eb9e5ac9d.md) |
| [[90-Sources/app-deploy|app-deploy]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-deploy-132cd8eb087c.md) |
| [[90-Sources/app-distribution|app-distribution]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-distribution-b47b7af0fe17.md) |
| [[90-Sources/app-home|app-home]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-home-b16dd78b6a75.md) |
| [[90-Sources/polaris|polaris]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/polaris-005fdc07d29c.md) |
| [[90-Sources/app-bridge|app-bridge]] | v2.0 | outline-reviewed | [local](../raw/shopify/2026-11-06/app-bridge-d0cd675c0a0b.md) |
| [[90-Sources/app-security|app-security]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-security-ea997204c552.md) |
| [[90-Sources/app-performance|app-performance]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-performance-9020cec687bc.md) |
| [[90-Sources/app-privacy|app-privacy]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/app-privacy-a6d381dd6482.md) |
| [[90-Sources/protected-data|protected-data]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/protected-data-a3b2a6744747.md) |
| [[90-Sources/app-billing|app-billing]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-billing-6129cee0b884.md) |
| [[90-Sources/app-review|app-review]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/app-review-bbc930f581f2.md) |
| [[90-Sources/webhooks|webhooks]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/webhooks-787e1c048b2c.md) |
| [[90-Sources/webhooks-https|webhooks-https]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/webhooks-https-129fcbc49c12.md) |
| [[90-Sources/webhooks-best-practices|webhooks-best-practices]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/webhooks-best-practices-787e1c048b2c.md) |
| [[90-Sources/events|events]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/events-820fafec5bfa.md) |
| [[90-Sources/metafields|metafields]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/metafields-680550fd817d.md) |
| [[90-Sources/metaobjects|metaobjects]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/metaobjects-731c5d712098.md) |
| [[90-Sources/custom-data|custom-data]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/custom-data-8af6d14cb76f.md) |
| [[90-Sources/metafields-set|metafields-set]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/metafields-set-a523d6af6842.md) |
| [[90-Sources/bulk-queries|bulk-queries]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/bulk-queries-1d567deee10f.md) |
| [[90-Sources/bulk-imports|bulk-imports]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/bulk-imports-cf0cd7e7d890.md) |
| [[90-Sources/products|products]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/products-b74494f7d4f0.md) |
| [[90-Sources/inventory|inventory]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/inventory-bd4a56bdbe57.md) |
| [[90-Sources/orders|orders]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/orders-ab51c2cda418.md) |
| [[90-Sources/fulfillment|fulfillment]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/fulfillment-5f9ea7c5884e.md) |
| [[90-Sources/markets|markets]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/markets-7d835b0defca.md) |
| [[90-Sources/b2b|b2b]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/b2b-ebef147573f9.md) |
| [[90-Sources/subscriptions|subscriptions]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/subscriptions-66d864b1fd12.md) |
| [[90-Sources/bundles|bundles]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/bundles-e2136c8b940f.md) |
| [[90-Sources/discounts|discounts]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/discounts-54cba46f3d59.md) |
| [[90-Sources/payments|payments]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/payments-99c7332850f8.md) |
| [[90-Sources/shipping|shipping]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/shipping-4b1f5c92be8f.md) |
| [[90-Sources/selling-plans|selling-plans]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/selling-plans-19e4197baaec.md) |
| [[90-Sources/functions|functions]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/functions-0458036cbc32.md) |
| [[90-Sources/functions-api|functions-api]] | 2026-10 | section-reviewed | [local](../raw/shopify/2026-11-06/functions-api-11ce949864ce.md) |
| [[90-Sources/function-discounts|function-discounts]] | 2026-07 | section-reviewed | [local](../raw/shopify/2026-11-06/function-discounts-65c3ca5f3a04.md) |
| [[90-Sources/function-delivery|function-delivery]] | 2026-07 | section-reviewed | [local](../raw/shopify/2026-11-06/function-delivery-d6bb6bae1662.md) |
| [[90-Sources/function-payment|function-payment]] | 2026-07 | section-reviewed | [local](../raw/shopify/2026-11-06/function-payment-0e97732fd815.md) |
| [[90-Sources/function-validation|function-validation]] | 2026-07 | section-reviewed | [local](../raw/shopify/2026-11-06/function-validation-9a8a7ccb962a.md) |
| [[90-Sources/activate-discount|activate-discount]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/activate-discount-66fb61bc3c0e.md) |
| [[90-Sources/activate-delivery|activate-delivery]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/activate-delivery-7d88ff718caf.md) |
| [[90-Sources/activate-payment|activate-payment]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/activate-payment-82e5def1559c.md) |
| [[90-Sources/activate-validation|activate-validation]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/activate-validation-c1341f3ab00e.md) |
| [[90-Sources/admin-extensions|admin-extensions]] | 2026-07 | outline-reviewed | [local](../raw/shopify/2026-11-06/admin-extensions-86aedd049f68.md) |
| [[90-Sources/checkout-extensions|checkout-extensions]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/checkout-extensions-73bdeae79df4.md) |
| [[90-Sources/account-extensions|account-extensions]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/account-extensions-bce3eefceae9.md) |
| [[90-Sources/pos-extensions|pos-extensions]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/pos-extensions-5d3090c123f0.md) |
| [[90-Sources/checkout-capabilities|checkout-capabilities]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/checkout-capabilities-7d2d46949c9e.md) |
| [[90-Sources/post-purchase|post-purchase]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/post-purchase-54edfccce8ae.md) |
| [[90-Sources/pixels|pixels]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/pixels-2860975852ad.md) |
| [[90-Sources/pixel-api|pixel-api]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/pixel-api-fb0d35ea5d57.md) |
| [[90-Sources/pixel-create|pixel-create]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/pixel-create-14cf7c8b9861.md) |
| [[90-Sources/flow|flow]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/flow-ba2018575527.md) |
| [[90-Sources/flow-actions|flow-actions]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/flow-actions-c35c4600ef19.md) |
| [[90-Sources/flow-triggers|flow-triggers]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/flow-triggers-d5ea1096a5f5.md) |
| [[90-Sources/flow-auth|flow-auth]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/flow-auth-d3d49288bcdd.md) |
| [[90-Sources/sidekick|sidekick]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/sidekick-61277f24be71.md) |
| [[90-Sources/ai-overview|ai-overview]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/ai-overview-69be5a8405e9.md) |
| [[90-Sources/ai-toolkit|ai-toolkit]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/ai-toolkit-8eca3fc27bb0.md) |
| [[90-Sources/agent-profile|agent-profile]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-profile-8ea0f8c28eee.md) |
| [[90-Sources/agent-auth|agent-auth]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-auth-d3f76860c210.md) |
| [[90-Sources/agent-global-catalog|agent-global-catalog]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-global-catalog-2e19d5b1dc4c.md) |
| [[90-Sources/agent-storefront-catalog|agent-storefront-catalog]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-storefront-catalog-c3e91a4eabf7.md) |
| [[90-Sources/agent-cart|agent-cart]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-cart-2d7deaf6206c.md) |
| [[90-Sources/agent-checkout|agent-checkout]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-checkout-75767af68edb.md) |
| [[90-Sources/agent-orders|agent-orders]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-orders-2f49128658ce.md) |
| [[90-Sources/agent-order-webhooks|agent-order-webhooks]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/agent-order-webhooks-003bf6e38a55.md) |
| [[90-Sources/agent-quickstart|agent-quickstart]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/agent-quickstart-7c8df98983c2.md) |
| [[90-Sources/themes|themes]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/themes-d07caa69afe8.md) |
| [[90-Sources/theme-architecture|theme-architecture]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/theme-architecture-1e7289deff40.md) |
| [[90-Sources/theme-extensions|theme-extensions]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/theme-extensions-97f91c9275f6.md) |
| [[90-Sources/liquid|liquid]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/liquid-39e6f8a22c63.md) |
| [[90-Sources/ajax-api|ajax-api]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/ajax-api-377d32eb71cf.md) |
| [[90-Sources/shopify-cli|shopify-cli]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/shopify-cli-31da57e41c0c.md) |
| [[90-Sources/hydrogen-cache|hydrogen-cache]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-cache-8a9c9f6fc42a.md) |
| [[90-Sources/hydrogen-types|hydrogen-types]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-types-6b47db897250.md) |
| [[90-Sources/hydrogen-oxygen|hydrogen-oxygen]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-oxygen-4d5fc2efa961.md) |
| [[90-Sources/hydrogen-production|hydrogen-production]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/hydrogen-production-a1aae1362860.md) |
| [[90-Sources/admin-rate-limits|admin-rate-limits]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/admin-rate-limits-9ee3b2ba5177.md) |
| [[90-Sources/webhook-delivery|webhook-delivery]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/webhook-delivery-de31f0163967.md) |
| [[90-Sources/webhook-filtering|webhook-filtering]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/webhook-filtering-23919ac4e09e.md) |
| [[90-Sources/events-guide|events-guide]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/events-guide-394c74123d89.md) |
| [[90-Sources/sidekick-data-guide|sidekick-data-guide]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/sidekick-data-guide-1b5cdc0e430d.md) |
| [[90-Sources/sidekick-actions-guide|sidekick-actions-guide]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/sidekick-actions-guide-b430c0671053.md) |
| [[90-Sources/extension-performance|extension-performance]] | guide | outline-reviewed | [local](../raw/shopify/2026-11-06/extension-performance-ff239eab7d59.md) |
| [[90-Sources/functions-network|functions-network]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/functions-network-5806fcb56d78.md) |
| [[90-Sources/checkout-kit-upgrade|checkout-kit-upgrade]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-upgrade-cda1efeb5ab7.md) |
| [[90-Sources/checkout-kit-privacy|checkout-kit-privacy]] | guide | section-reviewed | [local](../raw/shopify/2026-11-06/checkout-kit-privacy-86fd05ade192.md) |
| [[90-Sources/refund-create|refund-create]] | 2026-10 | section-reviewed | [local](../raw/shopify/2026-11-06/refund-create-888da116448b.md) |
| [[90-Sources/inventory-set|inventory-set]] | 2026-10 | section-reviewed | [local](../raw/shopify/2026-11-06/inventory-set-1cc10e35262d.md) |
| [[90-Sources/cart-transform|cart-transform]] | 2026-07 | outline-reviewed | [local](../raw/shopify/2026-11-06/cart-transform-4da48a396f39.md) |
| [[90-Sources/payment-apps|payment-apps]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/payment-apps-8c05d2e5c5bb.md) |
| [[90-Sources/shopifyql|shopifyql]] | 2026-10 | outline-reviewed | [local](../raw/shopify/2026-11-06/shopifyql-1827e00faddb.md) |

## Source redirects and gaps

Requested and canonical URLs can differ. Some reference responses declare `latest` canonical paths even when requested by version; inspect `api_version` and selected schema, not only the URL. Source captures are dated and cannot guarantee live availability. No authenticated merchant APIs were queried for this documentation project.

## Related notes

[[00-Start/Coverage and Freshness]] · [[00-Start/Maintenance]]

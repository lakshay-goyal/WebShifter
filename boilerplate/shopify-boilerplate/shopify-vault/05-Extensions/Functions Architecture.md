---
title: "Shopify Functions architecture"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Target input/output schemas, bounded Wasm execution, configuration, and testing."
sources: ["functions", "functions-api", "function-discounts", "function-delivery", "function-payment", "function-validation", "functions-network"]
repo_paths: ["apps/admin/extensions/discount-rules", "apps/admin/extensions/delivery-rules", "apps/admin/extensions/payment-rules", "apps/admin/extensions/cart-validation", "apps/admin/scripts/typegen-functions.mjs"]
tags: ["shopify", "extensions"]
api_versions: ["2026-07", "2026-10"]
---

# Shopify Functions architecture

A Function runs inside Shopify at a declared target. Its input GraphQL selects the supported context; its Wasm export returns schema-defined operations or validation errors. It is not an authenticated Admin backend, a UI component, or a normal Node process.

## Local anatomy

Each of the four Function directories has a `2026-07` TOML, target-specific input query, schema, source entry/export, package/build configuration, and fixtures. Discount rules have two run targets. The admin typecheck runs `scripts/typegen-functions.mjs`; regenerate types when input/schema changes. Never hand-edit generated types as the primary fix.

Keep queries narrow and rules deterministic. Validate configuration, handle null optional input, and choose explicit defaults for missing/invalid settings. Return exactly the target's operations—not invented output fields. Use integer/decimal-safe business calculations and the target's amount/currency semantics; do not assume every function accepts the same money structure.

## Composition

An admin feature can save versioned rule configuration in supported metafields. The Function reads it through its input query. A checkout block can explain the rule/result. Flow/webhooks can perform asynchronous notification. There should be one business-rule contract and an explicit owner for each decision.

## Network and runtime limits

Ordinary run targets should not be designed around Node APIs, filesystem access, arbitrary live HTTP/model calls, or unbounded loops. Network access exists only through eligible fetch targets/access programs and has target/store restrictions; the captured network guide limits this to approved contexts. Do not generalize an exception to all Functions or development stores.

Read current target limits for instructions, memory, input/output, and permitted surfaces. Avoid hardcoding platform limits across all APIs. Use fixture tests for meaningful rules and the actual Function build/runtime for schema/runtime compatibility.

## Failure policy and activation

Define whether absent data should emit no operation, a user-facing validation, or a configured fail behavior. Test merchant-unfriendly outcomes such as hiding all valid delivery methods, rounding errors, or blocking every checkout. Release code and then create/enable the corresponding Shopify resource. See [[05-Extensions/Function Activation]].

## Related notes

[[05-Extensions/Discount Function]] · [[05-Extensions/Delivery and Payment Functions]] · [[05-Extensions/Cart Validation Function]] · [[05-Extensions/Function Activation]]

## Official sources

- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [functions-api](https://shopify.dev/docs/api/functions/latest) · [[90-Sources/functions-api]]
- [function-discounts](https://shopify.dev/docs/api/functions/2026-07/discount) · [[90-Sources/function-discounts]]
- [function-delivery](https://shopify.dev/docs/api/functions/2026-07/delivery-customization) · [[90-Sources/function-delivery]]
- [function-payment](https://shopify.dev/docs/api/functions/2026-07/payment-customization) · [[90-Sources/function-payment]]
- [function-validation](https://shopify.dev/docs/api/functions/2026-07/cart-and-checkout-validation) · [[90-Sources/function-validation]]
- [functions-network](https://shopify.dev/docs/apps/build/functions/network-access) · [[90-Sources/functions-network]]

## Repository evidence

- [apps/admin/extensions/discount-rules](../../apps/admin/extensions/discount-rules)
- [apps/admin/extensions/delivery-rules](../../apps/admin/extensions/delivery-rules)
- [apps/admin/extensions/payment-rules](../../apps/admin/extensions/payment-rules)
- [apps/admin/extensions/cart-validation](../../apps/admin/extensions/cart-validation)
- [apps/admin/scripts/typegen-functions.mjs](../../apps/admin/scripts/typegen-functions.mjs)

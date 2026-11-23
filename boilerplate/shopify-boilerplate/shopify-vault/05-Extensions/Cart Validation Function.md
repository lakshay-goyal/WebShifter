---
title: "Cart and checkout validation"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Enforce supported server-side rules with precise field errors and safe scope assumptions."
sources: ["function-validation", "activate-validation", "functions-network", "functions"]
repo_paths: ["apps/admin/extensions/cart-validation/shopify.extension.toml", "apps/admin/extensions/cart-validation/src/cart_validations_generate_run.ts", "apps/admin/extensions/cart-validation/tests"]
tags: ["shopify", "extensions"]
api_versions: ["2026-07", "2026-10"]
---

# Cart and checkout validation

`cart-validation` uses `cart.validations.generate.run`, API `2026-07`. The local fixture cases exercise an example quantity rule; this is not an agreed client purchase limit.

## Rule design

Define the actual business condition, input fields, affected line/cart field, buyer journey stage, error message/localization, and activation/failure policy. Examples include quantity bounds or supported B2B requirements. Return errors in exactly the target schema so the buyer can recover; do not use generic crashes as validation.

A frontend disabled button is not authoritative enforcement. The Function must cover applicable checkout paths, including accelerated checkout where supported. The input does not provide a universal “online store channel” field; journey step is not channel identity. The current guide describes `cart.retailLocation` for POS retail attribution and warns that cart attributes are not a reliable online-store marker. Read the precise current semantics before limiting a rule to a surface.

## Limits and dependencies

Request only supported fields, handle null buyer/address/cart data, and do not assume arbitrary external verification is available. Approved fetch-target/network capability has narrow eligibility and is not a default dev-store feature. If a rule depends on outside data, define data freshness, storage/precomputation, and permitted failure behavior before implementation.

## Activation

Create the validation resource using the current `validationCreate` input, reference the deployed Function correctly, and confirm enabled state plus configured failure behavior. The app needs the required permissions and merchant plan/distribution eligibility. Local Wasm generation alone is not enforcement.

## Verification

Test below/at/above thresholds, zero/large quantities, multiple lines, missing data, selling plans/bundles, relevant surfaces, wallets, guest and signed-in buyers, and rule update/rollback. Confirm user-facing error placement and recovery after correcting the cart. Exercise invalid configuration and runtime-failure behavior so a deployment cannot unexpectedly block all purchases.

## Related notes

[[05-Extensions/Function Activation]] · [[03-Storefront/Cart and Checkout]] · [[08-Operations/Verification Matrix]]

## Official sources

- [function-validation](https://shopify.dev/docs/api/functions/2026-07/cart-and-checkout-validation) · [[90-Sources/function-validation]]
- [activate-validation](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/validationCreate) · [[90-Sources/activate-validation]]
- [functions-network](https://shopify.dev/docs/apps/build/functions/network-access) · [[90-Sources/functions-network]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]

## Repository evidence

- [apps/admin/extensions/cart-validation/shopify.extension.toml](../../apps/admin/extensions/cart-validation/shopify.extension.toml)
- [apps/admin/extensions/cart-validation/src/cart_validations_generate_run.ts](../../apps/admin/extensions/cart-validation/src/cart_validations_generate_run.ts)
- [apps/admin/extensions/cart-validation/tests](../../apps/admin/extensions/cart-validation/tests)

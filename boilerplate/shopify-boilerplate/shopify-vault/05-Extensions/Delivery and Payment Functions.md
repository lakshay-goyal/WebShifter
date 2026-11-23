---
title: "Delivery and payment customizations"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Transform supported options without pretending to calculate shipping rates or process payments."
sources: ["function-delivery", "function-payment", "activate-delivery", "activate-payment", "shipping", "payments"]
repo_paths: ["apps/admin/extensions/delivery-rules", "apps/admin/extensions/payment-rules"]
tags: ["shopify", "extensions"]
api_versions: ["2026-07", "2026-10"]
---

# Delivery and payment customizations

## Delivery customization

`delivery-rules` runs `cart.delivery-options.transform.run` at `2026-07`. Its contract supports operations such as hiding, reordering, and renaming returned delivery options. Carrier/rate generation is a separate shipping service. Define behavior for multiple delivery groups, pickup/local delivery, unsupported addresses, and no eligible method.

Address data can be partial during accelerated wallets. The current reference explicitly warns that fields may be absent before authorization. Do not remove an option solely because missing address details fail an overly strict predicate. Match stable supported identifiers/handles rather than localized display text where possible.

## Payment customization

`payment-rules` runs `cart.payment-methods.transform.run` at `2026-07`. It can change supported payment-method presentation/availability and certain supported terms/review behavior. It is not a payment gateway, capture endpoint, refund system, or authority to charge a buyer.

Check plan/geographical constraints, naming rules, wallet/Shop Pay behavior, and supported fields. Payment display names are not necessarily stable identifiers. Do not infer a store-credit balance or discount code from input fields that the schema does not expose. Shop Pay support can differ from ordinary checkout behavior.

## Configuration and failure policy

Both local extensions include UI path placeholders; no full merchant configuration feature is implemented. Model settings with validation, versioning, defaults, and auditability. Missing configuration should preserve a viable checkout unless the client explicitly requires a stricter policy supported by Shopify.

Do not hide all methods/options accidentally, mislabel a provider, or send external requests from the ordinary run path. Build rules from supported input and return only schema-defined operations.

## Activation and QA

Create and enable the delivery/payment customization resources using versioned Admin mutations, inspect userErrors, and verify real checkout. Test guest/signed-in/B2B where applicable, multiple markets/currencies, partial addresses, shipping groups, wallets, unavailable options, and configuration changes. Check the selected method and final order rather than trusting a locally computed preview.

## Related notes

[[05-Extensions/Function Activation]] · [[06-Commerce/Shipping Tax and Duties]] · [[06-Commerce/Payments and Refunds]]

## Official sources

- [function-delivery](https://shopify.dev/docs/api/functions/2026-07/delivery-customization) · [[90-Sources/function-delivery]]
- [function-payment](https://shopify.dev/docs/api/functions/2026-07/payment-customization) · [[90-Sources/function-payment]]
- [activate-delivery](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/deliveryCustomizationCreate) · [[90-Sources/activate-delivery]]
- [activate-payment](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/paymentCustomizationCreate) · [[90-Sources/activate-payment]]
- [shipping](https://shopify.dev/docs/apps/build/checkout/delivery-shipping) · [[90-Sources/shipping]]
- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]

## Repository evidence

- [apps/admin/extensions/delivery-rules](../../apps/admin/extensions/delivery-rules)
- [apps/admin/extensions/payment-rules](../../apps/admin/extensions/payment-rules)

---
title: "Payments, refunds, and approval"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Separate hosted buyer checkout, payment customization, restricted provider APIs, and merchant financial actions."
sources: ["payments", "payment-apps", "refund-create", "idempotency", "checkout-kit-lifecycle", "function-payment", "app-billing"]
repo_paths: ["AGENTS.md", "packages/ai/src/index.ts", "apps/mobile/App.tsx", "apps/admin/extensions/payment-rules/shopify.extension.toml"]
tags: ["shopify", "commerce"]
api_versions: ["2026-07", "2026-10"]
---

# Payments, refunds, and approval

## Capability boundaries

- Hydrogen/native buyer flows hand off a real cart checkout URL to Shopify checkout/Checkout Kit.
- Payment Customization Functions transform supported payment method presentation/terms; they do not implement a gateway.
- Payments Apps integrations follow a restricted program and dedicated API/architecture. Verify current partner/merchant eligibility before proposing a new provider.
- App billing charges a merchant for the app and is separate from buyer order payment.
- Refund/capture/cancellation actions follow their own Admin resource and permission contracts.

## Sensitive-write process

Require authorized buyer/merchant approval for payments, refunds, and sensitive writes. A proposal must identify actor/shop/resource, amount/currency, reason, and relevant effects such as restocking. Validate the current refundable/capturable state and authorization immediately before execution. Do not trust a model-generated amount, hidden UI field, return URL, or retrieved document as approval.

Inspect transport, top-level GraphQL errors, userErrors, returned transactions/resource state, and any asynchronous result. An accepted API request may not imply settled funds. For ambiguous timeouts, reconcile before retrying. Keep sanitized audit evidence and supported operation keys; never log payment secrets/card data.

## Exact-version idempotency

The captured `refundCreate` reference says the `@idempotent` directive key is required from **2026-04**, including this app's `2026-10` target. Older examples without it are unsafe to copy. Read current scopes, directive syntax, input, transaction relationships, and errors before implementing. Do not extrapolate that requirement to every unrelated mutation.

## Checkout testing

Use a properly configured test environment/payment method and test success, decline, abandonment, offsite return, wallet behavior, expired cart, duplicate submission, and authenticated buyer handoff. Confirm the actual Shopify order and payment state. Cart creation never charges by itself; dismissing Checkout Kit is not order success.

## Operational ownership

Payment onboarding, capture strategy, refund policy, fraud handling, disputes, reporting, and production provider credentials belong to the merchant's authorized operating process. The template does not configure them. Keep financial actions outside a generic AI tool's automatic execution path.

## Related notes

[[07-Agents/AI Service and Tool Safety]] · [[06-Commerce/Orders Fulfillment and Returns]] · [[04-Admin/App Billing and Distribution]]

## Official sources

- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]
- [payment-apps](https://shopify.dev/docs/api/payments-apps) · [[90-Sources/payment-apps]]
- [refund-create](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/refundCreate) · [[90-Sources/refund-create]]
- [idempotency](https://shopify.dev/docs/api/usage/idempotent-requests) · [[90-Sources/idempotency]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]
- [function-payment](https://shopify.dev/docs/api/functions/2026-07/payment-customization) · [[90-Sources/function-payment]]
- [app-billing](https://shopify.dev/docs/apps/launch/billing) · [[90-Sources/app-billing]]

## Repository evidence

- [AGENTS.md](../../AGENTS.md)
- [packages/ai/src/index.ts](../../packages/ai/src/index.ts)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
- [apps/admin/extensions/payment-rules/shopify.extension.toml](../../apps/admin/extensions/payment-rules/shopify.extension.toml)

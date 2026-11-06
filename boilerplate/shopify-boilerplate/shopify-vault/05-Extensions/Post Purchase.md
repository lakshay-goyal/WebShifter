---
title: "Post-purchase offers"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Treat the post-purchase runtime and authorized order changes as a separate lifecycle."
sources: ["post-purchase", "payments", "app-security"]
repo_paths: ["apps/admin/extensions/post-purchase/shopify.extension.toml", "apps/admin/extensions/post-purchase/src/index.jsx"]
tags: ["shopify", "extensions"]
api_versions: []
---

# Post-purchase offers

The local `post-purchase` extension uses the `checkout_post_purchase` type and generated source. Its API generation is distinct from current checkout UI extensions. Do not migrate it by replacing imports with checkout block APIs or treating it as a Thank you/account block.

## Lifecycle

The documented post-purchase extension points include deciding whether to render and then rendering an offer. Query only the permitted input/context, check eligibility, present truthful product/price/shipping/tax information, and use the supported authorized changeset flow for an accepted offer. The buyer's explicit acceptance must bind to the real offer and resulting order change.

A post-purchase offer may affect a completed checkout's order/payment flow. Never assume a UI click authorizes arbitrary charges, silently add an item, or claim success without the actual API result. Backend signing/changeset credentials stay server-side, and requests need the documented authentication and replay protection.

## Availability and runtime

Verify merchant/store/payment/order eligibility, program/access review, placement, and restrictions from current docs. The captured API reference contains older runtime/compiler guidance; treat it as its own compatibility surface rather than applying modern Hydrogen/checkout defaults. Read the selected extension package and build output before changing runtime syntax or dependencies.

## Failure cases

No eligible offer, product unavailable, invalid/expired changeset, buyer declines, payment/processing failure, duplicate acceptance, network interruption, and unsupported payment flow all need an intentional result. An unavailable offer should not corrupt the completed base order or block a safe continuation.

## Verification and rollback

Use an eligible test store/payment configuration, exercise accept/decline/error paths, and inspect the resulting Shopify order/payment state. Record access approval and placement separately from local bundle success. Know how to disable the offer/extension and reconcile a disputed or ambiguous change. No post-purchase commercial flow was activated during vault creation.

## Related notes

[[06-Commerce/Payments and Refunds]] · [[05-Extensions/Extension Lifecycle]] · [[08-Operations/Verification Matrix]]

## Official sources

- [post-purchase](https://shopify.dev/docs/api/checkout-extensions/post-purchase) · [[90-Sources/post-purchase]]
- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]
- [app-security](https://shopify.dev/docs/apps/build/security) · [[90-Sources/app-security]]

## Repository evidence

- [apps/admin/extensions/post-purchase/shopify.extension.toml](../../apps/admin/extensions/post-purchase/shopify.extension.toml)
- [apps/admin/extensions/post-purchase/src/index.jsx](../../apps/admin/extensions/post-purchase/src/index.jsx)

---
title: "Activate Function-backed resources"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Deploying Wasm and creating enabled Shopify commerce resources are separate required steps."
sources: ["activate-discount", "activate-delivery", "activate-payment", "activate-validation", "functions", "idempotency"]
repo_paths: ["docs/activation.md", "apps/admin/extensions"]
tags: ["shopify", "extensions"]
api_versions: ["2026-10"]
---

# Activate Function-backed resources

## Activation mapping

| Function | Owning Shopify resource | Versioned mutation entry point |
|---|---|---|
| Discount | Automatic/app discount with matching supported classes | `discountAutomaticAppCreate` or the exact selected discount-type mutation |
| Delivery | Delivery customization | `deliveryCustomizationCreate` |
| Payment | Payment customization | `paymentCustomizationCreate` |
| Validation | Validation | `validationCreate` |

Read each mutation's **current input and scopes**. Function references can evolve between versions; do not copy a historical `functionId`/handle shape without verifying the actual schema. The repo does not include a complete activation/admin configuration UI.

## Procedure

1. Confirm plan/distribution/API eligibility and user authorization for the intended rule/configuration.
2. Build input query/types, rule source, and Wasm; run meaningful fixtures.
3. Deploy/release the intended app version with preserved extension identifiers.
4. Obtain the actual deployed Function reference using the documented mechanism.
5. Create or update the owning resource with validated settings/metafields, start/end dates or enable flags, and rule-specific options.
6. Inspect HTTP/top-level GraphQL errors, userErrors, resource ID, and actual enabled/scheduled state.
7. Test eligible/ineligible carts and supported checkout surfaces in a real test store.
8. Record identifiers, sanitized settings, version, outcome, and rollback instructions in the client documentation.

## Idempotency and updates

Do not create duplicate automatic discounts/customizations on every deployment. Persist the owning resource identity per installation, reconcile its current state, and update intentionally. Idempotency support is mutation-specific; use only the documented key/mechanism. An ambiguous response needs reconciliation, not an immediate second create.

## Rollback

Know how to disable the resource promptly and restore known-good configuration. Reverting backend code does not necessarily disable the Shopify-side Function/resource. Validate the rollback in a test store and ensure uninstall/cleanup policy handles resources appropriately.

Manual activation was not performed while creating this wiki. Existing local builds/tests are recorded separately from merchant/store evidence in [[08-Operations/Verification Matrix]].

## Related notes

[[05-Extensions/Discount Function]] · [[05-Extensions/Delivery and Payment Functions]] · [[05-Extensions/Cart Validation Function]] · [[09-Playbooks/Choose and Activate an Extension]]

## Official sources

- [activate-discount](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/discountAutomaticAppCreate) · [[90-Sources/activate-discount]]
- [activate-delivery](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/deliveryCustomizationCreate) · [[90-Sources/activate-delivery]]
- [activate-payment](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/paymentCustomizationCreate) · [[90-Sources/activate-payment]]
- [activate-validation](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/validationCreate) · [[90-Sources/activate-validation]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [idempotency](https://shopify.dev/docs/api/usage/idempotent-requests) · [[90-Sources/idempotency]]

## Repository evidence

- [docs/activation.md](../../docs/activation.md)
- [apps/admin/extensions](../../apps/admin/extensions)

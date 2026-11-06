---
title: "Extension lifecycle and eligibility"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Choose the target, implement its contract, deploy a version, and complete merchant activation."
sources: ["app-config", "app-deploy", "functions", "checkout-extensions", "flow", "payments"]
repo_paths: ["docs/activation.md", "apps/admin/extensions"]
tags: ["shopify", "extensions"]
api_versions: ["2026-10"]
---

# Extension lifecycle and eligibility

## Completion means more than generated code

1. Define actor, task, surface, target, plan, distribution, scopes, protected-data needs, and review/access constraints.
2. Inspect the existing extension TOML, entry module, API version, capabilities, settings, and identifiers.
3. Read that target's official APIs/components and implement input validation, real behavior, errors, and safe fallback.
4. Build and run meaningful target-specific tests; keep bundle/runtime restrictions.
5. Release the app configuration/extensions through the intended app version.
6. Install/grant the app and perform the target's activation: editor placement, enabled Function resource, workflow, pixel instance, or device action/block.
7. Verify the real merchant/buyer flow and record evidence plus rollback.

A target can be available on one plan/surface and unavailable on another. Checkout information/shipping/payment UI has Plus constraints; Thank you/order-status availability differs. Functions availability depends on distribution, plan, and specific API. Custom-app Flow extensions have separate Plus restrictions. Payment-provider extensions have special program/architecture requirements. Recheck actual eligibility before promising delivery.

## Configuration discipline

Preserve generated handles and UIDs under controlled review. The target string and API version determine the contract; do not replace a version just to make the source “consistent.” Read capability declarations for API/network access, metafields, buyer consent, and progress blocking. A capability in code is not granted merely by importing a helper.

Keep settings typed, validated, documented, and safe when absent. Define migration behavior for merchant configuration across app versions. UI entry modules must match TOML paths/exports; Function build output must match Wasm/export/input-query configuration.

## Rollback

For a bad UI block, remove/disable placement or revert the app version as appropriate. For a bad rule, disable the owning Shopify resource and restore known-good configuration; merely reverting a backend deploy may leave an active Function. Keep identifier/configuration records per client without copying production credentials into the template.

Record local command outcomes and real-store activation separately. Use [[09-Playbooks/Choose and Activate an Extension]] for the task checklist.

## Related notes

[[05-Extensions/Extension Inventory]] · [[05-Extensions/Function Activation]] · [[08-Operations/Environments and Deployment]]

## Official sources

- [app-config](https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration) · [[90-Sources/app-config]]
- [app-deploy](https://shopify.dev/docs/apps/launch/deployment) · [[90-Sources/app-deploy]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [checkout-extensions](https://shopify.dev/docs/api/checkout-ui-extensions/2026-10) · [[90-Sources/checkout-extensions]]
- [flow](https://shopify.dev/docs/apps/build/flow) · [[90-Sources/flow]]
- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]

## Repository evidence

- [docs/activation.md](../../docs/activation.md)
- [apps/admin/extensions](../../apps/admin/extensions)

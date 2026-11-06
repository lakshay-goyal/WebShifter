---
title: "Playbook — choose and activate an extension"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "Deliver code, eligibility, configuration, resource activation, and real target evidence together."
sources: ["functions", "checkout-extensions", "flow", "pixels", "sidekick", "post-purchase", "app-deploy"]
repo_paths: ["apps/admin/extensions", "docs/activation.md"]
tags: ["shopify", "playbooks"]
api_versions: ["2026-10"]
---

# Playbook — choose and activate an extension

## Decision

Use [[02-Architecture/Surface Selection]] and [[05-Extensions/Extension Inventory]]. Identify user/merchant actor, UI versus enforcement versus async work, exact target, local API version, plan/distribution, scopes, capabilities, data review, and access program requirements. Do not add a second extension for a task already served by a suitable local scaffold.

## Build

Inspect TOML/module paths, generated identifiers, package/runtime, settings, and source. Read the versioned target/API/component schema. Implement real behavior with safe missing-context/default/error states. Keep secret credentials server-side and verify extension backend requests using the documented surface auth.

For Functions, modify input query, regenerate types, implement schema-defined output, and run relevant rule fixtures. For UI, use target components/APIs and constrain bundle size. For Flow/pixels/Sidekick, implement the endpoint/tool/destination rather than stopping at schema/config files.

## Validate and release

Run affected type/tests and `shopify app build --skip-dependencies-installation` from the admin workspace. Release the intended app version with reviewed configuration/identifiers. Preserve a known-good version and a resource-disable path.

## Activate

| Type | Required real step |
|---|---|
| Admin / checkout / account / POS UI | Install and place/enable on the actual eligible surface/device |
| Function | Create/update enabled discount/customization/validation resource |
| Flow | Reachable authenticated action or trigger invocation plus enabled workflow |
| Pixel | Required scopes, created instance/settings, consent-aware destination |
| Sidekick | Available store, real read tool/action route, valid mappings and auth |
| Post-purchase | Eligibility/review/placement plus authorized offer lifecycle |

## Evidence

Record actual target appearance/invocation, valid and denied/failure cases, returned resource state, business outcome, and rollback. Leave unperformed merchant/device checks explicitly pending. Update capability and consistency registers only when the corresponding behavior is actually demonstrated.

## Related notes

[[05-Extensions/Extension Lifecycle]] · [[05-Extensions/Function Activation]] · [[08-Operations/Verification Matrix]]

## Official sources

- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [checkout-extensions](https://shopify.dev/docs/api/checkout-ui-extensions/2026-10) · [[90-Sources/checkout-extensions]]
- [flow](https://shopify.dev/docs/apps/build/flow) · [[90-Sources/flow]]
- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]
- [sidekick](https://shopify.dev/docs/apps/build/sidekick) · [[90-Sources/sidekick]]
- [post-purchase](https://shopify.dev/docs/api/checkout-extensions/post-purchase) · [[90-Sources/post-purchase]]
- [app-deploy](https://shopify.dev/docs/apps/launch/deployment) · [[90-Sources/app-deploy]]

## Repository evidence

- [apps/admin/extensions](../../apps/admin/extensions)
- [docs/activation.md](../../docs/activation.md)

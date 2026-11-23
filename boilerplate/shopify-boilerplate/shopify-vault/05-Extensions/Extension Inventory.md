---
title: "Local extension inventory"
type: "repository"
updated: "2026-11-06"
status: "guidance"
summary: "Exact targets, API versions, current scaffolds, and activation routes for all fourteen extensions."
sources: ["functions", "admin-extensions", "checkout-extensions", "account-extensions", "pos-extensions", "flow", "sidekick", "pixels"]
repo_paths: ["apps/admin/extensions", "apps/admin/extensions/discount-rules/shopify.extension.toml", "apps/admin/extensions/sidekick-data/shopify.extension.toml", "docs/activation.md"]
tags: ["shopify", "extensions"]
api_versions: ["2026-07", "2026-10"]
---

# Local extension inventory

The table is read from local TOML, not inferred from README labels. Keep generated handles/UIDs under review and preserve them during client setup unless Shopify's lifecycle explicitly requires a change.

| Folder | Type / target | Local version | Activation / missing behavior |
|---|---|---|---|
| `merchant-tools` | UI; `admin.product-details.action.render` | 2026-07 | Product action task and verified backend behavior |
| `checkout-tools` | UI; `purchase.checkout.block.render` | 2026-10 | Eligible checkout editor placement; merchant settings |
| `account-tools` | UI; `customer-account.order-status.block.render` | 2026-10 | Customer account editor placement and order-context QA |
| `pos-tools` | UI; `pos.product-details.action.render` + `.block.render` | 2026-10 | Device placement and target/device testing |
| `discount-rules` | Function; `cart.lines.discounts.generate.run` + `cart.delivery-options.discounts.generate.run` | 2026-07 | Automatic/app discount resource with correct classes/configuration |
| `delivery-rules` | Function; `cart.delivery-options.transform.run` | 2026-07 | Enabled delivery customization resource |
| `payment-rules` | Function; `cart.payment-methods.transform.run` | 2026-07 | Enabled payment customization resource |
| `cart-validation` | Function; `cart.validations.generate.run` | 2026-07 | Enabled validation resource |
| `workflow-event` | `flow_trigger` | Not explicit | Trigger invocation + workflow enabled by merchant |
| `workflow-action` | `flow_action` | Not explicit | Replace placeholder runtime URL; verified/deduplicated endpoint |
| `post-purchase` | `checkout_post_purchase` | Not explicit | Eligibility/review/placement; authorized offer behavior |
| `analytics-pixel` | `web_pixel_extension`, strict | Not explicit | Scopes + created pixel instance + settings/consent |
| `sidekick-data` | UI; `admin.app.tools.data` | 2025-10 | Actual read-only tools, current auth, available-store QA |
| `sidekick-actions` | `admin_link`; `admin.app.intent.link` → `/edit/{id}` | Not explicit | Schema mapping, real destination UI/tools, merchant approval |

## Build command

From repo root:

```sh
cd apps/admin
bunx shopify app build --skip-dependencies-installation
```

Root Bun owns workspace installation, so the skip flag avoids conflicting nested dependency installation. Build validation does not create enabled Shopify resources or place UI.

Four Functions include fixture tests and local schema files. The previously recorded total is 12 Function tests; results are historical until rerun. Treat generated example behavior as scaffolding, not a client policy.

## Related notes

[[05-Extensions/Extension Lifecycle]] · [[05-Extensions/Function Activation]] · [[05-Extensions/UI Extension Surfaces]] · [[07-Agents/Sidekick Extensions]]

## Official sources

- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [admin-extensions](https://shopify.dev/docs/api/admin-extensions/2026-07) · [[90-Sources/admin-extensions]]
- [checkout-extensions](https://shopify.dev/docs/api/checkout-ui-extensions/2026-10) · [[90-Sources/checkout-extensions]]
- [account-extensions](https://shopify.dev/docs/api/customer-account-ui-extensions/2026-10) · [[90-Sources/account-extensions]]
- [pos-extensions](https://shopify.dev/docs/api/pos-ui-extensions/2026-10) · [[90-Sources/pos-extensions]]
- [flow](https://shopify.dev/docs/apps/build/flow) · [[90-Sources/flow]]
- [sidekick](https://shopify.dev/docs/apps/build/sidekick) · [[90-Sources/sidekick]]
- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]

## Repository evidence

- [apps/admin/extensions](../../apps/admin/extensions)
- [apps/admin/extensions/discount-rules/shopify.extension.toml](../../apps/admin/extensions/discount-rules/shopify.extension.toml)
- [apps/admin/extensions/sidekick-data/shopify.extension.toml](../../apps/admin/extensions/sidekick-data/shopify.extension.toml)
- [docs/activation.md](../../docs/activation.md)

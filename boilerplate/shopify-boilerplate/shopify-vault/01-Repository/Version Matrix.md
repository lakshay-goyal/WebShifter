---
title: "Version and compatibility matrix"
type: "repository"
updated: "2026-11-06"
status: "guidance"
summary: "Pinned workspace facts and independently versioned Shopify surfaces."
sources: ["versioning", "hydrogen-overview", "checkout-kit-upgrade"]
repo_paths: ["package.json", "apps/storefront/package.json", "apps/admin/package.json", "apps/mobile/package.json", "apps/admin/shopify.app.toml", "apps/admin/app/shopify.server.ts", "apps/admin/extensions/sidekick-data/shopify.extension.toml"]
tags: ["shopify", "repository"]
api_versions: []
---

# Version and compatibility matrix

## Inspected baseline, 2026-11-06

| Surface | Repo value | Contract to verify |
|---|---|---|
| Root runtime / package manager | Node `>=24 <25`; Bun `1.3.14` | Preserve root toolchain and lockfile |
| Root Shopify CLI | `5.0.1` | Workspace command resolution can differ from app-local CLI |
| Storefront Shopify CLI | `4.8.1` | Verify the executable used by Hydrogen commands |
| Hydrogen | `2026.10.2` | Current 2026-10 architecture; do not paste legacy APIs |
| Storefront React / Router | React `^19.2.7`; Router `7.15.1` | Framework middleware and generated route types |
| Admin React / Router | React `^18.3.1`; Router `7.18.2` | Preserve App Bridge/template compatibility |
| Admin Shopify app adapter | `@shopify/shopify-app-react-router ^3.0.1` | Session/auth behavior from installed adapter |
| Admin API / webhooks / Events | `October26` / `2026-10` | Keep these coordinated when migrating |
| Four Functions | `2026-07` | Function input/output schema is target-specific |
| Merchant Admin UI | `2026-07` | Admin target APIs and components |
| Checkout/account/POS UI | `2026-10` | Each surface's targets, globals, and component contract |
| Sidekick data | `2025-10` | Availability and tool schema need specific review |
| Flow, pixel, post-purchase, intent link | No explicit root `api_version` in current TOML | Do not invent inherited API semantics; inspect extension type |
| Expo / RN | Expo `~58.0.23`; RN `0.88.1` | Read Expo 58 docs for native changes |
| Mobile React / TypeScript | React `19.3.0`; TS `~6.0.3` | Do not force admin React onto native |
| Checkout Kit | `4.0.0` | Five-event lifecycle and v4 migration guidance |
| Shared public Storefront | Version passed in config; native default `2026-10` | Exact quarterly API, not a floating `latest` |
| UCP | No negotiated implementation | Protocol dates are not Shopify quarterly API dates |

Declared ranges are not a lockfile resolution report. Use package manifests plus `bun.lock`/installed package metadata before changing dependencies. Capture a fresh inventory with the wiki tool after a deliberate update.

## Upgrade procedure

Read the versioned reference and changelog, identify affected fields/targets and local schemas, update only the intended surface, regenerate operation/Function types, run affected checks, and complete real activation QA. Watch response API-version/deprecation signals. Avoid `latest` in production request paths. Historical references may redirect or expose a moving `latest` header; verify returned `api_version` before using examples.

Mixed versions are not automatically an error. The current repo's statement that “API and webhook versions align” applies to the **admin API/webhook pair**, not to every extension. Write explicit migration decisions rather than normalizing all TOML blindly.

## Related notes

[[01-Repository/Consistency Register]] · [[00-Start/Maintenance]]

## Official sources

- [versioning](https://shopify.dev/docs/api/usage/versioning) · [[90-Sources/versioning]]
- [hydrogen-overview](https://shopify.dev/docs/storefronts/hydrogen) · [[90-Sources/hydrogen-overview]]
- [checkout-kit-upgrade](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4) · [[90-Sources/checkout-kit-upgrade]]

## Repository evidence

- [package.json](../../package.json)
- [apps/storefront/package.json](../../apps/storefront/package.json)
- [apps/admin/package.json](../../apps/admin/package.json)
- [apps/mobile/package.json](../../apps/mobile/package.json)
- [apps/admin/shopify.app.toml](../../apps/admin/shopify.app.toml)
- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/extensions/sidekick-data/shopify.extension.toml](../../apps/admin/extensions/sidekick-data/shopify.extension.toml)

---
title: "Verification matrix and evidence"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Choose affected checks and explicitly distinguish local validation from real Shopify/device verification."
sources: ["hydrogen-production", "app-router", "functions", "checkout-kit-lifecycle", "webhooks-https"]
repo_paths: ["package.json", "apps/storefront/package.json", "apps/admin/package.json", "apps/mobile/package.json", ".github/workflows/validate.yml", "docs/completion-record.md", "scripts/storefront-smoke.ts"]
tags: ["shopify", "operations"]
api_versions: ["v4"]
---

# Verification matrix and evidence

## Commands already defined in this repo

| Change | Appropriate local checks | Manual evidence |
|---|---|---|
| Storefront UI/query/session | `bun run --cwd apps/storefront typecheck`; `bun run --cwd apps/storefront build` | Browser flows, real store, market, cart, accounts, accessibility |
| Admin route/auth/query | `bun run --cwd apps/admin typecheck`; `bun run --cwd apps/admin build` | Installed embedded app, permissions, actual resource state |
| UI/Flow/pixel/Sidekick extension | `cd apps/admin && bunx shopify app build --skip-dependencies-installation` | Real target placement/invocation and activation |
| Functions | Affected package fixture tests + typegen + app extension build | Created/enabled resource and eligible/ineligible checkout |
| Shared public commerce | Existing Bun tests + package typecheck | Published real-store catalog/cart; errors and buyer context |
| Mobile | `bun run --cwd apps/mobile typecheck`; doctor; required lint per nearest instructions | iOS/Android development binaries and real checkout lifecycle |
| Full code release | `bun run typecheck`; `bun run test`; `bun run build`; extension build | Full client acceptance and rollback |
| Wiki-only edits | `python3 shopify-vault/tools/wiki.py lint --strict`; source hashes/links; repo audit | Obsidian review if available; no claim of store verification |

Use package scripts that exist; don't invent a mobile lint script or force a new toolchain during documentation work. If a nearest instruction requires a check not configured, record the gap and choose an appropriate implementation task to supply it.

## Feature evidence format

Record date, commit, environment/store (sanitized), command or manual action, result, returned/observed resource state, relevant request/build ID, and remaining work. Keep screenshots/artifacts private when they contain customer data. Prior completion records are historical, not a current re-run.

## Meaningful failure cases

Transport/schema errors; mutation userErrors; absent/unpublished product; invalid variant; expired cart; duplicate delivery; out-of-order event; missing scope; wrong tenant/buyer; revoked session; failed refresh; unavailable plan/target; inactive Function/pixel/workflow; consent withdrawal; native dismiss/fail; ambiguous payment result.

Avoid tests that merely mirror implementation or fabricate commerce success with mocks. Use unit/fixture tests for business rules, builds/schema validation for integration contracts, and real store/device checks for behavior only Shopify/native can prove.

This vault task changed documentation and maintenance tooling. It does not rerun or upgrade the application's historical completion claims, and it leaves manual Shopify/device verification unperformed.

## Related notes

[[08-Operations/Environments and Deployment]] · [[09-Playbooks/Launch a Client Store]] · [[00-Start/Maintenance]]

## Official sources

- [hydrogen-production](https://shopify.dev/docs/storefronts/hydrogen/production-checklist) · [[90-Sources/hydrogen-production]]
- [app-router](https://shopify.dev/docs/api/shopify-app-react-router) · [[90-Sources/app-router]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]
- [webhooks-https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https) · [[90-Sources/webhooks-https]]

## Repository evidence

- [package.json](../../package.json)
- [apps/storefront/package.json](../../apps/storefront/package.json)
- [apps/admin/package.json](../../apps/admin/package.json)
- [apps/mobile/package.json](../../apps/mobile/package.json)
- [.github/workflows/validate.yml](../../.github/workflows/validate.yml)
- [docs/completion-record.md](../../docs/completion-record.md)
- [scripts/storefront-smoke.ts](../../scripts/storefront-smoke.ts)

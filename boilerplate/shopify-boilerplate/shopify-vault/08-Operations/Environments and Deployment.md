---
title: "Environments and deployment"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Ship storefront, backend, configuration/extensions, database, and native binaries through their own lifecycles."
sources: ["hydrogen-deploy", "hydrogen-oxygen", "oxygen", "app-deploy", "app-config", "checkout-kit"]
repo_paths: ["apps/storefront/.env.example", "apps/admin/.env.example", "apps/mobile/.env.example", "apps/agent-service/.env.example", "apps/admin/Dockerfile", "apps/admin/prisma/schema.prisma", "apps/storefront/package.json"]
tags: ["shopify", "operations"]
api_versions: []
---

# Environments and deployment

## Runtime configuration

| App | Configuration names (no values) | Boundary |
|---|---|---|
| Storefront | `PUBLIC_STORE_DOMAIN`, `PRIVATE_STOREFRONT_API_TOKEN`, `PUBLIC_STOREFRONT_ID`, `SHOP_ID`, `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`, `SESSION_SECRET`, optional `MOCK_SHOP` | Worker bindings; private values stay server-only |
| Admin | `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, `SCOPES`, production database config | Node server/session storage; TOML URLs/scopes must agree |
| Mobile | `EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN`, `EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN`, `EXPO_PUBLIC_SHOPIFY_API_VERSION` | Public bundled values only |
| AI shell | Example model credential/port names | Server-only; current server still hardcodes loopback:4100 |

Read `.env.example` files for names, never production `.env` content for documentation. Public identifiers are not secrets, but don't confuse similarly named public/private Storefront credentials.

## Deployment units

Hydrogen builds client assets and a worker bundle, then links/deploys to Oxygen or a deliberately supported alternate runtime. The existing script uses `shopify hydrogen deploy --assets-dir dist/client --worker-dir dist/server`. Verify store mode, bindings, trusted buyer IP, public HTTPS origin, and account callbacks.

The admin Node service needs a real host, persistent database, Prisma generation/migrations, and reachable app/auth/webhook endpoints. `shopify app deploy` releases app configuration/extensions, not the Node host/database. Preserve `2026-10` Admin/webhook/Events alignment while reviewing independent extension versions.

**Local Docker caveat:** `apps/admin/Dockerfile` is inherited Node 22/npm-ci packaging and copies only the admin package context. The monorepo uses Node 24/Bun workspaces, and there is no demonstrated standalone admin npm lock/workspace packaging path. Treat that Dockerfile as unverified deployment scaffolding, not a working monorepo production recipe.

Native releases need real identifiers/scheme, development binaries, OAuth redirects, signing, device testing, and EAS/store submission setup. A JavaScript OTA update cannot safely substitute for a native dependency rebuild.

## Release and rollback

Record app/store/client/environment, commit/build IDs, schema migrations, app extension version, activated resource IDs, secrets configured by name only, and manual evidence. Keep rollback per unit: storefront release, backend, database migration, Shopify app version, activated rule/pixel/workflow, native binary. Never reuse client credentials or production configuration in the template.

No host deployment, app installation, native signing, or merchant activation occurred while building this vault.

## Related notes

[[09-Playbooks/Launch a Client Store]] · [[08-Operations/Verification Matrix]] · [[01-Repository/Consistency Register]]

## Official sources

- [hydrogen-deploy](https://shopify.dev/docs/storefronts/hydrogen/deploy) · [[90-Sources/hydrogen-deploy]]
- [hydrogen-oxygen](https://shopify.dev/docs/storefronts/hydrogen/deploy/oxygen) · [[90-Sources/hydrogen-oxygen]]
- [oxygen](https://shopify.dev/docs/storefronts/headless/hydrogen/deployments/oxygen-runtime) · [[90-Sources/oxygen]]
- [app-deploy](https://shopify.dev/docs/apps/launch/deployment) · [[90-Sources/app-deploy]]
- [app-config](https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration) · [[90-Sources/app-config]]
- [checkout-kit](https://shopify.dev/docs/storefronts/mobile/checkout-kit) · [[90-Sources/checkout-kit]]

## Repository evidence

- [apps/storefront/.env.example](../../apps/storefront/.env.example)
- [apps/admin/.env.example](../../apps/admin/.env.example)
- [apps/mobile/.env.example](../../apps/mobile/.env.example)
- [apps/agent-service/.env.example](../../apps/agent-service/.env.example)
- [apps/admin/Dockerfile](../../apps/admin/Dockerfile)
- [apps/admin/prisma/schema.prisma](../../apps/admin/prisma/schema.prisma)
- [apps/storefront/package.json](../../apps/storefront/package.json)

---
title: "Admin authentication and session storage"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "ID tokens, API access tokens, offline refresh, tenant isolation, and template helpers."
sources: ["app-auth", "session-tokens", "access-tokens", "app-router", "scopes"]
repo_paths: ["apps/admin/app/shopify.server.ts", "apps/admin/app/db.server.ts", "apps/admin/prisma/schema.prisma", "apps/admin/app/routes/auth.$.tsx", "apps/admin/app/routes/webhooks.app.uninstalled.tsx"]
tags: ["shopify", "admin"]
api_versions: ["v4"]
---

# Admin authentication and session storage

## Token roles

An embedded App Bridge **ID token** (formerly session token) proves the authenticated Shopify user/request. It is a short-lived JWT, not the Admin API access credential. An **access token** grants API access within scopes. Offline tokens support background work beyond a current merchant session; online access additionally relates to user context/permissions. Do not infer token lifetime or availability from old tutorials.

The current docs describe expiring/refreshable offline tokens and migration deadlines for older public apps. This template enables `future.expiringOfflineAccessTokens`. Preserve the adapter/session-storage behavior and inspect the installed version before writing custom refresh code. Never copy dates or migration assumptions into code without a live check.

## Local implementation

`shopify.server.ts` loads the Node adapter, configures API key/secret, `October26`, app URL, scopes, `/auth`, Prisma storage, and App Store distribution. It exports `authenticate`, `login`, `unauthenticated`, webhook registration, and session storage. `prisma/schema.prisma` includes access and refresh token fields and currently uses a literal SQLite file URL.

Prefer `authenticate.admin` in protected server routes and `authenticate.webhook` for deliveries. Do not use `unauthenticated` merely to bypass missing auth; any background/offline use needs a previously verified installation and tenant-scoped session lookup. A body/query shop domain is not enough.

## Persistence and lifecycle

Prisma sessions contain secrets and some merchant identity fields. Restrict DB access, encryption/backup handling, logs, and retention. Production needs durable storage and tested provider/schema migrations; adding `DATABASE_URL` to an environment file will not override a hardcoded SQLite provider/URL automatically.

On scope changes, follow the managed grant/install flow and test existing installations. Uninstall invalidates installation use and must clean up relevant session/app data according to policy. Jobs should refuse to run for an uninstalled shop or revoked scope. Handle expiration/revocation without leaking credential details in UI.

## Verification

Test embedded initial load, missing/invalid ID token, wrong shop/audience, expired/revoked access, refresh concurrency, scope update, reinstall, and uninstall. Validate two installations cannot share credentials or records. Keep the auth route, boundary headers, webhook helpers, and generated session schema compatible with the template.

## Related notes

[[02-Architecture/Identity and Trust Boundaries]] · [[08-Operations/Privacy and Data Lifecycle]] · [[04-Admin/Events and Webhooks]]

## Official sources

- [app-auth](https://shopify.dev/docs/apps/build/authentication-authorization) · [[90-Sources/app-auth]]
- [session-tokens](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens) · [[90-Sources/session-tokens]]
- [access-tokens](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens) · [[90-Sources/access-tokens]]
- [app-router](https://shopify.dev/docs/api/shopify-app-react-router) · [[90-Sources/app-router]]
- [scopes](https://shopify.dev/docs/api/usage/access-scopes) · [[90-Sources/scopes]]

## Repository evidence

- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/app/db.server.ts](../../apps/admin/app/db.server.ts)
- [apps/admin/prisma/schema.prisma](../../apps/admin/prisma/schema.prisma)
- [apps/admin/app/routes/auth.$.tsx](../../apps/admin/app/routes/auth.$.tsx)
- [apps/admin/app/routes/webhooks.app.uninstalled.tsx](../../apps/admin/app/routes/webhooks.app.uninstalled.tsx)

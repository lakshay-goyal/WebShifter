---
title: "Playbook — build an admin feature"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "Authenticate every operation, use exact Admin schemas, and complete merchant-side setup."
sources: ["app-router", "admin-api", "app-auth", "app-config", "app-deploy"]
repo_paths: ["apps/admin/AGENTS.md", "apps/admin/app/routes/app.tsx", "apps/admin/app/shopify.server.ts", "apps/admin/package.json"]
tags: ["shopify", "playbooks"]
api_versions: ["2026-10", "v4"]
---

# Playbook — build an admin feature

## Scope and design

Read root/admin instructions and [[04-Admin/Embedded App and App Bridge]]. Record merchant outcome, distribution/plan eligibility, scopes/protected data, exact API version, resource ownership, activation, and acceptance cases. Inspect an existing route and preserve layout/auth/error/header helpers.

## Implementation

Create the route under the embedded app layout conventions. Authenticate protected loaders/actions through `authenticate.admin`, derive tenant from the result, validate resource/input, and call the returned client. Use GraphQL variables, exact documented fields/input, and generated operation types where appropriate.

Handle transport, GraphQL errors, userErrors, missing results, scope denial, and stale state explicitly. Use supported idempotency/compare-and-set for operations that need it. Require authorized approval for sensitive writes. Never put Admin access tokens into browser state or permit a posted `shop` to select credentials.

For settings, define a versioned storage schema, defaults, validation, migration, and safe rollback. Decide whether the data belongs in Shopify metafields/metaobjects or tenant-scoped app storage. For an external side effect, persist durable work and use idempotent jobs; do not make the UI request coordinate several systems without recovery.

## Activation

If scopes changed, complete the supported grant/install flow. If the feature configures a Function/pixel/Flow/extension, also create/enable/place its Shopify resource. If it adds a background connector, configure hosting, queue, credentials, retention, and observability. A success toast should reflect actual persisted state.

## Validation

Run admin typecheck/build and extension build when relevant. Test installed embedded behavior, empty state, invalid input, missing permissions, cross-shop denial, duplicate write, external failure, uninstall, and rollback. Observe actual Shopify resources. Update the wiki's current-state and activation notes when complete.

## Related notes

[[04-Admin/GraphQL Admin API]] · [[04-Admin/Metafields and Metaobjects]] · [[05-Extensions/Function Activation]] · [[08-Operations/Verification Matrix]]

## Official sources

- [app-router](https://shopify.dev/docs/api/shopify-app-react-router) · [[90-Sources/app-router]]
- [admin-api](https://shopify.dev/docs/api/admin-graphql/2026-10) · [[90-Sources/admin-api]]
- [app-auth](https://shopify.dev/docs/apps/build/authentication-authorization) · [[90-Sources/app-auth]]
- [app-config](https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration) · [[90-Sources/app-config]]
- [app-deploy](https://shopify.dev/docs/apps/launch/deployment) · [[90-Sources/app-deploy]]

## Repository evidence

- [apps/admin/AGENTS.md](../../apps/admin/AGENTS.md)
- [apps/admin/app/routes/app.tsx](../../apps/admin/app/routes/app.tsx)
- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/package.json](../../apps/admin/package.json)

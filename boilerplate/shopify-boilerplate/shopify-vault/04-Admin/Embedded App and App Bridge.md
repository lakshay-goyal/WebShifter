---
title: "Embedded admin app and App Bridge"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Preserve template layout/auth boundaries while building merchant-facing features."
sources: ["app-router", "app-home", "app-bridge", "polaris", "admin-api", "app-deploy"]
repo_paths: ["apps/admin/app/routes/app.tsx", "apps/admin/app/routes/app._index.tsx", "apps/admin/app/shopify.server.ts", "apps/admin/package.json"]
tags: ["shopify", "admin"]
api_versions: ["2026-10", "v2.0", "v4"]
---

# Embedded admin app and App Bridge

`apps/admin` uses the Shopify React Router app adapter, App Bridge, Polaris web components, and Prisma sessions. `app/routes/app.tsx` authenticates the embedded layout, passes the public API key to `AppProvider`, renders app navigation, and preserves `boundary.error` / `boundary.headers`. Keep those template helpers intact.

## Add a feature

Place an embedded route beneath the existing app layout using the template's route conventions. Authenticate each protected loader/action with `authenticate.admin(request)`; layout authentication is not a substitute for validating the server operation. Use the returned authorized client/session, validate input, check ownership/scopes, and inspect mutation errors before reporting success.

Use current Polaris App Home components and App Bridge interactions for merchant UI. The repo's `s-*` components are different from storefront Tailwind components and from each extension surface's supported component set. Avoid adding legacy Polaris React patterns without checking the chosen installed contract.

## Direct API nuance

Shopify supports managed Direct API access in eligible embedded surfaces. This can let the supported environment authenticate Admin GraphQL requests without exposing a raw Admin token to your code. It does **not** permit putting Admin/private credentials into arbitrary storefront/native/browser bundles. For this template's existing backend actions, keep using its authenticated server client unless a scoped design intentionally adopts the documented Direct API capability.

## UX and errors

Maintain embedded navigation, redirects, loading state, form validation, empty states, permissions, and safe error boundaries. A 200 GraphQL response can still contain errors/userErrors. A saved configuration message should reflect the actual returned resource, not optimistic client state. Disable destructive or consequential actions while pending and require appropriate authorized approval.

## Deployment distinction

`shopify app deploy` releases app configuration/extensions; it does not host the Node web application or provision the production database. A merchant link can point at an unreachable backend if these lifecycles are confused. Verify installation, app URL, OAuth redirects, embedded load, backend reachability, database migrations, and target placement separately.

## Related notes

[[04-Admin/Authentication and Sessions]] · [[04-Admin/GraphQL Admin API]] · [[08-Operations/Environments and Deployment]]

## Official sources

- [app-router](https://shopify.dev/docs/api/shopify-app-react-router) · [[90-Sources/app-router]]
- [app-home](https://shopify.dev/docs/apps/build/app-home) · [[90-Sources/app-home]]
- [app-bridge](https://shopify.dev/docs/api/app-bridge-library) · [[90-Sources/app-bridge]]
- [polaris](https://shopify.dev/docs/api/polaris) · [[90-Sources/polaris]]
- [admin-api](https://shopify.dev/docs/api/admin-graphql/2026-10) · [[90-Sources/admin-api]]
- [app-deploy](https://shopify.dev/docs/apps/launch/deployment) · [[90-Sources/app-deploy]]

## Repository evidence

- [apps/admin/app/routes/app.tsx](../../apps/admin/app/routes/app.tsx)
- [apps/admin/app/routes/app._index.tsx](../../apps/admin/app/routes/app._index.tsx)
- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/package.json](../../apps/admin/package.json)

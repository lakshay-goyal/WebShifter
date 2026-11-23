---
title: "Storefront request lifecycle"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Trace request context, platform handlers, loaders, session commits, redirects, and response headers."
sources: ["hydrogen-handlers", "hydrogen-data", "hydrogen-account"]
repo_paths: ["apps/storefront/server.ts", "apps/storefront/app/root.tsx", "apps/storefront/app/routes/catchall.tsx", "apps/storefront/app/lib/route-templates.ts"]
tags: ["shopify", "storefront"]
api_versions: []
---

# Storefront request lifecycle

## Current path

1. `server.ts` receives a Web `Request`, normalizes TLS proxy origin where needed, rejects invalid GET/HEAD bodies, and normalizes duplicate slashes.
2. It opens the platform cache, creates a fresh `RouterContextProvider`, binds `env` and `waitUntil`, and runs React Router.
3. Root middleware creates one request Storefront client/context, resolves optional customer-account support, and chooses its per-request writable session manager or an ephemeral manager.
4. `handleShopifyRoutes` receives that same context/client, session manager, route templates, and cart/search/account handlers. It may return a platform response before page routing.
5. Middleware stores request-scoped clients in context. Root loader fetches cart and shop layout concurrently; child loaders use the context.
6. After page routing, middleware appends session commit headers. A 404 can resolve through Shopify's URL redirects.
7. `requestContext.applyResponseHeaders` adds Shopify cookie/cache-safety headers to ordinary responses.

## Invariants for changes

Do not create a second buyer client inside each component/loader. Do not lift the buyer request/client/session manager to module scope. Keep OAuth/cart/checkout/proxy handlers reachable even if no React page matches them. Preserve the order of session headers and Shopify response headers; losing multiple `Set-Cookie` values can break account refresh or cart continuity.

The early handler response and redirect branches deserve separate verification because they return before the final generic response path. Follow the SDK's handler contract rather than blindly appending headers twice. Test page responses, cart JSON/form responses, account login/authorize/logout, checkout handoff, and a configured Shopify redirect.

## Origin and proxy trust

OAuth needs the public HTTPS origin. The existing code honors `x-forwarded-proto: https` when normalizing an HTTP request. Each deployment must define which proxy may set that header and which host/IP headers are trusted. Do not permit arbitrary client headers to determine an OAuth origin or buyer IP on a custom host.

## Failure behavior

Missing route resources should produce a real 404. Upstream transport/schema failures deserve an error response, not a fabricated empty collection. Avoid swallowing redirects thrown by authentication helpers. Preserve a safe error boundary without leaking tokens, stack traces in production, or raw GraphQL payloads.

Run the storefront typecheck and production build after middleware changes, then manually verify cookie persistence, redirects, login, cart, analytics continuity, and cross-buyer isolation on a real store.

## Related notes

[[02-Architecture/Identity and Trust Boundaries]] · [[03-Storefront/Customer Accounts]] · [[08-Operations/Verification Matrix]]

## Official sources

- [hydrogen-handlers](https://shopify.dev/docs/storefronts/hydrogen/request-handlers) · [[90-Sources/hydrogen-handlers]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]

## Repository evidence

- [apps/storefront/server.ts](../../apps/storefront/server.ts)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [apps/storefront/app/routes/catchall.tsx](../../apps/storefront/app/routes/catchall.tsx)
- [apps/storefront/app/lib/route-templates.ts](../../apps/storefront/app/lib/route-templates.ts)

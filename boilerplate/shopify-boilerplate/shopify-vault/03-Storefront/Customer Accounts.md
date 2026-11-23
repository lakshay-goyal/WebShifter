---
title: "Customer Account authentication and cart identity"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Preserve OAuth/session helpers and explicitly wire signed-in identity to carts."
sources: ["hydrogen-account", "customer-api", "customer-headless", "storefront-buyer"]
repo_paths: ["apps/storefront/app/lib/customer-account.ts", "apps/storefront/app/lib/session.ts", "apps/storefront/app/routes/account.tsx", "apps/storefront/app/lib/cart-handlers.ts", "apps/storefront/app/root.tsx"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Customer Account authentication and cart identity

## Existing behavior

`createRequestCustomerAccount` returns nothing in mock mode, without shop ID/client ID/session secret, or for a non-HTTPS public origin. Account UI must handle that unavailable state. When configured, it shares a `createCustomerSession` coordinator keyed by shop/client ID, creates handlers, and builds a new Customer Account client plus writable session manager for the request.

`lib/session.ts` stores values in a signed, HttpOnly, Secure, SameSite=Lax `__Host-session` cookie with path `/`. It is signed **not encrypted**. Its contents must not be treated as unreadable to the cookie holder. For production, consider opaque server-side session storage while retaining the SDK contract and secure flags.

## OAuth and lifecycle

The official handlers own login, authorization callback, refresh, and same-origin POST logout. They sanitize return destinations and manage sensitive cache/session behavior. Preserve these helpers rather than implementing ad hoc URL/token logic. Refresh requires a writable session manager; session changes must be committed into the actual response.

The account route gets or refreshes the access token then queries a paginated order list. Account data is private and belongs to the signed-in customer; keep it out of shared caches, page metadata, client logs, and analytics.

## Important gap: cart synchronization

The current `createCartServerHandlers()` is constructed independently, without `customerSession`. Official guidance creates cart and account handler groups using the **same** customer-session coordinator and passes the cart handlers to the account handlers. This synchronizes identity on login/logout/new carts. Do not claim the current account implementation already provides authenticated checkout.

Sharing the coordinator is supported to coalesce concurrent refreshes; sharing a buyer's session manager, tokens, request headers, or client across requests is not. A generic “move every object to request scope” refactor would ignore this distinction.

## Verification

Configure a real Customer Account client and exact HTTPS callback/logout URLs. Test login, invalid state/callback, refresh, revoked/expired session, safe return path, same-origin POST logout, private/no-store account response, parallel refresh, two customers, and cart identity transitions. Verify a real checkout recognizes the correct buyer and never retains another buyer's identity.

## Related notes

[[02-Architecture/Identity and Trust Boundaries]] · [[03-Storefront/Cart and Checkout]] · [[08-Operations/Security]]

## Official sources

- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
- [customer-api](https://shopify.dev/docs/api/customer/2026-10) · [[90-Sources/customer-api]]
- [customer-headless](https://shopify.dev/docs/storefronts/headless/building-with-the-customer-account-api) · [[90-Sources/customer-headless]]
- [storefront-buyer](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartBuyerIdentityUpdate) · [[90-Sources/storefront-buyer]]

## Repository evidence

- [apps/storefront/app/lib/customer-account.ts](../../apps/storefront/app/lib/customer-account.ts)
- [apps/storefront/app/lib/session.ts](../../apps/storefront/app/lib/session.ts)
- [apps/storefront/app/routes/account.tsx](../../apps/storefront/app/routes/account.tsx)
- [apps/storefront/app/lib/cart-handlers.ts](../../apps/storefront/app/lib/cart-handlers.ts)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)

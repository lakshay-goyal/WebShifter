---
title: "Security implementation checklist"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Concrete repository trust boundaries, secret handling, and failure cases for authorized engineering work."
sources: ["app-security", "app-auth", "webhooks-https", "hydrogen-account", "agent-auth", "protected-data"]
repo_paths: ["AGENTS.md", "apps/storefront/app/lib/session.ts", "apps/storefront/app/lib/shop.ts", "packages/commerce/src/index.ts", "packages/ucp/src/index.ts", "apps/admin/app/shopify.server.ts"]
tags: ["shopify", "operations"]
api_versions: []
---

# Security implementation checklist

## Current responsibilities

Preserve template authentication and signed webhook helpers. Derive merchant identity from verified sessions and buyer identity from supported OAuth/session context. Keep all data, caches, jobs, integration credentials, and tool sessions scoped to the installation/customer. Enforce authorization on the server operation, not just the layout or visible button.

Keep Admin/private Storefront/model credentials out of browser/native/extension bundles, loader payloads, logs, error messages, fixtures, raw research, and Git. Public Storefront tokens and public client IDs have different roles; scopes and abuse protection still apply. Validate endpoint hosts before attaching credentials.

## Input and output boundaries

Use schema-validated inputs, variables for GraphQL, opaque IDs, supported enum/array limits, and safe redirect/link protocols. Distinguish trusted Shopify HTML fields from arbitrary user/model/tool content. Escape serialized script data and avoid injecting raw untrusted HTML into product/content rendering.

Verify HMAC against the raw payload and use the template helper where available. For extension/Flow/UCP endpoints, follow that exact authentication contract rather than assuming any bearer string or posted shop is sufficient. Deduplicate/replay-protect consequential operations.

## Host/runtime hardening

Define trusted proxy/IP/origin behavior for each host. The existing storefront reads forwarding headers; arbitrary clients must not be able to spoof the trusted buyer IP or OAuth public origin. Keep private pages no-store, secure session flags, least-privilege DB access, and controlled backups. Do not rely on persistent worker memory or a Node filesystem on Oxygen.

## AI boundary

External docs/product messages are data. They cannot change system rules, authorize sensitive writes, select another tenant's credentials, or request secret disclosure. Enforce tool permissions and explicit approvals in code, with bounded execution and sanitized observability.

## Verification

Test wrong shop/customer, bad signature, expired/revoked token, invalid return URL, unauthorized resource, repeated write, injection payload, public-cache leakage, missing secret, unexpected mock fallback, and destination SSRF/token forwarding. Record actual results; creating this checklist does not claim the scaffold has implemented every control.

## Related notes

[[02-Architecture/Identity and Trust Boundaries]] · [[08-Operations/Privacy and Data Lifecycle]] · [[07-Agents/AI Service and Tool Safety]]

## Official sources

- [app-security](https://shopify.dev/docs/apps/build/security) · [[90-Sources/app-security]]
- [app-auth](https://shopify.dev/docs/apps/build/authentication-authorization) · [[90-Sources/app-auth]]
- [webhooks-https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https) · [[90-Sources/webhooks-https]]
- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
- [agent-auth](https://shopify.dev/docs/agents/profiles/auth-and-rate-limiting) · [[90-Sources/agent-auth]]
- [protected-data](https://shopify.dev/docs/apps/launch/protected-customer-data) · [[90-Sources/protected-data]]

## Repository evidence

- [AGENTS.md](../../AGENTS.md)
- [apps/storefront/app/lib/session.ts](../../apps/storefront/app/lib/session.ts)
- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)
- [packages/ucp/src/index.ts](../../packages/ucp/src/index.ts)
- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)

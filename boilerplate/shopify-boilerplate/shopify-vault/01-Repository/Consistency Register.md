---
title: "Consistency and gap register"
type: "repository"
updated: "2026-11-11"
status: "guidance"
summary: "Observed mismatches and concrete follow-up work; findings do not imply implementation."
sources: ["hydrogen-data", "hydrogen-account", "hydrogen-analytics"]
repo_paths: ["apps/storefront/app/tokens.css", "packages/design-tokens/tokens.json", "apps/mobile/App.tsx", "apps/storefront/app/lib/shop.ts", "apps/storefront/app/lib/cart-handlers.ts", "apps/storefront/app/lib/customer-account.ts", "apps/admin/prisma/schema.prisma", "apps/admin/app/routes/webhooks.customers.data_request.tsx", "apps/admin/extensions/workflow-action/shopify.extension.toml"]
tags: ["shopify", "repository"]
api_versions: []
---

# Consistency and gap register

Keep this register current when code or documentation changes. Each entry is an inspection finding or an unresolved requirement, not a completed fix.

| ID | Evidence / issue | Consequence | Recommended resolution |
|---|---|---|---|
| C01 | User mentioned Typebot; no integration found | A wiki could invent the wrong architecture | Keep Shopify baseline; ingest a separate Typebot source only when identified |
| C02 | Historical brand discrepancy resolved in current source; current parity matches 25 roles | Initial snapshot must not be repeated as current truth | Resolved by source comparison; client published settings now override runtime brand values; test real admin propagation before delivery |
| C03 | `tokens.css` comment refers to source/example tooling absent here | Agents may run nonexistent `pnpm tokens:inline` | Treat comment as provenance; root Bun scripts are executable truth |
| C04 | Fixed US/EN, root query uses `@inContext`; product/collection/search queries omit it | Multi-market UI can show default-market commerce data | Resolve market per request, add directives and variables across commerce queries, align cart/scripts/URLs<br> **2026-11-11 update:** Persisted default country/language now controls web/native commerce queries and HTML/scripts. A buyer market selector, per-market thresholds and translation workflow remain client scope; live market/cart acceptance is still required. |
| C05 | Account helpers exist; `createCartServerHandlers()` has no `customerSession` | Login does not automatically give cart customer identity | Use one customer-session coordinator with both handler groups; test login/logout and cart identity<br> **2026-11-11 update:** Resolved in source: mutation middleware and root SSR cart reader use the account coordinator and shared sessionManager/requestContext. Installed Hydrogen regression checks customer-aware checkout URL; live login/logout/cart acceptance pending. |
| C06 | Module-cached customer session is legitimate coordination; per-request managers/clients are separate | Blanket “no module scope” advice could break refresh coordination | Preserve factory/coordinator sharing allowed by current Hydrogen docs; never share buyer tokens/headers |
| C07 | `analyticsConsent` includes country/language; current guide says consent config accepts mode/setup | Unsupported properties may be ignored; locale ownership is unclear | Check installed types, move locale to `ShopifyScripts.i18n` during an implementation task |
| C08 | Public commerce client checks HTTP/top-level GraphQL errors; route loaders often only check data | Some partial GraphQL failures may be misclassified as not-found or hidden | Define per-route policy for errors/partial data; preserve userErrors handling for mutations<br> **2026-11-11 update:** Route readers now reject upstream GraphQL errors; shared mutation helpers check userErrors and unsafe demo mutations were removed. Live provider failures remain acceptance scenarios. |
| C09 | Privacy handlers log complete payloads; product Events handler logs payload | Logs can become untracked customer data | Minimize/redact payload logs and apply privacy retention to logs/jobs/backups<br> **2026-11-11 update:** Payload serialization removed from customer/product handlers. Historic hosting logs still need operator-managed retention/deletion; no live log purge performed. |
| C10 | Session DB is SQLite in Prisma schema; `.env.example` alone cannot switch provider | Production DB instructions may be overread | Migrate schema/provider and tested migrations explicitly; use durable storage<br> **2026-11-11 update:** Concrete supported model: DATABASE_URL-backed SQLite on a durable /data volume, single replica, explicit migrations and consistent backup/new-target restore. Actual isolated container migration/recovery passed; production host recovery remains pending. |
| C11 | Mobile instructions prefer Expo Router but current app uses `App.tsx` | Navigation instruction and scaffold state differ | Do not claim Router exists; plan migration before adding routed screens |
| C12 | Checkout Kit protocol package is a local shim | Dependency repair can silently change runtime expectations | Inspect exact upstream package metadata and native binaries before removing shim |
| C13 | Flow `runtime_url` is `https://url.com/api/execute`; intent destination is `/edit/{id}` without implemented route | Deployed scaffolds cannot execute useful work | Add authenticated endpoint/destination plus error behavior before activation |
| C14 | Extension versions differ and some lack explicit version | Generic API snippets may not compile or behave | Use per-extension version/target from [[05-Extensions/Extension Inventory]] |
| C15 | AI service and UCP package are minimal shells | Documentation could overpromise agent readiness | Treat policy as unenforced until actual auth/tools/approval controls exist |
| C16 | Product metadata is generic; no dedicated sitemap/robots route found | Launch SEO is incomplete | Add product-specific SEO and indexability artifacts in a scoped feature task |
| C17 | Product cards render original image URLs without responsive source sets | Image transfer may dominate storefront cost | Measure and use Shopify transforms, responsive sizes, and priority only for LCP |
| C18 | Buyer IP falls through to forwarding headers | Non-Oxygen host could trust spoofed headers | Define trusted proxy/header policy for each host; never trust client-supplied forwarding fields |
| C19 | Built-in tokenless fallback activates when private token missing | A misconfigured production host may quietly show mock products | Explicitly verify real mode/domain and account/checkout behavior at release<br> **2026-11-11 update:** Resolved: incomplete production real-store configuration fails closed; demo mode is explicit. Negative regression passes. Real store identity/checkout still needs linked-store acceptance. |
| C20 | Admin Dockerfile uses Node22/npm ci; root uses Node24/Bun workspaces | Inherited standalone packaging is unverified for the monorepo | Design and validate the workspace-aware deployment recipe before using it<br> **2026-11-11 update:** Resolved: Node24/Bun workspace-aware non-root Docker build and isolated migration/start/recovery passed. Root checks also passed in Node24 container; actual host deployment remains pending. |
| C21 | AI example env includes AGENT_SERVICE_PORT; server hardcodes 4100 | Changing the env value has no effect | Wire configuration only during an authorized service implementation<br> **2026-11-11 update:** Resolved: agent-service validates and reads AGENT_SERVICE_PORT. Service remains a health shell, not a working AI integration. |
| C22 | Cache handle/waitUntil are passed; catalog queries have no per-query cache strategies | Current Hydrogen docs say these reads remain uncached | Add deliberate catalog policies after market and identity boundaries are correct |

Each resolution should link a code change, check result, and any activation evidence. Avoid editing application behavior as part of a documentation refresh unless the user authorized implementation.

## Related notes

[[03-Storefront/UI and Design Consistency]] · [[03-Storefront/Money and Markets]] · [[03-Storefront/Customer Accounts]] · [[08-Operations/Privacy and Data Lifecycle]]

## Official sources

- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
- [hydrogen-analytics](https://shopify.dev/docs/storefronts/hydrogen/analytics) · [[90-Sources/hydrogen-analytics]]

## Repository evidence

- [apps/storefront/app/tokens.css](../../apps/storefront/app/tokens.css)
- [packages/design-tokens/tokens.json](../../packages/design-tokens/tokens.json)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [apps/storefront/app/lib/cart-handlers.ts](../../apps/storefront/app/lib/cart-handlers.ts)
- [apps/storefront/app/lib/customer-account.ts](../../apps/storefront/app/lib/customer-account.ts)
- [apps/admin/prisma/schema.prisma](../../apps/admin/prisma/schema.prisma)
- [apps/admin/app/routes/webhooks.customers.data_request.tsx](../../apps/admin/app/routes/webhooks.customers.data_request.tsx)
- [apps/admin/extensions/workflow-action/shopify.extension.toml](../../apps/admin/extensions/workflow-action/shopify.extension.toml)

## Marketing history reconciliation — 2026-11-22

The audited missing engagement ledger and WhatsApp selection-history defect are addressed in [[01-Repository/Marketing History]]. Customer identity uses expiring account-link codes or explicit staff verification; general staff access is not implicit. Exact mailbox reading duration remains unavailable. Local fixtures do not certify live installations, scopes, approval or delivery.

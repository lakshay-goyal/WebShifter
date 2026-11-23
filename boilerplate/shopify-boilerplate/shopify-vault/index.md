---
title: "Vault index"
type: "hub"
updated: "2026-11-06"
status: "guidance"
summary: "Complete catalog of repository notes, Shopify topics, service guides, playbooks, and sources."
sources: []
repo_paths: []
tags: ["shopify", "index"]
api_versions: []
---

# Vault index

Read [[00-Start/Home]] for onboarding and [[00-Start/Task Router]] for task-sized reading sets. This is the complete content catalog; [[log]] records chronology. Source dossier pages provide provenance rather than duplicating topic synthesis.

## 00-Start

- [[00-Start/Home|Shopify engineering knowledge vault]] — Start here: choose a task, inspect the real template, and follow versioned Shopify sources.
- [[00-Start/Task Router|Task router]] — Small reading sets for UI, APIs, services, extensions, agents, and launch work.
- [[00-Start/Coverage and Freshness|Coverage and freshness]] — Explicit scope, evidence levels, exclusions, and refresh triggers for this documentation snapshot.
- [[00-Start/Glossary|Commerce and repository glossary]] — A shared vocabulary for agents and maintainers, linked to deeper notes.
- [[00-Start/Maintenance|Maintain the persistent wiki]] — Dependency-free ingest, query, lint, source integrity, repository drift, and update workflows.

## 01-Repository

- [[01-Repository/Template Identity|Template identity]] — The actual workspace is a Shopify agency starter; Typebot is not present in the inspected code.
- [[01-Repository/Code Map|Repository code map]] — Entry points, ownership, and shared package boundaries for targeted agent navigation.
- [[01-Repository/Shared Component Package|Shared component package]] — Reusable shadcn-style React UI, 28 patterns, art-direction recipes, repeatable landing sections and adoption boundaries.
- [[01-Repository/Commerce Core and Storefront Sections|Commerce core and storefront sections]] — Framework-free commerce rules plus parameter-driven page sections, adapters, integration points, and boundaries.
- [[01-Repository/Capability Matrix|Capability and activation matrix]] — Concrete capability inventory separates implemented behavior from scaffolds and merchant activation.
- [[01-Repository/Version Matrix|Version and compatibility matrix]] — Pinned workspace facts and independently versioned Shopify surfaces.
- [[01-Repository/Consistency Register|Consistency and gap register]] — Observed mismatches and concrete follow-up work; findings do not imply implementation.

## 02-Architecture

- [[02-Architecture/Service Map|Shopify service interaction map]] — System ownership and service composition across storefront, admin, mobile, extensions, and agents.
- [[02-Architecture/Surface Selection|Choose the correct Shopify surface]] — Decision matrix prevents UI, backend logic, authentication, and payment capabilities from being conflated.
- [[02-Architecture/Identity and Trust Boundaries|Identity and trust boundaries]] — Keep merchant, buyer, webhook, developer, and agent authorization distinct.
- [[02-Architecture/Runtime Boundaries|Runtime and package boundaries]] — Node, Oxygen, browser, extension, native, and Function runtimes have different capabilities.
- [[02-Architecture/Data Ownership|Data ownership and synchronization]] — Source-of-truth rules and safe replication across Shopify, app storage, and external services.
- [[02-Architecture/Caching and Consistency|Caching and commerce consistency]] — Cache public reads deliberately while preserving market, buyer, and mutation correctness.

## 03-Storefront

- [[03-Storefront/Hydrogen Architecture|Hydrogen 2026-10 architecture]] — Use the current core/react entry points and preserve template-owned commerce behavior.
- [[03-Storefront/Request Lifecycle|Storefront request lifecycle]] — Trace request context, platform handlers, loaders, session commits, redirects, and response headers.
- [[03-Storefront/Mock and Real Stores|Mock and real store modes]] — Understand automatic mock fallback, production environment checks, and what mock checkout cannot prove.
- [[03-Storefront/GraphQL and Error Handling|Storefront GraphQL and error handling]] — Typed documents, exact versions, market directives, and honest commerce error states.
- [[03-Storefront/UI and Design Consistency|UI and design consistency]] — Generate components that preserve this template’s semantic styling and commerce contracts.
- [[03-Storefront/Products and Variants|Product pages and variant selection]] — Preserve URL-addressable options, selected-variant state, availability, and real cart identities.
- [[03-Storefront/Collections and Search|Collections, filters, search, and pagination]] — Use Shopify filter results and URL state consistently across collection and search UIs.
- [[03-Storefront/Cart and Checkout|Cart and checkout correctness]] — Use SDK cart handlers/forms, distinguish optimistic state, and hand off authoritative checkout.
- [[03-Storefront/Customer Accounts|Customer Account authentication and cart identity]] — Preserve OAuth/session helpers and explicitly wire signed-in identity to carts.
- [[03-Storefront/Money and Markets|Money, localization, and Markets]] — Resolve one market per request and use Shopify-returned prices across browsing and checkout.
- [[03-Storefront/Analytics and Consent|Storefront analytics and consent]] — Coordinate ShopifyScripts, identity, confirmed commerce events, privacy, and pixel destinations.
- [[03-Storefront/Media and Performance|Media and storefront performance]] — Improve real image transfer and rendering costs without weakening commerce correctness.
- [[03-Storefront/Content and Navigation|Content, menus, and custom merchandising]] — Use Shopify content models and existing shop normalization instead of hardcoded client identity.
- [[03-Storefront/SEO and Discoverability|SEO, structured data, and discoverability]] — Make headless storefront indexing explicit and keep commerce metadata accurate.
- [[03-Storefront/Accessibility|Accessible commerce UI]] — Preserve keyboard, focus, semantic state, progressive forms, and reduced motion.
- [[03-Storefront/Mobile and Checkout Kit|Mobile storefront and Checkout Kit v4]] — Native Storefront cart creation, Checkout Kit lifecycle, OAuth gaps, and build constraints.
- [[03-Storefront/Themes and Web Components|Themes, Liquid, Ajax, and Storefront Web Components]] — Adjacent Shopify storefront options and their limited role in this Hydrogen-first template.

## 04-Admin

- [[04-Admin/Embedded App and App Bridge|Embedded admin app and App Bridge]] — Preserve template layout/auth boundaries while building merchant-facing features.
- [[04-Admin/Authentication and Sessions|Admin authentication and session storage]] — ID tokens, API access tokens, offline refresh, tenant isolation, and template helpers.
- [[04-Admin/GraphQL Admin API|GraphQL Admin API integration]] — Server-authenticated merchant operations, exact schemas, error layers, and controlled writes.
- [[04-Admin/Rate Limits and Bulk Operations|Rate limits, pagination, and bulk operations]] — Design per-shop throughput with query cost, cursors, backoff, and durable import/export jobs.
- [[04-Admin/Events and Webhooks|Events, webhooks, and durable processing]] — Use the right subscription contract and build verified, deduplicated, recoverable delivery handling.
- [[04-Admin/Metafields and Metaobjects|Metafields and metaobjects]] — Model typed custom commerce data with deliberate ownership, access, and storefront contracts.
- [[04-Admin/App Billing and Distribution|App billing and distribution]] — Separate merchant app charges from buyer checkout and verify entitlement lifecycles.

## 05-Extensions

- [[05-Extensions/Extension Inventory|Local extension inventory]] — Exact targets, API versions, current scaffolds, and activation routes for all fourteen extensions.
- [[05-Extensions/Extension Lifecycle|Extension lifecycle and eligibility]] — Choose the target, implement its contract, deploy a version, and complete merchant activation.
- [[05-Extensions/UI Extension Surfaces|Admin, checkout, account, and POS UI extensions]] — Use each target’s supported UI, APIs, capabilities, authentication, and activation path.
- [[05-Extensions/Functions Architecture|Shopify Functions architecture]] — Target input/output schemas, bounded Wasm execution, configuration, and testing.
- [[05-Extensions/Discount Function|Discount Function rules]] — Coordinate line/order/shipping discount classes, combinations, configuration, and activation.
- [[05-Extensions/Delivery and Payment Functions|Delivery and payment customizations]] — Transform supported options without pretending to calculate shipping rates or process payments.
- [[05-Extensions/Cart Validation Function|Cart and checkout validation]] — Enforce supported server-side rules with precise field errors and safe scope assumptions.
- [[05-Extensions/Function Activation|Activate Function-backed resources]] — Deploying Wasm and creating enabled Shopify commerce resources are separate required steps.
- [[05-Extensions/Flow|Shopify Flow triggers and actions]] — Implement signed idempotent action endpoints and merchant-enabled workflows.
- [[05-Extensions/Web Pixels|Web pixels and customer events]] — Strict sandbox runtime, consent, scopes, pixel instance creation, and event deduplication.
- [[05-Extensions/Post Purchase|Post-purchase offers]] — Treat the post-purchase runtime and authorized order changes as a separate lifecycle.

## 06-Commerce

- [[06-Commerce/Service Selection|Merchant service selection]] — Choose services by business requirements and integration cost; the starter does not activate them.
- [[06-Commerce/Catalog and Inventory|Catalog, publication, and inventory]] — Distinguish products, variants, channel availability, stock locations, and concurrent inventory writes.
- [[06-Commerce/Orders Fulfillment and Returns|Orders, fulfillment, and returns]] — Treat order, payment, fulfillment, return, and refund lifecycles as related but distinct.
- [[06-Commerce/Payments and Refunds|Payments, refunds, and approval]] — Separate hosted buyer checkout, payment customization, restricted provider APIs, and merchant financial actions.
- [[06-Commerce/Shipping Tax and Duties|Shipping, tax, and duties]] — Merchant configuration and authoritative checkout calculations must agree with storefront messaging.
- [[06-Commerce/Discounts and Pricing|Discounts and authoritative pricing]] — Keep product prices, compare-at messaging, discounts, catalogs, and final allocations consistent.
- [[06-Commerce/Markets and B2B|Markets and B2B commerce]] — Link merchant segmentation/catalogs with authenticated buyer context and localized storefront behavior.
- [[06-Commerce/Subscriptions and Bundles|Subscriptions, selling plans, and bundles]] — Model recurring contracts and bundle component inventory rather than adding cosmetic purchase options.
- [[06-Commerce/Marketing CRM and Loyalty|Marketing, CRM, loyalty, reviews, and support]] — Compose client-selected services around consent, identity, events, and privacy lifecycle.
- [[06-Commerce/POS and Sales Channels|POS, channels, and omnichannel consistency]] — Coordinate publication, locations, staff/device authority, inventory, and channel-specific APIs.

## 07-Agents

- [[07-Agents/AI Service and Tool Safety|AI service and commerce tool safety]] — Turn the health shell into an authenticated bounded system before claiming agent capability.
- [[07-Agents/Sidekick Extensions|Sidekick data and action extensions]] — Implement read-only sandboxed data tools and real merchant intent destinations with verified authorization.
- [[07-Agents/UCP and Buyer Agents|UCP discovery, profiles, and buyer agents]] — Discovery is only the first step; negotiate capabilities and authorized catalog/cart/checkout/order tools.
- [[07-Agents/UCP Tool Contracts|UCP catalog, cart, checkout, and order contracts]] — Use negotiated schemas and distinguish protocol errors from business outcomes.
- [[07-Agents/Developer Context and MCP|Developer context, schemas, and MCP]] — Use the wiki for navigation and live Shopify tools for exact current contracts.

## 08-Operations

- [[08-Operations/Environments and Deployment|Environments and deployment]] — Ship storefront, backend, configuration/extensions, database, and native binaries through their own lifecycles.
- [[08-Operations/Verification Matrix|Verification matrix and evidence]] — Choose affected checks and explicitly distinguish local validation from real Shopify/device verification.
- [[08-Operations/Performance Plan|Repository and service performance plan]] — Prioritize measured bottlenecks in data fetching, images, cache policy, jobs, and extension execution.
- [[08-Operations/Security|Security implementation checklist]] — Concrete repository trust boundaries, secret handling, and failure cases for authorized engineering work.
- [[08-Operations/Privacy and Data Lifecycle|Privacy, protected data, and deletion]] — Make retention, access, compliance handlers, logs, jobs, and vendors part of one lifecycle.
- [[08-Operations/Observability and Recovery|Observability, failure handling, and recovery]] — Correlate requests and jobs without logging secrets; recover from stale or ambiguous commerce state.
- [[08-Operations/Troubleshooting|Troubleshooting by symptom]] — Route common failures to the right code, source, and verification boundary.

## 09-Playbooks

- [[09-Playbooks/Build a Storefront Component|Playbook — build a storefront component]] — A repeatable component workflow that preserves design, data, state, accessibility, and commerce correctness.
- [[09-Playbooks/Build an Admin Feature|Playbook — build an admin feature]] — Authenticate every operation, use exact Admin schemas, and complete merchant-side setup.
- [[09-Playbooks/Choose and Activate an Extension|Playbook — choose and activate an extension]] — Deliver code, eligibility, configuration, resource activation, and real target evidence together.
- [[09-Playbooks/Integrate an External Service|Playbook — integrate an external service]] — A durable tenant-isolated contract for ERP, CRM, warehouse, search, marketing, and automation.
- [[09-Playbooks/Build a Mobile Feature|Playbook — build a mobile feature]] — Respect Expo 58, native Checkout Kit, public credentials, and current scaffold navigation.
- [[09-Playbooks/Build an AI Commerce Feature|Playbook — build an AI commerce feature]] — Choose developer, merchant, or buyer-agent context and enforce tool authority in code.
- [[09-Playbooks/Launch a Client Store|Playbook — launch a client store]] — Create an isolated client project, activate selected services, verify commerce, and hand over evidence.

## Vault files

- [[log|Wiki activity log]] — Append-only ingestion, decisions, queries, and validation history.
- [[AGENTS|Wiki maintenance schema]] — Instructions for agents reading and maintaining this vault.
- [[README|Open this Obsidian vault]] — Open shopify-vault as an Obsidian vault or read the Markdown directly.

## templates

- [[templates/Topic Note|Template — topic note]] — Copy this schema for a new synthesized capability or concept.
- [[templates/Feature Brief|Template — feature brief]] — Define a concrete feature with dependencies, activation, checks, and evidence.
- [[templates/Decision Record|Template — decision record]] — Persist durable decisions, tradeoffs, supporting evidence, and revisit triggers.
- [[templates/Verification Record|Template — verification record]] — Record reproducible local checks and manual outcomes without secrets or invented success.

## 90-Sources

- [[90-Sources/docs-home|Shopify Dev Docs]] — Official reference for Shopify Dev Docs; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/apps-overview|Build]] — Official reference for Build; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefronts-overview|Storefronts]] — Official reference for Storefronts; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agents-overview|Agentic commerce]] — Official reference for Agentic commerce; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/api-overview|Shopify APIs, libraries, and tools]] — Official reference for Shopify APIs, libraries, and tools; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/versioning|About Shopify API versioning]] — Official reference for About Shopify API versioning; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/limits|Shopify API limits]] — Official reference for Shopify API limits; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/auth-overview|Shopify API authentication]] — Official reference for Shopify API authentication; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/scopes|Shopify API access scopes]] — Official reference for Shopify API access scopes; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/pagination|Paginating results with GraphQL]] — Official reference for Paginating results with GraphQL; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/search-syntax|Search query syntax]] — Official reference for Search query syntax; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/gids|Global IDs in Shopify APIs]] — Official reference for Global IDs in Shopify APIs; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/response-codes|Shopify API response status and error codes]] — Official reference for Shopify API response status and error codes; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/idempotency|Idempotent requests]] — Official reference for Idempotent requests; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/admin-api|GraphQL Admin API reference]] — Official reference for GraphQL Admin API reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-api|Storefront API reference]] — Official reference for Storefront API reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/customer-api|Customer Account API reference]] — Official reference for Customer Account API reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-overview|Hydrogen]] — Official reference for Hydrogen; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-data|Query the Storefront API]] — Official reference for Query the Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-handlers|Wire Hydrogen request handlers]] — Official reference for Wire Hydrogen request handlers; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-products|Build product pages with variant selection]] — Official reference for Build product pages with variant selection; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-collections|Build collection and search pages]] — Official reference for Build collection and search pages; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-cart|About the Hydrogen cart]] — Official reference for About the Hydrogen cart; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-drawer|Build a cart drawer]] — Official reference for Build a cart drawer; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-account|Set up customer accounts]] — Official reference for Set up customer accounts; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-markets|Support multiple markets]] — Official reference for Support multiple markets; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-analytics|Add analytics and consent]] — Official reference for Add analytics and consent; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-shoppay|Add Shop Pay buttons]] — Official reference for Add Shop Pay buttons; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-deploy|About deploying Hydrogen storefronts]] — Official reference for About deploying Hydrogen storefronts; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-migrate|Migrate from legacy Hydrogen]] — Official reference for Migrate from legacy Hydrogen; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-api|Hydrogen]] — Official reference for Hydrogen; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/headless-overview|About headless commerce]] — Official reference for About headless commerce; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/mock-shop|How to use mock.shop]] — Official reference for How to use mock.shop; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/oxygen|Oxygen runtime]] — Official reference for Oxygen runtime; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-auth|Storefront API reference]] — Official reference for Storefront API reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-cart-create|cartCreate - Storefront API]] — Official reference for cartCreate - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-cart-lines|cartLinesAdd - Storefront API]] — Official reference for cartLinesAdd - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-buyer|cartBuyerIdentityUpdate - Storefront API]] — Official reference for cartBuyerIdentityUpdate - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-product|Product - Storefront API]] — Official reference for Product - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-variant|ProductVariant - Storefront API]] — Official reference for ProductVariant - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-image|Image - Storefront API]] — Official reference for Image - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-menu|menu - Storefront API]] — Official reference for menu - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-pages|Page - Storefront API]] — Official reference for Page - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-search|search - Storefront API]] — Official reference for search - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-predictive|predictiveSearch - Storefront API]] — Official reference for predictiveSearch - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-localization|localization - Storefront API]] — Official reference for localization - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/storefront-events|Standard storefront events and actions]] — Official reference for Standard storefront events and actions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/web-components|Storefront Web Components]] — Official reference for Storefront Web Components; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/customer-privacy|Customer Privacy API]] — Official reference for Customer Privacy API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/customer-headless|Building with the Customer Account API]] — Official reference for Building with the Customer Account API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/mobile-overview|Mobile commerce]] — Official reference for Mobile commerce; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit|Embed Checkout Kit]] — Official reference for Embed Checkout Kit; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit-lifecycle|Monitor checkout lifecycle]] — Official reference for Monitor checkout lifecycle; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit-auth|Authenticate checkouts]] — Official reference for Authenticate checkouts; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit-preload|Preload checkout]] — Official reference for Preload checkout; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit-payments|Handle offsite payments]] — Official reference for Handle offsite payments; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-router|Shopify App package for React Router]] — Official reference for Shopify App package for React Router; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-auth|About app authentication]] — Official reference for About app authentication; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/session-tokens|ID tokens]] — Official reference for ID tokens; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/access-tokens|Access tokens]] — Official reference for Access tokens; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-config|App configuration]] — Official reference for App configuration; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-deploy|About deployment]] — Official reference for About deployment; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-distribution|About app distribution]] — Official reference for About app distribution; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-home|Apps in App Home]] — Official reference for Apps in App Home; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/polaris|Polaris references]] — Official reference for Polaris references; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-bridge|App Home]] — Official reference for App Home; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-security|About app security]] — Official reference for About app security; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-performance|App quality]] — Official reference for App quality; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-privacy|Privacy law compliance]] — Official reference for Privacy law compliance; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/protected-data|Work with protected customer data]] — Official reference for Work with protected customer data; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-billing|About billing for your app]] — Official reference for About billing for your app; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/app-review|App Store requirements]] — Official reference for App Store requirements; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/webhooks|About webhooks]] — Official reference for About webhooks; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/webhooks-https|Verify webhook deliveries]] — Official reference for Verify webhook deliveries; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/webhooks-best-practices|About webhooks]] — Official reference for About webhooks; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/events|About Events and webhooks]] — Official reference for About Events and webhooks; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/metafields|About metafields]] — Official reference for About metafields; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/metaobjects|About metaobjects]] — Official reference for About metaobjects; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/custom-data|Custom data]] — Official reference for Custom data; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/metafields-set|metafieldsSet - GraphQL Admin]] — Official reference for metafieldsSet - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/bulk-queries|Perform bulk operations with the GraphQL Admin API]] — Official reference for Perform bulk operations with the GraphQL Admin API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/bulk-imports|Bulk import data with the GraphQL Admin API]] — Official reference for Bulk import data with the GraphQL Admin API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/products|Products and pricing]] — Official reference for Products and pricing; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/inventory|Apps in inventory management]] — Official reference for Apps in inventory management; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/orders|Apps in orders and fulfillment]] — Official reference for Apps in orders and fulfillment; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/fulfillment|Apps in order management]] — Official reference for Apps in order management; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/markets|About Shopify Markets]] — Official reference for About Shopify Markets; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/b2b|Apps and B2B]] — Official reference for Apps and B2B; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/subscriptions|About subscriptions]] — Official reference for About subscriptions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/bundles|About product bundles]] — Official reference for About product bundles; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/discounts|About discounts]] — Official reference for About discounts; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/payments|Extensions for payments]] — Official reference for Extensions for payments; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/shipping|About delivery and shipping functions]] — Official reference for About delivery and shipping functions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/selling-plans|SellingPlan - Storefront API]] — Official reference for SellingPlan - Storefront API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/functions|About Shopify Functions]] — Official reference for About Shopify Functions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/functions-api|Function APIs]] — Official reference for Function APIs; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/function-discounts|Discount Function API]] — Official reference for Discount Function API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/function-delivery|Delivery Customization Function API]] — Official reference for Delivery Customization Function API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/function-payment|Payment Customization Function API]] — Official reference for Payment Customization Function API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/function-validation|Cart and Checkout Validation Function API]] — Official reference for Cart and Checkout Validation Function API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/activate-discount|discountAutomaticAppCreate - GraphQL Admin]] — Official reference for discountAutomaticAppCreate - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/activate-delivery|deliveryCustomizationCreate - GraphQL Admin]] — Official reference for deliveryCustomizationCreate - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/activate-payment|paymentCustomizationCreate - GraphQL Admin]] — Official reference for paymentCustomizationCreate - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/activate-validation|validationCreate - GraphQL Admin]] — Official reference for validationCreate - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/admin-extensions|Admin UI extensions]] — Official reference for Admin UI extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-extensions|Checkout UI extensions]] — Official reference for Checkout UI extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/account-extensions|Customer account UI extensions]] — Official reference for Customer account UI extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/pos-extensions|POS UI extensions]] — Official reference for POS UI extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-capabilities|Configure app extensions]] — Official reference for Configure app extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/post-purchase|Post-purchase extensions API reference]] — Official reference for Post-purchase extensions API reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/pixels|About web pixels]] — Official reference for About web pixels; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/pixel-api|Web Pixels API]] — Official reference for Web Pixels API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/pixel-create|webPixelCreate - GraphQL Admin]] — Official reference for webPixelCreate - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/flow|About Flow]] — Official reference for About Flow; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/flow-actions|About Flow actions]] — Official reference for About Flow actions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/flow-triggers|About Flow triggers]] — Official reference for About Flow triggers; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/flow-auth|Create Flow action endpoints]] — Official reference for Create Flow action endpoints; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/sidekick|Sidekick app extensions]] — Official reference for Sidekick app extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/ai-overview|AI and agents]] — Official reference for AI and agents; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/ai-toolkit|Shopify AI Toolkit]] — Official reference for Shopify AI Toolkit; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-profile|Agent profiles and UCP negotiation]] — Official reference for Agent profiles and UCP negotiation; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-auth|Auth and rate limiting]] — Official reference for Auth and rate limiting; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-global-catalog|Global Catalog MCP]] — Official reference for Global Catalog MCP; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-storefront-catalog|Storefront Catalog MCP]] — Official reference for Storefront Catalog MCP; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-cart|Cart MCP server]] — Official reference for Cart MCP server; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-checkout|Checkout MCP server]] — Official reference for Checkout MCP server; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-orders|Order MCP server]] — Official reference for Order MCP server; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-order-webhooks|Order webhooks]] — Official reference for Order webhooks; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/agent-quickstart|Quickstart]] — Official reference for Quickstart; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/themes|Themes]] — Official reference for Themes; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/theme-architecture|Theme architecture]] — Official reference for Theme architecture; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/theme-extensions|About theme app extensions]] — Official reference for About theme app extensions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/liquid|Liquid reference]] — Official reference for Liquid reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/ajax-api|About the Shopify Ajax API]] — Official reference for About the Shopify Ajax API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/shopify-cli|Shopify CLI]] — Official reference for Shopify CLI; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-cache|Cache Storefront API queries]] — Official reference for Cache Storefront API queries; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-types|Type and validate Storefront API queries]] — Official reference for Type and validate Storefront API queries; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-oxygen|Deploy to Oxygen]] — Official reference for Deploy to Oxygen; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/hydrogen-production|Check your storefront before launch]] — Official reference for Check your storefront before launch; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/admin-rate-limits|GraphQL Admin API rate limits]] — Official reference for GraphQL Admin API rate limits; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/webhook-delivery|Webhooks delivery structure]] — Official reference for Webhooks delivery structure; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/webhook-filtering|Filter webhook deliveries]] — Official reference for Filter webhook deliveries; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/events-guide|Create an Events subscription]] — Official reference for Create an Events subscription; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/sidekick-data-guide|Use extensions to surface app data]] — Official reference for Use extensions to surface app data; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/sidekick-actions-guide|Use extensions to surface app actions]] — Official reference for Use extensions to surface app actions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/extension-performance|Optimize bundle size]] — Official reference for Optimize bundle size; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/functions-network|About network access for Shopify Functions]] — Official reference for About network access for Shopify Functions; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit-upgrade|Upgrade from Checkout Sheet Kit]] — Official reference for Upgrade from Checkout Sheet Kit; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/checkout-kit-privacy|Privacy compliance]] — Official reference for Privacy compliance; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/refund-create|refundCreate - GraphQL Admin]] — Official reference for refundCreate - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/inventory-set|inventorySetQuantities - GraphQL Admin]] — Official reference for inventorySetQuantities - GraphQL Admin; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/cart-transform|Cart Transform Function API]] — Official reference for Cart Transform Function API; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/payment-apps|Payments Apps API reference]] — Official reference for Payments Apps API reference; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/shopifyql|ShopifyQL]] — Official reference for ShopifyQL; consult linked topic notes for repository-specific synthesis.
- [[90-Sources/Source Registry|Official source registry]] — Catalog of captured official documentation, review scope, exact versions, redirects, and immutable local snapshots.

## Related notes

[[log]] · [[00-Start/Home]]

- [[01-Repository/Client Harness]] — version 2 slice history, current acceptance, reviewed exports and source catalogs.

- [[01-Repository/Client Harness]] — v2.1 client-specific audience/design/parameter contracts and evidence gates; audit at `docs/architecture/design-system-audit.md`.

- [[01-Repository/Client Harness]] — v2.2 moodboard path/hash coverage, expressive-library recipes and early human visual approval gates.

- [[01-Repository/Client Harness]] — v2.3 three-input compilation, reusable guidelines, asset dependencies and prototype/launch readiness gates.

- [[01-Repository/Client Harness]] — v2.5 source-to-screen coverage, client-specific preflight, route/state contracts and measured independent output acceptance.

- [[01-Repository/Email Automation Runtime]] — client-owned email content/design/sequence editor, published runtime, supported profile and activation.

- [[01-Repository/WhatsApp Support Runtime]] — client-owned WhatsApp connection, editable graph, versioned runtime and support history.

- [[01-Repository/Marketing History]] — customer histories, provider events, reports, consented campaigns and staff permissions.

## Repository navigation — 2026-11-22

[[01-Repository/Code Navigation and Naming]] explains the feature folders, current source names and newcomer reading order.

- [[01-Repository/WhatsApp Agent Premium Integration]] — managed Premium dashboard, evidence feed and activation boundaries.

- [[01-Repository/Email Agent Premium Bridge]] — optional hosted-agent dashboard, source feed, managed campaigns, recurring reports and privacy bridge.

- [[01-Repository/Pinterest Agent Integrations]] — optional normal/premium plugins, native catalog evidence, exact approvals and Python API activation.

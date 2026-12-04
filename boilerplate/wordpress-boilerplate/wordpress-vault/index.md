---
title: "WordPress vault index"
type: "hub"
updated: "2026-11-11"
status: "guidance"
summary: "Complete content catalog for the compiled knowledge vault."
sources: []
repo_paths: []
tags: ["wordpress", "index"]
api_versions: []
---

# WordPress vault index

Read [[00-Start/Home]] and [[00-Start/Task Router]] first. This catalog lists every compiled note with its purpose. Use [[log]] for chronology, [[90-Sources/Source Registry]] for evidence, and [[AGENTS]] for maintenance.

## 00-Start

- [[00-Start/Coverage and Freshness]] — Explicitly state what was researched, what is deferred, and when context must be revalidated.
- [[00-Start/Glossary]] — Resolve terms that otherwise mix platform, editor, service, runtime, and integration concepts.
- [[00-Start/Home]] — Start with the task, repository boundaries, and the evidence for the selected services.
- [[00-Start/Maintenance]] — Use the same ingest/query/lint loop as the Shopify vault, with WordPress-specific evidence.
- [[00-Start/Task Router]] — Read a small task-specific set before editing the owning source.

## 01-Repository

- [[01-Repository/Component Reuse Audit]] — Variant gaps closed, client tuning workflow and bounded rendering verification.
- [[01-Repository/Capability Matrix]] — Separate catalogue, composition, runtime enablement, dependencies, and verification.
- [[01-Repository/Code Map]] — Locate authoritative configuration, behavior, presentation, infrastructure, and generated output.
- [[01-Repository/Composition and Settings]] — Keep client selection, typed settings, runtime environment reads, and generated output consistent.
- [[01-Repository/Consistency Register]] — Concrete observed mismatches, risks to verify, and implementation follow-ups.
- [[01-Repository/Editor Block Inventory]] — Locate exact metadata, editor scripts, render files, and existing attributes.
- [[01-Repository/Hook Inventory]] — Literal action/filter registrations across all module entry files, with source locations.
- [[01-Repository/REST Inventory]] — Static route registrations with method/permission references and runtime caveats.
- [[01-Repository/Settings Inventory]] — All typed setting keys and consuming modules, with links to complete contracts.
- [[01-Repository/Template Identity]] — This repository is a native WordPress service-block starter; Shopify supplies the wiki pattern.
- [[01-Repository/Verification Record]] — Record actual checks for this documentation addition and explicitly bound their meaning.
- [[01-Repository/Version Matrix]] — Separate declared constraints, locked artifacts, runtime observations, and moving documentation.

## 02-Architecture

- [[02-Architecture/Caching and Consistency]] — Treat cache keys, privacy, invalidation, and scheduler reliability as one design.
- [[02-Architecture/Content Models and Queries]] — Model content first, then bound queries and preserve WordPress visibility rules.
- [[02-Architecture/Data Ownership]] — Choose a WordPress data API according to lifecycle, query needs, and privacy.
- [[02-Architecture/HTTP and Background Work]] — Keep remote service latency off interactive requests and make failures observable.
- [[02-Architecture/Identity and Permissions]] — Separate authentication, object authorization, CSRF protection, public submission controls, and browser policy.
- [[02-Architecture/Options Metadata and Settings]] — Keep deployment settings separate from mutable application state and editor metadata.
- [[02-Architecture/Runtime and Hooks]] — Understand load order before attaching callbacks or relying on plugin state.
- [[02-Architecture/Service Map]] — Follow dependency chains from UI to service, storage, background work, and external systems.

## 03-Theme

- [[03-Theme/Accessibility]] — Make keyboard, semantics, feedback, and motion behavior part of every UI acceptance criterion.
- [[03-Theme/Assets and Progressive Enhancement]] — Load scripts/styles through WordPress and preserve dependency, cache, and consent contracts.
- [[03-Theme/Media and Responsive Images]] — Balance visual quality, responsive delivery, editor usability, and storage cost.
- [[03-Theme/Patterns and Editor Curation]] — Use patterns for reusable layouts and choose locking according to editorial needs.
- [[03-Theme/Publishing Navigation and SEO]] — Preserve content workflow and one owner for metadata, canonical URLs, and navigation.
- [[03-Theme/Templates Parts and Hierarchy]] — Change the template that owns the query while respecting saved Site Editor overrides.
- [[03-Theme/Tokens and Theme JSON]] — Keep semantic slugs stable while applying generated settings and testing editor overrides.
- [[03-Theme/UI and Design Consistency]] — Generate UI from the existing theme and token contract before introducing a new visual system.

## 04-Blocks

- [[04-Blocks/Block Architecture]] — Distinguish business modules from Gutenberg block types and choose the smallest correct primitive.
- [[04-Blocks/Composition Context and Variations]] — Use native composition and editor curation without confusing convenience with authorization.
- [[04-Blocks/Interactivity and Bindings]] — Use modern core APIs when their contract fits; their presence in docs does not imply local implementation.
- [[04-Blocks/Metadata Attributes and Supports]] — Keep saved data, editor controls, and PHP output aligned through block.json.
- [[04-Blocks/Rendering and Migrations]] — Choose dynamic/static rendering and protect existing content when block contracts change.
- [[04-Blocks/cta]] — A focused closing call to action with a heading, short body and one button.
- [[04-Blocks/feature-grid]] — A responsive grid of features with an optional heading, introduction and icon text.
- [[04-Blocks/hero]] — A large headline, supporting copy and up to two calls to action.

## 05-Services

- [[05-Services/accessibility]] — Adds a skip link, visible focus styles, reduced-motion and touch-target CSS, language attributes and optional external-link indicators.
- [[05-Services/admin-ux]] — Client-branded wp-admin polish: dashboard cleanup, login styling, footer text, menu order, update-nag suppression and admin color scheme.
- [[05-Services/ai-abilities]] — Typed, permissioned site/content/search abilities for the WordPress Abilities API, with a guarded REST fallback for older WordPress versions.
- [[05-Services/analytics]] — Consent-aware GA4, Google Tag Manager, Plausible or custom analytics injection with a small window.agencyTrack() event helper.
- [[05-Services/backups]] — Configuration-only backup policy consumed by infrastructure/scripts/backup.sh, the deployment runbook and external schedulers. Contains no PHP.
- [[05-Services/blocks]] — Three build-free dynamic Gutenberg blocks (hero, feature grid, CTA) registered from block.json with server-side rendering and shared editor conventions.
- [[05-Services/cdn]] — Edge cache integration: Cloudflare/Fastly/custom purges on content changes, extra response headers and a preview cache-bypass cookie.
- [[05-Services/comments]] — Controls comment windows, pingbacks, author website fields, existing comment visibility and the comments admin menu.
- [[05-Services/commerce]] — Storefront domain layer: catalogue queries and filters, money formatting, cart and coupon mutation, wishlist, customer auth, checkout state, orders and address book, with REST routes and section adapters.
- [[05-Services/components]] — Theme-agnostic library: 84 component families with variants, PHP renderers, dynamic Gutenberg blocks, composition recipes and scoped CSS-variable stylesheets.
- [[05-Services/consent]] — Accessible cookie consent banner with category preferences, a cookie/localStorage store, a window.agencyConsent API and script deferral by category.
- [[05-Services/core]] — Foundation block: runtime helpers, a health endpoint and the read-only block inspector in wp-admin. Every composition includes it.
- [[05-Services/crm-webhooks]] — Outbound JSON webhooks for orders, users, forms and published content, with HMAC signatures, background retries and a private delivery log.
- [[05-Services/diagnostics]] — Read-only Tools diagnostics, a capability-gated REST report, debug.log tailing and Site Health tests for HTTPS, debug mode, object cache and cron.
- [[05-Services/email]] — SMTP configuration, sender filters, optional email suppression, return-path handling and a capped recipients/subject log with admin misconfiguration notices.
- [[05-Services/forms]] — Accessible contact forms with REST and no-JS submission paths, nonce and signed-token protection, rate limiting, honeypot, private submission storage and retention cleanup.
- [[05-Services/headless]] — CORS, menu and block delivery, preview links, cache tags and signed revalidation for Next.js, Expo and other decoupled front ends.
- [[05-Services/maintenance]] — Serves a branded maintenance response with administrator, IP allowlist, bypass-cookie and feed exemptions plus optional automatic expiry.
- [[05-Services/mcp]] — Defensive integration with the official WordPress MCP Adapter: discovery, status, allowlisting and auth guards without reimplementing MCP.
- [[05-Services/media]] — Controls image quality, large-image scaling, generated sizes, custom image sizes, alt-text advisories and opt-in WebP output.
- [[05-Services/multilingual]] — Lightweight locale routing, hreflang output, a language switcher shortcode and optional first-visit browser-language redirect. Not a translation engine.
- [[05-Services/performance]] — Trims WordPress front-end overhead: emoji and embed scripts, asset version queries, dashicons, jQuery Migrate, heartbeat and optional WooCommerce block CSS.
- [[05-Services/privacy]] — Gravatar opt-out, scheduled order personal-data anonymisation, form-submission retention, comment IP scrubbing and WordPress privacy exporter/eraser integration.
- [[05-Services/redirects]] — Config-driven exact, slash and opt-in regex redirects, optional 404 forwarding, a capped 404 log and a Tools screen for promoting missed paths into redirects.
- [[05-Services/search]] — Weighted title, excerpt and content relevance for front-end search, post-type and exclusion limits, short-query handling and optional admin search improvements.
- [[05-Services/security]] — Hardens WordPress defaults: XML-RPC, version disclosure, user enumeration, login brute force, security headers and optional HTTPS enforcement.
- [[05-Services/seo]] — Search metadata, canonical URLs, robots directives, Open Graph, Twitter cards, JSON-LD and robots.txt additions with automatic deferral to an active SEO plugin.
- [[05-Services/woocommerce]] — Store integration block: HPOS compatibility, lean checkout fields, cart-fragment control, currency/country defaults, COD and shipping-threshold policy.

## 06-Integrations

- [[06-Integrations/Consent Analytics and Privacy]] — Test network behavior before consent and align event collection with retention and user choices.
- [[06-Integrations/Forms Email and CRM]] — Trace one submission through authorization, validation, persistence, notification, events, and retention.
- [[06-Integrations/Headless Previews and Revalidation]] — Enable a decoupled frontend only with an explicit auth, content, cache, and failure contract.
- [[06-Integrations/Localization and Multilingual Content]] — Separate translated interface strings from translated content, routing, language tags, and caches.
- [[06-Integrations/REST Consumption and Pagination]] — Fetch bounded representations and avoid expensive N+1 requests or private-response caching.
- [[06-Integrations/REST Contracts]] — Design routes with explicit schemas, object visibility, errors, and positive/negative evidence.
- [[06-Integrations/Store API and Checkout]] — Keep public buyer APIs separate from privileged store administration and verify the chosen checkout surface.
- [[06-Integrations/Webhooks and Idempotency]] — Preserve event identity and verify raw-body signatures across retries and receiver failures.
- [[06-Integrations/WooCommerce and HPOS]] — Use supported commerce data stores and verify storage compatibility through real order flows.

## 07-Agents

- [[07-Agents/Abilities and MCP]] — Expose bounded, typed, permissioned operations through a dedicated identity.
- [[07-Agents/AI Service and Tool Safety]] — Give AI callers bounded abilities, a dedicated least-privilege identity and server-held secrets before claiming agent capability.
- [[07-Agents/Agent Context Protocol]] — Load the smallest useful reading set and file reusable results back into the wiki.

## 08-Operations

- [[08-Operations/Backups Recovery and Migration]] — Separate declared backup policy from scheduled copies and a proven recovery process.
- [[08-Operations/Cache Policy]] — Define safe cacheable representations and verify both origin and edge behavior.
- [[08-Operations/Cron Queues and Reliability]] — Prove that scheduled jobs execute and that failures become visible.
- [[08-Operations/Deployment and Versions]] — Build reproducible artifacts and test the selected composition in staging.
- [[08-Operations/Observability and Diagnostics]] — Collect useful evidence without turning logs and health endpoints into data leaks.
- [[08-Operations/Performance Plan]] — Measure user-facing paths and optimize the owning layer with explicit regression checks.
- [[08-Operations/Privacy and Data Lifecycle]] — Trace personal data across WordPress, external services, logs, and backups.
- [[08-Operations/Security and Input Boundaries]] — Validate at entry, authorize each action, escape at output, and minimize secrets/logging.
- [[08-Operations/Verification Strategy]] — Use structural checks plus the real affected user path and record what remains untested.

## 09-Playbooks

- [[09-Playbooks/Build an Agent or AI Feature]] — Pick abilities, MCP or an Agency Agents channel, then enforce authority, secrets and scheduling in WordPress code.
- [[09-Playbooks/Build a Gutenberg Block]] — Extend the build-free block service with a complete editor/storage/render contract.
- [[09-Playbooks/Build a REST Route]] — Ship the route, its access policy, schema, response, and negative tests together.
- [[09-Playbooks/Build a WordPress UI]] — Generate a theme page/component consistent with tokens, editor behavior, and service ownership.
- [[09-Playbooks/Change Commerce]] — Preserve Woo data/session rules and verify the complete purchase path.
- [[09-Playbooks/Change a Service Block]] — Implement platform behavior through the typed module contract and selected composition.
- [[09-Playbooks/Deliver a Client]] — Use isolated composition, deployment, verification, and a reconciled vault handoff.
- [[09-Playbooks/Integrate an External Service]] — Add a narrow client-aware connector with verified authentication, delivery, retries, and ownership.
- [[09-Playbooks/Investigate and Recover]] — Use a narrow incident workflow with sanitized evidence and verified recovery.
- [[09-Playbooks/Optimize a Service]] — Measure one bottleneck, change the correct layer, and preserve the critical paths.

## 90-Sources

- [[90-Sources/Documentation Domain Map]] — Route broad WordPress handbook areas to compiled notes, exact sources, or explicit deferred research.
- [[90-Sources/Source Registry]] — Catalog exact requested/resolved references and scoped research evidence.
- [[90-Sources/abilities]] — Provenance, review scope, and compiled uses for abilities.
- [[90-Sources/action-scheduler]] — Provenance, review scope, and compiled uses for action-scheduler.
- [[90-Sources/actions]] — Provenance, review scope, and compiled uses for actions.
- [[90-Sources/backups]] — Provenance, review scope, and compiled uses for backups.
- [[90-Sources/block-attributes]] — Provenance, review scope, and compiled uses for block-attributes.
- [[90-Sources/block-bindings]] — Provenance, review scope, and compiled uses for block-bindings.
- [[90-Sources/block-context]] — Provenance, review scope, and compiled uses for block-context.
- [[90-Sources/block-deprecation]] — Provenance, review scope, and compiled uses for block-deprecation.
- [[90-Sources/block-handbook]] — Provenance, review scope, and compiled uses for block-handbook.
- [[90-Sources/block-locking]] — Provenance, review scope, and compiled uses for block-locking.
- [[90-Sources/block-metadata]] — Provenance, review scope, and compiled uses for block-metadata.
- [[90-Sources/block-rendering]] — Provenance, review scope, and compiled uses for block-rendering.
- [[90-Sources/block-supports]] — Provenance, review scope, and compiled uses for block-supports.
- [[90-Sources/block-variations]] — Provenance, review scope, and compiled uses for block-variations.
- [[90-Sources/block-wrapper]] — Provenance, review scope, and compiled uses for block-wrapper.
- [[90-Sources/capabilities]] — Provenance, review scope, and compiled uses for capabilities.
- [[90-Sources/coding-standards]] — Provenance, review scope, and compiled uses for coding-standards.
- [[90-Sources/cron]] — Provenance, review scope, and compiled uses for cron.
- [[90-Sources/cron-schedule]] — Provenance, review scope, and compiled uses for cron-schedule.
- [[90-Sources/db-tables]] — Provenance, review scope, and compiled uses for db-tables.
- [[90-Sources/debugging]] — Provenance, review scope, and compiled uses for debugging.
- [[90-Sources/developer]] — Provenance, review scope, and compiled uses for developer.
- [[90-Sources/documentation]] — Provenance, review scope, and compiled uses for documentation.
- [[90-Sources/escaping]] — Provenance, review scope, and compiled uses for escaping.
- [[90-Sources/filters]] — Provenance, review scope, and compiled uses for filters.
- [[90-Sources/global-settings]] — Provenance, review scope, and compiled uses for global-settings.
- [[90-Sources/hardening]] — Provenance, review scope, and compiled uses for hardening.
- [[90-Sources/hooks]] — Provenance, review scope, and compiled uses for hooks.
- [[90-Sources/http]] — Provenance, review scope, and compiled uses for http.
- [[90-Sources/i18n]] — Provenance, review scope, and compiled uses for i18n.
- [[90-Sources/images]] — Provenance, review scope, and compiled uses for images.
- [[90-Sources/inner-blocks]] — Provenance, review scope, and compiled uses for inner-blocks.
- [[90-Sources/interactivity]] — Provenance, review scope, and compiled uses for interactivity.
- [[90-Sources/mail]] — Provenance, review scope, and compiled uses for mail.
- [[90-Sources/mcp-adapter]] — Provenance, review scope, and compiled uses for mcp-adapter.
- [[90-Sources/metadata]] — Provenance, review scope, and compiled uses for metadata.
- [[90-Sources/migration]] — Provenance, review scope, and compiled uses for migration.
- [[90-Sources/mu-plugins]] — Provenance, review scope, and compiled uses for mu-plugins.
- [[90-Sources/multisite]] — Provenance, review scope, and compiled uses for multisite.
- [[90-Sources/nonces]] — Provenance, review scope, and compiled uses for nonces.
- [[90-Sources/object-cache]] — Provenance, review scope, and compiled uses for object-cache.
- [[90-Sources/optimization]] — Provenance, review scope, and compiled uses for optimization.
- [[90-Sources/options]] — Provenance, review scope, and compiled uses for options.
- [[90-Sources/patterns]] — Provenance, review scope, and compiled uses for patterns.
- [[90-Sources/patterns-current]] — Provenance, review scope, and compiled uses for patterns-current.
- [[90-Sources/plugin-handbook]] — Provenance, review scope, and compiled uses for plugin-handbook.
- [[90-Sources/plugin-security]] — Provenance, review scope, and compiled uses for plugin-security.
- [[90-Sources/post-types]] — Provenance, review scope, and compiled uses for post-types.
- [[90-Sources/pre-get-posts]] — Provenance, review scope, and compiled uses for pre-get-posts.
- [[90-Sources/privacy]] — Provenance, review scope, and compiled uses for privacy.
- [[90-Sources/privacy-erasers]] — Provenance, review scope, and compiled uses for privacy-erasers.
- [[90-Sources/privacy-exporters]] — Provenance, review scope, and compiled uses for privacy-exporters.
- [[90-Sources/responsive-images]] — Provenance, review scope, and compiled uses for responsive-images.
- [[90-Sources/rest-auth]] — Provenance, review scope, and compiled uses for rest-auth.
- [[90-Sources/rest-global]] — Provenance, review scope, and compiled uses for rest-global.
- [[90-Sources/rest-handbook]] — Provenance, review scope, and compiled uses for rest-handbook.
- [[90-Sources/rest-pagination]] — Provenance, review scope, and compiled uses for rest-pagination.
- [[90-Sources/rest-routes]] — Provenance, review scope, and compiled uses for rest-routes.
- [[90-Sources/rest-schema]] — Provenance, review scope, and compiled uses for rest-schema.
- [[90-Sources/rewrite]] — Provenance, review scope, and compiled uses for rewrite.
- [[90-Sources/robots]] — Provenance, review scope, and compiled uses for robots.
- [[90-Sources/safe-http]] — Provenance, review scope, and compiled uses for safe-http.
- [[90-Sources/sanitization]] — Provenance, review scope, and compiled uses for sanitization.
- [[90-Sources/script-modules]] — Provenance, review scope, and compiled uses for script-modules.
- [[90-Sources/security-api]] — Provenance, review scope, and compiled uses for security-api.
- [[90-Sources/settings]] — Provenance, review scope, and compiled uses for settings.
- [[90-Sources/shortcodes]] — Provenance, review scope, and compiled uses for shortcodes.
- [[90-Sources/site-health]] — Provenance, review scope, and compiled uses for site-health.
- [[90-Sources/sitemaps]] — Provenance, review scope, and compiled uses for sitemaps.
- [[90-Sources/support-editor]] — Provenance, review scope, and compiled uses for support-editor.
- [[90-Sources/support-media]] — Provenance, review scope, and compiled uses for support-media.
- [[90-Sources/support-publishing]] — Provenance, review scope, and compiled uses for support-publishing.
- [[90-Sources/support-site-editor]] — Provenance, review scope, and compiled uses for support-site-editor.
- [[90-Sources/system-cron]] — Provenance, review scope, and compiled uses for system-cron.
- [[90-Sources/taxonomies]] — Provenance, review scope, and compiled uses for taxonomies.
- [[90-Sources/template-hierarchy]] — Provenance, review scope, and compiled uses for template-hierarchy.
- [[90-Sources/template-parts]] — Provenance, review scope, and compiled uses for template-parts.
- [[90-Sources/templates]] — Provenance, review scope, and compiled uses for templates.
- [[90-Sources/theme-accessibility]] — Provenance, review scope, and compiled uses for theme-accessibility.
- [[90-Sources/theme-assets]] — Provenance, review scope, and compiled uses for theme-assets.
- [[90-Sources/theme-handbook]] — Provenance, review scope, and compiled uses for theme-handbook.
- [[90-Sources/theme-json-settings]] — Provenance, review scope, and compiled uses for theme-json-settings.
- [[90-Sources/theme-json-styles]] — Provenance, review scope, and compiled uses for theme-json-styles.
- [[90-Sources/theme-json-variations]] — Provenance, review scope, and compiled uses for theme-json-variations.
- [[90-Sources/theme-structure]] — Provenance, review scope, and compiled uses for theme-structure.
- [[90-Sources/transients]] — Provenance, review scope, and compiled uses for transients.
- [[90-Sources/validation]] — Provenance, review scope, and compiled uses for validation.
- [[90-Sources/woo-checkout-fields]] — Provenance, review scope, and compiled uses for woo-checkout-fields.
- [[90-Sources/woo-crud]] — Provenance, review scope, and compiled uses for woo-crud.
- [[90-Sources/woo-hpos]] — Provenance, review scope, and compiled uses for woo-hpos.
- [[90-Sources/woo-store-api]] — Provenance, review scope, and compiled uses for woo-store-api.
- [[90-Sources/wp-cli]] — Provenance, review scope, and compiled uses for wp-cli.
- [[90-Sources/wp-query]] — Provenance, review scope, and compiled uses for wp-query.
- [[90-Sources/wpdb]] — Provenance, review scope, and compiled uses for wpdb.

## Vault

- [[AGENTS]] — Rules for reading, ingesting, querying, reconciling, and maintaining this persistent vault.
- [[README]] — Open wordpress-vault as an Obsidian vault; begin at Home and use the task router.
- [[log]] — Append-only ingests, decisions, queries, verification, and maintenance history.

## templates

- [[templates/Decision Record]] — Keep the evidence, alternatives, consequences, and reconsideration trigger for a durable choice.
- [[templates/Feature Brief]] — Connect a requested behavior to its owning layer, settings, and complete validation.
- [[templates/Topic Note]] — A reusable structure for grounded platform/service synthesis.
- [[templates/Verification Record]] — Distinguish an executed check from a planned check and bound every success claim.

- [[01-Repository/Storefront Parity]] — Current commerce-first workspace, UI/section coverage and checkout evidence.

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

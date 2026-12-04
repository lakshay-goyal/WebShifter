---
title: "Wiki chronological log"
type: "log"
updated: "2026-11-08"
status: "guidance"
summary: "Append-only ingests, decisions, queries, verification, and maintenance history."
sources: []
repo_paths: []
tags: ["wordpress", "log"]
api_versions: []
---

# Wiki chronological log

## [2026-11-08] ingest | WordPress repository and official documentation baseline

Inspected root instructions, architecture/module/delivery/deployment docs, composition CLI/helpers, manifests/readmes, module code contracts, block metadata, theme/tokens, infrastructure and tests. Captured 94 curated primary-source URLs with evidence metadata and scoped review labels; preserved the obsolete post-editing URL failure and moved/archived source distinctions. Compiled all 26 actual services, settings/hooks/routes/editor-block inventories, platform topics, playbooks, and a service Canvas. This is curated coverage, not an exhaustive read of every WordPress page.

## [2026-11-08] decision | Follow the sibling Shopify vault pattern

User clarified the reference as `../shopify`. Inspected its vault schema, navigation, source/maintenance tooling, frontmatter, task router and consistency approach. Adapted these conventions and the standard-library CLI to WordPress; no sibling repository files were modified. Typebot-specific behavior is not present in this template.

## [2026-11-08] query | What should agents verify before composing services?

Filed the version/capability/consistency registers and explicit ownership paths. Recorded checkout-surface mismatch, external backup policy, environment reader semantics, cache tag differences, scheduler/receiver limits, retention overlap, asset versions, unverified password-protected reads, and selected-only client vault handoff as reviewable findings rather than silently changing runtime code.

## [2026-11-08] verification | Baseline structural and boot evidence

26 modules validate and lint; 11 CLI tests and 37 assertions pass. Synced the 15-module baseline; health returned ok:true. Full source PHP lint across modules and theme passed using the existing PHP 8.3 Docker image; runtime core 7.1.4/PHP 8.3.36 observed. WooCommerce/MCP absent in tested marketing runtime. No optional-service permission matrix, UI change, checkout, external delivery or backup restore claimed. Final vault-tool/navigation checks follow in an appended entry.


## [2026-11-08] lint | Final integrity and repository verification

Final compiled corpus: 199 navigable notes (plus raw-layer README), 1,337 resolved note links, all 26 real service contracts, 243 typed settings, 167 literal entry-file hook registrations, 12 literal REST registrations, three Gutenberg block contracts, and 94 current successful primary-source captures. Source review is scoped: 33 section-reviewed and 61 outline-reviewed; the original 404 remains historical, for 95 total capture records. Corpus size is approximately 75,900 whitespace-delimited words including tables/frontmatter/source dossiers; size is not a claim of exhaustive platform coverage.

Strict vault lint: zero errors, zero warnings. Python compilation and CLI search passed. Repository audit matched 182 source paths against the final immutable fingerprint baseline. In a disposable copied vault, negative integrity probes correctly detected a broken wikilink, modified raw source metadata, dangling Canvas edge, omitted index note, and synthetic new-source drift. Mocked HTTP probes verified same-content capture preserves existing evidence bytes and records retrieval/host-validation failures. These probes did not mutate the original vault or contact an external business service.

After adding root AGENTS/README entry points, repeated composition validation, all-module lint, and nine CLI tests/29 assertions passed. Full PHP syntax checks across original modules (including optional modules/template) and theme passed with the existing local PHP 8.3 image. Supported sync and health boot checks passed earlier in this task. No runtime PHP/theme/business behavior was changed, and optional commerce/REST permission/transport/provider/restore verification is not claimed. Root/sibling Git checks showed only the requested WordPress vault and navigation changes; no sibling Shopify edits.

## [2026-11-09] implementation | Agency UI Components package

Added `modules/components`: 45 design-system primitives as one manifest + PHP renderer + scoped stylesheet each, with one generated dynamic Gutenberg block per component (`agency-ui/*`), a shared server-rendered editor inspector, 320 props, 272 slots, 622 documented CSS variables, six presets and per-client settings. Enabled the block in the baseline (now 16 modules). Updated root README, architecture docs, capability/editor/settings inventories, service page and index. Verified strict component check, all-file PHP lint, 27 block manifests, 16-module composition, 9 CLI tests, 45 component/block smoke renders, 45-block combined render, editor asset boot and a live HTTP page with no duplicate ids. Playwright/Chromium at 1440/768/390 px found no console errors, failed requests, horizontal overflow or axe-core WCAG 2 A/AA violations. Editor interaction and commerce checkout review remain unclaimed.

## [2026-11-09] implementation | Commerce services and e-commerce sections

Added `modules/commerce`: 48 typed settings, five presets, catalogue/money/cart/coupon/wishlist/auth/orders/checkout services, guarded PHP helpers, `agency/v1` REST routes with real permission callbacks, progressive-enhancement assets and section adapters. Added 14 `sections` components to `modules/components` (product detail, filters, toolbar, grid, footer, cart, order summary/list, checkout, auth, account, reviews, category nav, announcement). Updated `bin/components.mjs` to recognise the section category and regenerated the component catalogue.

Verified: strict component check (59 components, 447 props, 484 slots, 738 variables), all-module lint, 28 structural manifests, example-store composition with `commerce` and the `storefront` preset, nine CLI tests/29 assertions, PHP 8.3 lint for every new file. In the live stack with WooCommerce 11.2.2, exercised product DTO/card/detail/grid/filters/toolbar/reviews/footer, cookie-backed REST cart add/get, checkout state and COD gateway, guest wishlist toggle, checkout nonce emission, and login/account/registration/logout with a refreshed REST nonce. Fixed the existing WooCommerce block's nullable country/state/currency filter signatures and the missing `initialize_cart()` REST path discovered by the smoke test. Not claimed: real payment, order placement, refund, HPOS migration, production tax rules, email delivery or browser accessibility of the new sections.

## [2026-11-10] implementation | Shopify visual parity for the WordPress UI

Cross-checked the live WordPress home page and component gallery against the sibling Shopify storefront and design-system gallery. The layouts differed at the token layer: WordPress used a blue primary on cool grey with a Georgia display face and pill controls, while Shopify uses evergreen `#126747` on warm canvas `#f8f7f3`, Inter, 8px controls, 12px cards and a fixed 14/16/18/22/28/40 type scale. Aligned `packages/design-tokens/tokens.json`, generated outputs and `wordpress/themes/agency-block-theme/theme.json`; added the `border-strong` palette slug; updated `modules/components/assets/base.css`, the button/card defaults, the rating ink/star split and the consent banner tokens; widened the header, footer and home patterns to the 1216px page container. Also fixed a pre-existing cart-item squeeze in the drawer with an inline-size container query. Verified 28 block manifests, 59 components / 447 props / 484 slots / 738 variables, 16-module composition, 11 CLI tests and 37 assertions, PHP 8.3 lint, `agency sync`, and live Chromium screenshots of the WordPress home page and a curated primitives gallery. Shopify logic was not copied; only the visual contract was aligned.

## [2026-11-10] implementation | Storefront-shaped WordPress home composition

The token alignment alone still read as an agency statement page, so the home
composition was rebuilt to match the Shopify storefront structure: centred
header search, one Work link and two icon actions, full-bleed visual hero,
four-card work grid with a section action, and a three-card service grid. Added local abstract SVG artwork under
`wordpress/themes/agency-block-theme/assets/`, three PHP patterns
(`hero-visual`, `work-grid`, `service-grid`), responsive two-column/one-column
card grids, and a full-width front-page content wrapper. Updated the seeded
`home.html` and the live Home page, and bumped the theme to 1.1.0 to invalidate
the WordPress pattern cache. Verified the live page at 1440, 768 and 390px, plus
the existing block/token/PHP checks. The content, templates and business logic
remain WordPress-native; only the presentation and composition follow Shopify.

## [2026-11-11] implementation | Native commerce storefront and workspace parity

Replaced the default agency homepage/chrome with a real WooCommerce storefront,
following the read-only Shopify source. Added 15 components (74 total), six
layouts, 29 live adapters covering all 20 reference section types, native Woo
cart/checkout/variation templates, Collections and bounded RecentlyViewed
services, safe development catalogue/page seeding, Bun application/shared
workspaces, root dev/watch and contract parity checks. Fixed client scaffolding
to include Compose, app workspace and parity snapshot; required plugin failures
now stop setup. Reconciled current capability/editor/version/gap notes while
preserving older evidence. Verified structural/PHP checks, 74 renders, 11 tests
with 41 assertions, root dev startup/watch, HTTP pages and an offline Store API
checkout with a persisted $41 order (then cancelled/trashed). Desktop Brave
homepage reviewed; mobile automation failed and is not claimed. Production
providers, payments/refunds and shipping/tax remain per-client work. Shopify's
git status remained clean.

Repository drift reconciliation includes the earlier 2026-11-09/10 commerce and token/theme changes already recorded above, plus this implementation. The inventory now includes `apps/` and `bun.lock` so the new application workspace and lockfile are fingerprinted. A new immutable repository snapshot follows the reconciled notes.


## [2026-11-11] implementation | Reusable commerce section and feature parity

Compared the current Shopify section/component source without modifying it.
Added per-section Gutenberg contracts, independent home blocks/safe migration 2,
trust-badge and recommendation adapters, native category/tag/attribute/search/
account/confirmation templates, three commerce patterns, pricing comparison and
form validation (76 components). Recorded all 68 component equivalents and 21
reference sections. Added Pagination, Search, Recommendations, Variants and
Validation (20 commerce classes); catalogue visibility/password/sale rules now
have regression coverage. Native checkout policies, optional order consent,
reviews and Woo product structured data preserve framework ownership. Locked
WooCommerce 11.2.2 via Composer without changing other packages. Fixed theme/
plugin cache-version stripping. First admin initialization revealed pending
local order sync; used native HPOS sync, then verified editor controls. Dev seed
keeps local commerce preview browsable; ordinary dev starts reuse cached images.

Verification includes 11 CLI tests, strict 76-component validation and combined
render, PHP lint, 67 storefront integration checks, HTTP purchase-path and
valid/invalid-key order confirmation checks, desktop/390px mobile rendering,
keyboard mobile menu/Mini-Cart, and Gutenberg product-grid inspector. Later
verification record is authoritative for any rerun after HPOS initialization.
No production provider, real charged payment/refund or full accessibility audit
is claimed. Changes remain uncommitted; Shopify remains unchanged.

## [2026-11-11] implementation | Product-page UI refinement

Moved product presentation into focused theme sections with scoped CSS/JS.
Replaced enlarged catalogue thumbnails with Woo's responsive native gallery;
enabled/enqueued zoom, slider and PhotoSwipe support. Added clearer product
hierarchy, stock badge, accessible size controls, quantity stepper, stronger CTA,
details disclosures, responsive reviews and independent recommendations.
Preserved native form submission, variations, gallery image changes, no-JS
controls and editor/static previews. Verified PHP/JS/CLI checks, HTTP native
purchase flow, desktop/390px layouts, Small ×2 browser add-to-cart and matching
Mini-Cart state, test-cart removal and full-screen gallery. No merchant product
content changed; no commit/push. Shopify remained untouched.

## [2026-11-11] decision | Shared component variants across WordPress clients

Compared native component manifests/renderers/styles with sibling Shopify shared
components. Added ButtonGroup plus eight larger-pattern variant sets, preserving
old defaults. Published every parameter value/default in the generated catalogue,
added read-only gallery brand/layout comparisons and a client/niche reuse guide.
Filed [[01-Repository/Component Reuse Audit]] and reconciled the service/index
counts to 77 components. Static/CLI/PHP checks, 1,451 PHP/Gutenberg parameter cases,
77-component smoke/gallery, 67 storefront checks and the local native purchase
path pass. Browser accessibility content was inspected; screenshot/responsive QA
remains unverified due browser-tool failure. Inspected repository drift before
capturing the new immutable baseline; no sibling Shopify source was changed.

## [2026-11-11] decision | Client generation harness

Added the local skill/runtime workflow and source-indexed context. See [[01-Repository/Client Harness]]. Initial client state remains pending; implementation validation is local harness/package checks, not live provider or client acceptance evidence.

## [2026-11-11] implementation | Client harness version 2

Hardened client/environment/task evidence subjects, immutable slice history versus current acceptance, prerequisite integrity, domain-aware resume, interrupted initialization, schema/metadata validation, source-line exception hashes, locked runtime/media inventory and reviewed exports. Added regression coverage and a versioned upgrade path. Live client/provider/device acceptance remains explicitly pending. See [[01-Repository/Client Harness]].

## [2026-11-11] verification | Remediation closure

Shared protocol, export/upgrade and adversarial regression checks passed, with current source/media inventory refreshed after reconciliation. Immutable repository snapshots preserve the new baseline. Platform application/container/editing/recovery checks are recorded in the workspace remediation report; linked-store/provider/device/browser and production acceptance are not claimed. See [[01-Repository/Client Harness]] and the consistency register.

## [2026-11-11] decision | Client-specific parametric design

Audited platform-native component contracts and documented adapter and token-hook
gaps in `docs/architecture/design-system-audit.md`. Added v2.1 client design schema,
workflow guidance and executable evidence gates with regressions. Updated
[[01-Repository/Client Harness]] and UI consistency guidance. Live client/browser,
provider and device verification remains pending per generated client.

## [2026-11-11] verification | Parametric design harness 2.1

Both 80-test harness suites pass (two Shopify-only checks skipped on WordPress);
shared runtime parity, component static/SSR checks and strict vault lint pass.
Reviewed drift consists of the intended harness/schema/skill/docs and new command
changes, without component runtime changes. Reconciled notes before refreshing
source inventory and preserving a new immutable repository fingerprint baseline.

## [2026-11-11] implementation | Component audit closure

Closed the documented Hero option/token gaps and all 16 WordPress hook gaps,
with strict consumed-hook guards, a canonical platform intent contract, bounded
ProductGrid loading/error/empty states and source-level regressions. Fixed React
Hero line-height merging and media coverage defects found during visual review.
Real local PHP/Gutenberg persistence, responsive/theme/state browser checks and
local commerce regressions pass; client-specific approval/provider/device gates
remain separate. See `docs/architecture/design-system-audit.md`.

## [2026-11-11] verification | Component closure acceptance

Confirmed 50 React and 61 WordPress browser assertions across mobile/tablet/desktop,
80 harness tests per repository (two Shopify-only skips on WordPress), 71 React
SSR families, 77 WordPress PHP/Gutenberg families and 1,472 parameter cases.
Twenty WordPress CLI/guard regressions, local Woo purchase-path integration,
Shopify client-readiness/database checks, full workspace typecheck and storefront
production build pass. Refreshed source inventory and immutable baselines only
after reconciling the reviewed component, contract, CI, test and documentation changes.

## [2026-11-15] implement | Expressive native component library and harness

Expanded native components to 84 with editorial, campaign, logo, ribbon, product
spotlight/comparison/review/purchase-choice families and richer existing sections.
Forwarded live Hero/product/collection options, added Woo spotlight mapping and
three composition patterns, shared v2 contracts/four recipes, and harness 2.2
moodboard coverage. Reconciled the `sections` schema category. Strict checks,
20 CLI tests, all-module lint, PHP syntax, generated catalogue/sync and 85 harness
regressions pass (two Shopify-only skips). No new live editor/browser/provider
acceptance run is claimed.

## [2026-11-20] decision | Three-input client generation and launch readiness

Reviewed the local harness, component/section adapter boundary and agency-supplied
reference collection. Added the v2.3 three-input workflow, guidelines template,
generated asset/readiness plan, exact input/media hash checks and prototype/launch
separation. Updated intake/design/catalog/implementation/verification skills and
Client Harness note/index. No client application, store, provider or deployment was
created; no private client questionnaire was copied into this template vault.
Validation results and review limits are recorded in the sibling boilerplate audit
`harness-evaluation-2026-11-20.md`.

## [2026-11-20] lint | Three-input harness upgrade verified

Installed pack/link/JSON checks and all 91 harness regressions passed (WordPress
retains two platform-specific skips). Design-system contracts and strict vault lint
passed with zero errors/warnings; shared runtime parity is exact at v2.3.0.
Refreshed source catalogs. Reviewed repo-audit drift against the intentional harness,
skill, root-rule and package-script changes, reconciled Client Harness/index/log,
and captured a new immutable repository baseline. No client UI or live provider
acceptance was performed.


## [2026-11-21] implement | Generated output quality acceptance

Preserved existing URL-reference research changes and added harness 2.5 output
acceptance: complete field/media dispositions, client-specific color/type/spacing
preflight, route anatomy/content/state assertions, bounded parameter contracts,
current browser evidence and independent scored review. Updated catalog/design/
planning/implementation/review/verification/reconciliation/release skills and
package commands. Reconciled Client Harness/index; raw historical evidence is
retained. Controlled fixtures test cross-industry attributes and known output
failures; these are not real merchant approvals or a generation performance claim.


## [2026-11-21] lint | Output quality harness verified

Installed pack checks passed for all 18 skills. Shopify ran 135 harness tests with
no failures; WordPress ran 135 with two existing platform-specific skips. Shared
runtime parity is 2.5.0. Inventory freshness, JavaScript observer syntax and Git
whitespace checks passed. Vault strict lint passed with zero warnings/errors.
Reviewed drift is confined to intended harness/skills/rules/scripts/docs, including
the preserved URL-reference support. No storefront, commerce module or dependency
version changed. Captured a new immutable repository baseline after reconciliation.
The controlled browser fixture demonstrated geometry/contrast collection; no real
client regeneration, independent aesthetic win-rate or provider launch is claimed.

## [2026-11-21] decision | Deterministic client email marketing

Added optional runtime integrations and linked [[01-Repository/Email Automation Runtime]]. Agent output stays static; anonymous events are excluded. Local tests/builds do not establish live Shopify/WooCommerce/provider acceptance. Existing client repositories were not modified.

## [2026-11-22] decision | Client-owned WhatsApp support

Added an optional deterministic support runtime, persisted editable drafts/published graphs and conversation inbox. Retained client-owned credentials; Embedded Signup and real Meta activation are separate scope. Local verification and unresolved activation steps are linked from [[01-Repository/WhatsApp Support Runtime]].

## [2026-11-22] decision | Editable client email marketing

Added persisted merchant drafts for content, design, sequence and sender settings, explicit publication/history, protected consent and queue revision boundaries. Documented [[01-Repository/Email Automation Runtime]] and the editor guide with local synthetic browser/database/runtime evidence. New agent imports require explicit draft replacement; real Shopify/WooCommerce/provider acceptance remains per-client.

## [2026-11-22] lint | Email editor verification

Strict vault lint passed. Repo-audit reports drift against the older immutable baseline, including prior harness/WhatsApp/email work; retained rather than concealing it with a new snapshot. Scoped current-source evidence and verification limits are recorded in `docs/email-editor.md`.

## [2026-11-22] implementation | Customer marketing history

Added [[01-Repository/Marketing History]] and reconciled the marketing guides with the new durable ledger, signed callbacks, reports, customer linking, delegated access and reviewed WhatsApp template campaigns. Preserve original evidence snapshots; live client/provider acceptance remains separate.

## [2026-11-22] decision | Descriptive marketing code navigation

Grouped feature source by responsibility, renamed ambiguous marketing files/classes/functions, retained public/storage contracts and added START_HERE plus a searchable code map. See [[01-Repository/Code Navigation and Naming]]. Historical raw snapshots and prior log entries were preserved.

## [2026-11-22] implementation | WhatsApp Agent Premium bridge

Added the optional Premium dashboard and authenticated retained-evidence feed. See [[01-Repository/WhatsApp Agent Premium Integration]] for source scope, send ownership and external activation requirements. Existing deterministic flow editing remains available.

## [2026-11-22] implementation | Email Agent Premium plugin bridge

Added [[01-Repository/Email Agent Premium Bridge]] for the separately hosted Python service. The optional plugin keeps verified tenant identity, server-only credentials, consent/suppression, explicit approvals and schedule ownership. It preserves existing static authoring and transactional runtimes. Local source/test evidence is recorded in the integration guide; no live provider/store activation is claimed.

## [2026-11-22] decision | Pinterest normal and premium plugins

Added optional setup/premium plugin source, authenticated Python bridges, merchant catalog/evidence review, immutable per-Pin operations and cached handoff exports. Live account configuration and scheduling remain explicit client activation steps. See [[01-Repository/Pinterest Agent Integrations]].

## [2026-12-05] ingest | AI service safety and agent playbook

Added [[07-Agents/AI Service and Tool Safety]] and [[09-Playbooks/Build an Agent or AI Feature]], the WordPress counterparts of the Shopify vault's AI notes. They cover the Abilities API surface of `ai-abilities`, the `mcp` adapter guard and the `agency-agents` settings, scheduler and premium bridges, using existing source dossiers only. Guidance only; no live MCP session, provider account or client activation is claimed.

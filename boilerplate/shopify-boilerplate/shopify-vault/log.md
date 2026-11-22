---
title: "Wiki activity log"
type: "log"
updated: "2026-11-06"
status: "guidance"
summary: "Append-only chronology of source ingestion, synthesis, decisions, queries, and health checks."
sources: []
repo_paths: []
tags: ["shopify", "log"]
api_versions: []
---

# Wiki activity log

## [2026-11-06] inspect | Shopify starter baseline

Inspected root/application instructions, workspace manifests, storefront middleware/loaders/components, admin auth/Prisma/events/webhooks, all fourteen extension TOML files, shared commerce/AI/UCP/tokens, native app, CI, and activation/completion records. No Typebot integration was found. Recorded ambiguity without inventing a Typebot architecture.

## [2026-11-06] ingest | Official Shopify documentation baseline

Captured 154 curated official documentation targets as immutable Markdown snapshots with requested/canonical URLs, API metadata, review scope, and SHA-256 hashes. Used section review for core implementation contracts and outline/relevance review for supplemental references. Preserved unsuccessful URL attempts as metadata and resolved them through official navigation. This is not exhaustive analysis of all Shopify documentation.

## [2026-11-06] synthesize | Repository-mapped engineering wiki

Created linked architecture, storefront, admin, extension, commerce-service, agent, operational, and task playbook notes. Recorded current scaffolds, unimplemented integrations, activation requirements, version traps, consistency gaps, and source refresh procedures. Added schemas/templates, portable Obsidian settings, service canvas, and dependency-free search/capture/lint/repository-audit tooling. Application behavior and merchant configuration were not changed.

## Related notes

[[index]] · [[01-Repository/Consistency Register]] · [[90-Sources/Source Registry]] · [[00-Start/Maintenance]]

## [2026-11-06] lint | Initial vault validation passed

Strict documentation lint passed: 243 structured notes, 1,317 directed internal links before the explicit log catalog entry, 154 curated official source IDs, no errors, and no warnings. Validated frontmatter, wikilinks, local Markdown/repository paths, Home reachability, source SHA-256 hashes, and canvas nodes/edges. Python compilation, sample topic searches, same-day capture idempotency, official-host restriction, and disposable negative checks for broken links/modified source detection passed. Repository audit matched the captured baseline, and git diff whitespace validation passed.

Root AGENTS.md and README.md now link the vault; the original engineering rules remain intact. No application runtime source was changed. No application build/test suite was rerun for this documentation-only task; prior completion results remain historical. No real Shopify store, payment/refund, extension activation, production deployment, native/device test, or Obsidian GUI rendering was performed. Structural Obsidian settings and canvas JSON were checked locally.

## [2026-11-07] implement | Shared component package and design-system gallery

Created `packages/components` (`@agency/components`) as a shadcn-style React implementation of the external agency design system: 45 component families, six layouts, fourteen patterns, an inline icon set, `cva`/`cn` helpers, and a `--ui-*` theme layer with boutique, editorial, marketplace, B2B, dark and compact presets. Wired it into the storefront through a workspace dependency, a Tailwind `@source` entry and the package stylesheet. Added an internal `noindex` gallery at `/design-system`.

Verification: package typecheck passed; 68 component/layout/pattern families SSR-rendered without errors; storefront typecheck and production build passed; built CSS contains the package token utilities and presets. This is compilation and SSR evidence, not cross-browser visual QA. Admin/mobile adoption, screenshot regression coverage and incremental migration of existing storefront components remain open.

## [2026-11-07] lint | Shared component package documentation update

Added the [[01-Repository/Shared Component Package|Shared Component Package]] repository note, updated the code map, storefront UI consistency guidance and index, and recorded this change. Lint result is reported after the vault check.

## [2026-11-07] implement | Commerce core and storefront sections

Added `packages/commerce-core` (`@agency/commerce-core`) with framework-free money, variant, filter, cart, checkout, auth, pagination, search, recommendation, SEO and validation rules plus 26 Bun tests. Added parameter-driven sections under `apps/storefront/app/components/sections` (hero, grids, PDP layout/gallery/accordions/reviews, filters, breadcrumbs, FAQ, newsletter, footer, recently viewed, wishlist, cart summary, free shipping, value props, testimonials, rich text, trust badges), a `noindex` live gallery at `/sections`, storefront adapters for checkout/auth/newsletter/recently-viewed/wishlist, and integrated home, collection filtering, PDP recently-viewed tracking and optional free-shipping progress. Extended `SiteFooter` with a caller-owned payment-method slot. Workspace typecheck, tests and storefront production build passed; no live store, checkout, account OAuth or cross-browser QA was performed.

## [2026-11-08] implement | Sync design-system 0.5 tokens and patterns

Mirrored the external `design_system` 0.5 storefront refresh into the Shopify boilerplate. Updated `apps/storefront/app/tokens.css` to the agency-default palette (warm canvas, white surfaces, evergreen action, burnt-red sale, rating-star/rating-ink split, hairline + strong control borders, 8px controls, 12px cards, 1px/3px and 12px/32px shadows, 600 button weight). Updated `packages/components/src/styles.css` to expose the same roles through `--ui-*`, including `--ui-rating-star`, `--ui-border-strong` and `--ui-input`. Replaced the stale green/native token file with the synchronized semantic mirror in `packages/design-tokens/tokens.json`.

Synced the visual contracts in the React package: borderless edge-to-edge 4:5 product card with uppercase badges and glass wishlist, rating star vs rating-text colors, ink-selected variant chips/swatches, stronger control borders and inset field shadows, neutral product-card add-to-cart action, and the 0.5 button/price/card variants. Added `ProductGrid`, `Faq` and `TrustSignals` patterns from the new design-system pattern library and exported them from the package index.

Verification: `packages/components` typecheck and SSR smoke test passed (71 families); `packages/design-tokens` typecheck passed; storefront typecheck (including `hydrogen gql check`) and production build passed. This is compilation/render evidence, not cross-browser visual QA or live-store verification. The design-system's new checkout-handoff and order-confirmation recipes stay platform-owned: the cart already hands off to Shopify checkout, and the account route links to Shopify's order status page rather than inventing a local confirmation.

## [2026-11-08] implement | Design-system parity check and gallery coverage

Added `scripts/check-design-system-parity.mjs` and the root `check:design-system`
script. It compares the agency-default light roles (colors, radius, control
height, layout widths, shadows, body font) with `apps/storefront/app/tokens.css`
and skips cleanly when the sibling design-system repository is not present.
Exposed the new `ProductGrid`, `Faq` and `TrustSignals` patterns in the
`/design-system` gallery so their real render is reviewable next to the existing
patterns. Documented the command in [[01-Repository/Shared Component Package]].

Verification: parity check reports 20 roles in sync; component package typecheck
and 71-family SSR smoke test passed; storefront typecheck and production build
passed; vault lint passed.

## [2026-11-08] implement | Storefront chrome follows the 0.5 direction

Applied the remaining storefront-level parts of the 0.5 direction: the body now
uses the warm canvas while cards and the header stay white, page headings use
the 600/700 weight scale, focus rings use the action green, and control borders
use the strong tier. The header gained the design's desktop pill search (the
drawer trigger stays on mobile) and the cart summary now states the Shopify
checkout boundary explicitly.

Verification: storefront typecheck and production build passed; token parity
reports 25 roles in sync; component package typecheck and 71-family SSR smoke
test passed; vault lint passed. Visual review in a real browser and on a
connected store remains required.

## [2026-11-08] implement | Native surface consumes the shared token file

Added `@agency/design-tokens` as a workspace dependency of `apps/mobile` and
replaced the hardcoded near-match colors/radius in `App.tsx` with
`tokens.colors.surface/border/text/action/onAction/textMuted/danger` and
`tokens.radius.control`. The Expo app now shares the semantic contract with the
storefront and `@agency/components` instead of drifting independently.

Verification: `apps/mobile` typecheck passed; workspace lockfile updated only
with the new workspace dependency. No simulator build or device QA was run.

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

## [2026-11-15] implement | Expressive commerce library and generation handoff

Added 11 React section/commerce patterns and a backward-compatible versioned home
layout with stable IDs, repeated sections, validated content/URLs and independent
variants. Added shared v2 contracts, four art-direction recipes, full preview
compositions and exact moodboard-observation gates (harness 2.2). Verified 82 SSR
families, 46 core tests, 4 home-renderer tests, 85 harness tests, full workspace
typecheck/test/build, readiness/database checks and 64 Chromium fixture assertions
at three widths. Reconciled affected repository notes. No live store/provider or
aesthetic approval is claimed.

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

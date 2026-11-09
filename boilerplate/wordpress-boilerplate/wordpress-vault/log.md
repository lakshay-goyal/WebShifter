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

26 modules validate and lint; nine CLI tests and 29 assertions pass. Synced the 15-module baseline; health returned ok:true. Full source PHP lint across modules and theme passed using the existing PHP 8.3 Docker image; runtime core 7.1.4/PHP 8.3.36 observed. WooCommerce/MCP absent in tested marketing runtime. No optional-service permission matrix, UI change, checkout, external delivery or backup restore claimed. Final vault-tool/navigation checks follow in an appended entry.


## [2026-11-08] lint | Final integrity and repository verification

Final compiled corpus: 199 navigable notes (plus raw-layer README), 1,337 resolved note links, all 26 real service contracts, 243 typed settings, 167 literal entry-file hook registrations, 12 literal REST registrations, three Gutenberg block contracts, and 94 current successful primary-source captures. Source review is scoped: 33 section-reviewed and 61 outline-reviewed; the original 404 remains historical, for 95 total capture records. Corpus size is approximately 75,900 whitespace-delimited words including tables/frontmatter/source dossiers; size is not a claim of exhaustive platform coverage.

Strict vault lint: zero errors, zero warnings. Python compilation and CLI search passed. Repository audit matched 182 source paths against the final immutable fingerprint baseline. In a disposable copied vault, negative integrity probes correctly detected a broken wikilink, modified raw source metadata, dangling Canvas edge, omitted index note, and synthetic new-source drift. Mocked HTTP probes verified same-content capture preserves existing evidence bytes and records retrieval/host-validation failures. These probes did not mutate the original vault or contact an external business service.

After adding root AGENTS/README entry points, repeated composition validation, all-module lint, and nine CLI tests/29 assertions passed. Full PHP syntax checks across original modules (including optional modules/template) and theme passed with the existing local PHP 8.3 image. Supported sync and health boot checks passed earlier in this task. No runtime PHP/theme/business behavior was changed, and optional commerce/REST permission/transport/provider/restore verification is not claimed. Root/sibling Git checks showed only the requested WordPress vault and navigation changes; no sibling Shopify edits.

## [2026-11-09] implementation | Agency UI Components package

Added `modules/components`: 45 design-system primitives as one manifest + PHP renderer + scoped stylesheet each, with one generated dynamic Gutenberg block per component (`agency-ui/*`), a shared server-rendered editor inspector, 320 props, 272 slots, 622 documented CSS variables, six presets and per-client settings. Enabled the block in the baseline (now 16 modules). Updated root README, architecture docs, capability/editor/settings inventories, service page and index. Verified strict component check, all-file PHP lint, 27 block manifests, 16-module composition, 9 CLI tests, 45 component/block smoke renders, 45-block combined render, editor asset boot and a live HTTP page with no duplicate ids. Playwright/Chromium at 1440/768/390 px found no console errors, failed requests, horizontal overflow or axe-core WCAG 2 A/AA violations. Editor interaction and commerce checkout review remain unclaimed.

## [2026-11-09] implementation | Commerce services and e-commerce sections

Added `modules/commerce`: 48 typed settings, five presets, catalogue/money/cart/coupon/wishlist/auth/orders/checkout services, guarded PHP helpers, `agency/v1` REST routes with real permission callbacks, progressive-enhancement assets and section adapters. Added 14 `sections` components to `modules/components` (product detail, filters, toolbar, grid, footer, cart, order summary/list, checkout, auth, account, reviews, category nav, announcement). Updated `bin/components.mjs` to recognise the section category and regenerated the component catalogue.

Verified: strict component check (59 components, 447 props, 484 slots, 738 variables), all-module lint, 28 structural manifests, example-store composition with `commerce` and the `storefront` preset, nine CLI tests/29 assertions, PHP 8.3 lint for every new file. In the live stack with WooCommerce 11.2.2, exercised product DTO/card/detail/grid/filters/toolbar/reviews/footer, cookie-backed REST cart add/get, checkout state and COD gateway, guest wishlist toggle, checkout nonce emission, and login/account/registration/logout with a refreshed REST nonce. Fixed the existing WooCommerce block's nullable country/state/currency filter signatures and the missing `initialize_cart()` REST path discovered by the smoke test. Not claimed: real payment, order placement, refund, HPOS migration, production tax rules, email delivery or browser accessibility of the new sections.

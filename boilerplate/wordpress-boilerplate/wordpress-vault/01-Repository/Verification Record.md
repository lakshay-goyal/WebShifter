---
title: "Vault creation verification record"
type: "repository"
updated: "2026-11-11"
status: "verified-with-scope"
summary: "Record actual checks for the vault addition, the component package, and the commerce services block, and explicitly bound their meaning."
sources: []
repo_paths: ["AGENTS.md", "tests/cli/composition.test.mjs", "agency.config.json", "modules/commerce"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Vault creation verification record

## Scope

This task adds a repository knowledge vault and agent/navigation references. It does not change service PHP, theme UI, commerce policy, or external-service configuration. The source baseline is the repository at creation time; subsequent final tool/link verification is recorded in [[log]].

## Repeated evidence on 2026-11-08

- `bun run blocks:validate`: 26 blocks structurally valid; baseline resolves to 15; entries exist.
- `bun run agency lint --all`: all 26 real blocks passed, including typed setting/preset checks.
- `bun test tests/cli`: 9 tests passed, 29 assertions; no failures.
- `bun run agency sync`: regenerated baseline's 15 module artifacts and loader through the supported command.
- `curl -fsS http://localhost:8080/wp-json/agency/v1/health`: returned `ok: true` in development after sync.
- Local `wp core version`: 7.1.4; local container PHP: 8.3.36.
- Local `wp plugin list --format=json`: generated agency loader and Bedrock autoloader are must-use; WooCommerce/MCP are not installed in this baseline runtime.
- PHP lint of generated baseline modules and original module/theme PHP (including optional modules): all checked files passed using PHP 8.3 in Docker.
- `python3 wordpress-vault/tools/wiki.py lint --strict`: 199 notes, 1,337 resolved note links, 94 source IDs, zero errors/warnings.
- Repository audit: matches the final baseline of 182 source paths. CLI search and Python compilation passed.
- Disposable-copy negative checks detected broken links, altered raw records, missing Canvas targets, omitted index notes, and source drift. Mocked HTTP checked append-only capture and failure recording. See the final log entry for scope.

## Component package verification on 2026-11-09

- `node bin/components.mjs check --strict`: 45 components, 320 props, 272 slots, 622 documented variables; no errors or warnings.
- `bun run agency lint components`: 17 settings, 6 presets; passed.
- `bun run blocks:validate`: 27 block manifests valid; baseline resolves to 16 modules; entry files exist.
- `bun test tests/cli`: 9 tests passed, 29 assertions; no failures.
- PHP lint of every file under `modules/components` (render templates, package classes, tests): passed with PHP 8.3 in Docker.
- `bun run agency sync`: regenerated 16 module artifacts and the loader.
- `bun run components:smoke`: rendered all 45 components and all 45 `agency-ui/*` blocks with WordPress loaded; no warnings, empty output or script tags.
- `bun run components:gallery`: rendered all 45 blocks in one `do_blocks()` request (83,449 bytes); base style enqueued, no duplicate ids.
- Live page with all 45 blocks: HTTP 200, 189,804 bytes, no fatal error, unique ids, field input present and 45 component stylesheets registered.
- Editor boot: `agency-ui-editor` queued and the localised component catalogue present after `enqueue_block_editor_assets`.
- Scaffold check with `config/clients/example-store.json`: 21 selected blocks copied, `components` selected, component bootstrap and button files present.
- Browser QA with Playwright/Chromium at 1440, 768 and 390 px: 45 component roots, no console errors, no page errors, no failed requests, no horizontal overflow, and zero axe-core WCAG 2 A/AA violations. Desktop and mobile screenshots were reviewed, including the accordion, delivery panel, cart line, form controls, price/rating, product card, tabs, table, toast and overlays.

This verifies structural rendering, asset wiring and a first-pass responsive/accessibility review. It does not claim editor interaction tests, WooCommerce cart/checkout tests, REST permission matrices or external-service delivery.

## Commerce services and sections verification on 2026-11-09

- `node bin/components.mjs check --strict`: 59 components, 447 props, 484 slots, 738 documented variables; no errors or warnings. Categories include `sections: 14`.
- `bun run blocks:validate`: 28 block manifests valid; baseline resolves to 16 modules and `config/clients/example-store.json` resolves to 22 modules, including `commerce` and its `woocommerce` dependency.
- `bun run agency lint --all`: all 28 real blocks passed.
- `bun test tests/cli`: 9 tests passed, 29 assertions.
- PHP lint of `modules/commerce`, all new section templates and `modules/woocommerce`: passed with PHP 8.3 in Docker.
- Live stack: WooCommerce 11.2.2 installed; `bun run agency sync --config config/clients/example-store.json` generated the store composition; `/wp-json/agency/v1/health` returned `ok: true`.
- Created a simple product (23) and a variable product (24) through Woo CRUD. Product DTO, card, detail, grid, filters, toolbar, reviews, category nav, footer and announcement rendered non-empty; the variable detail rendered both attribute options.
- `/wp-json/agency/v1/products`, `/products/23` and `/products/filters` returned normalised payloads.
- Cookie-backed REST cart add/get returned the line and totals; checkout state returned four field groups and the COD gateway after enabling it; the rendered checkout contained the WooCommerce process nonce and ship-to-different-address field.
- Guest wishlist toggle persisted. Login, account, registration, logout and `/auth/nonce` worked with a cookie jar, including a valid post-login REST nonce.
- The smoke test found and fixed two pre-existing/runtime issues: the WooCommerce block's nullable country/state/currency filter type hints, and the missing `WC()->initialize_cart()` path for REST cart requests.

Not claimed: real payment, order placement, refund, HPOS migration, production tax rules, email delivery, editor interaction or a browser accessibility pass for the 14 new sections.

## Not claimed

No authenticated REST permission matrix, optional headless/MCP transport, external CDN/CRM/provider delivery, new UI screenshot, checkout/payment/refund, privacy deletion, or backup restore was performed by this documentation task. Those remain required when changing or activating those behaviors. Health is boot evidence, not all-service acceptance.

The vault linter checks structure/hashes/references, not factual correctness, current upstream availability, exploit absence, or production service readiness. See [[08-Operations/Verification Strategy]].

## Repository evidence

- [AGENTS.md](<../../AGENTS.md>)
- [tests/cli/composition.test.mjs](<../../tests/cli/composition.test.mjs>)
- [agency.config.json](<../../agency.config.json>)

## 2026-11-11 storefront workspace and native purchase path

See [[01-Repository/Storefront Parity]] and `docs/verification/storefront-parity.md`: 19-module baseline, 74 renders, 11 CLI tests / 41 assertions, native HTTP cart/variation/coupon/shipping/checkout persisted-order check, root dev startup and desktop Brave review passed. Mobile browser automation failed, and real payment/refund/production-provider acceptance remains outstanding. Earlier “not claimed” sections apply to their dated tasks.

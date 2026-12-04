# AGENTS.md

Operating instructions for AI agents and new engineers in this repository.

> **Terminology.** A **service module** is a directory under `modules/<id>/` (`module.json`, a PHP entry file and a `README.md`) that is selected per client. Older docs and the `blocks:*` CLI scripts (`bun run blocks:list`, `blocks:plan`, `blocks:validate`, `blocks:sync`) call it a "block"; those command names are unchanged. A **Gutenberg block** is a WordPress editor block, such as `agency-ui/*`, `agency-storefront/*` or a core/WooCommerce block, registered by the theme or the components module. Design and theme work always means Gutenberg blocks.

## Repository knowledge vault

- If `wordpress-vault/` is present, start at [the vault home](wordpress-vault/00-Start/Home.md), then use [the task router](wordpress-vault/00-Start/Task%20Router.md) and [index](wordpress-vault/index.md) to read the relevant context.
- Check [versions](wordpress-vault/01-Repository/Version%20Matrix.md), [capability status](wordpress-vault/01-Repository/Capability%20Matrix.md), and [consistency findings](wordpress-vault/01-Repository/Consistency%20Register.md) against current code. The wiki is dated context; it does not prove service activation or replace current official API verification.
- Follow [the wiki schema](wordpress-vault/AGENTS.md) for durable findings: preserve raw evidence, update affected notes/index, append the log, and run `python3 wordpress-vault/tools/wiki.py lint --strict`. Use `repo-audit` to detect source drift.
- The current client scaffolder does not copy the vault. In client repositories without it, use `docs/` and local manifests/readmes; a copied client vault must be reconciled against that client's selected modules.

## The model

- A **service module** (a "block" in the `blocks:*` CLI scripts) is a directory
  under `modules/<id>/` with `module.json`, a PHP entry file and a `README.md`.
  Service modules are selected per client.
- `agency.config.json` is the current composition. `config/clients/*.json` are
  examples that extend it.
- `bun run agency sync` regenerates `wordpress/site/web/app/mu-plugins/agency/`
  and `agency-loader.php`. Those files are generated. Never hand-edit them.
- Business behaviour belongs in a service module, not the theme.
- The theme owns presentation: `theme.json`, templates, parts, patterns, CSS.

## Commands

The default composition is now a WooCommerce storefront (19 selected services).
`bun run dev` starts the native stack and watches module/config changes. Shared
workspaces are `apps/wordpress`, `modules/components`, `modules/commerce` and
`packages/design-tokens`. See `docs/architecture/shopify-parity.md`. The theme
owns live presentation adapters and registers `agency-storefront/*` sections.


```bash
bun run blocks:list                  # catalogue + enabled state
bun run agency show <id>             # settings and presets
bun run blocks:plan                  # resolved composition, settings, deps
bun run blocks:validate              # registry + composition validation
bun run agency lint <id> [...]       # one or more service modules
bun run blocks:sync                  # write generated loader/config
bun run agency setup                 # full Docker + WP-CLI bootstrap
bun run agency wp <args>             # WP-CLI passthrough
bun test tests/cli                   # composition CLI tests
```

PHP lint:

```bash
docker run --rm -v "$PWD":/app -w /app php:8.3-cli sh -c \
  'find modules -name "*.php" -print0 | xargs -0 -n1 php -l'
```

## Before changing a service module

1. Read `docs/architecture/module-contract.md`.
2. Read the module's `module.json` and README.
3. Check whether the setting belongs in this module or another module.
4. Add a typed setting rather than hard-coding a client value.
5. Update the README settings table.
6. Run `bun run agency lint <id>` and `php -l`.

## Adding a service module

```bash
bun run agency new-module my-service
# edit modules/my-service/module.json and modules/my-service/my-service.php
bun run agency lint my-service
bun run agency enable my-service --config config/clients/example-marketing.json
bun run blocks:plan --config config/clients/example-marketing.json
```

Then include it in the baseline or a client config only when it is generally
useful. The catalogue is allowed to be larger than any one client.

## Hard rules

- Do not put durable business logic in the theme.
- Do not edit `wordpress/site/web/wp/` or `vendor/`; they are Composer output.
- Do not commit `wordpress/site/.env`, generated secrets or database dumps.
- Do not call `error_log()` directly in a service module; use `agency_log()`.
- Do not expose WooCommerce `/wc/v3` credentials to a browser or mobile app.
- Do not write orders with raw `wp_posts`/`postmeta`; use Woo CRUD/HPOS.
- Do not add a setting that the code never reads.
- Do not make `permission_callback => '__return_true'` for mutating routes.
- Do not assume a service module is activated normally; modules load through the
  loader, so activation hooks do not fire.
- Do not let one client's code become a dependency of every other client.

## Verification is evidence

"Done" means:

- `bun run blocks:validate` passes.
- `bun run agency lint --all` passes.
- `php -l` passes for every touched PHP file.
- The generated loader boots (`bun run agency sync` + curl health).
- Any REST route has a positive and negative permission test.
- Any UI change has a screenshot or browser check.
- Any commerce change is tested through cart/checkout, not only unit tests.

## Working in parallel

- Stay inside your assigned `modules/<id>/` directory.
- Do not edit shared files (`bin/agency.mjs`, `agency.config.json`,
  infrastructure) unless the task explicitly owns them.
- The client theme (`wordpress/themes/<theme>/`, including its per-client
  `signature/` layer) is owned by the `ecom-design` and `ecom-implement` stages
  of a client build. Other workstreams leave it to them.
- If you need a shared change, report it instead of racing another workstream.
- Run `git status` before and after to spot unexpected changes.

## Client delivery

Use `docs/runbooks/client-delivery.md`. The short version:

```bash
bun run agency plan --config config/clients/<client>.json
bun run agency scaffold --config config/clients/<client>.json --out ../clients/<client>
cd ../clients/<client>
bun run agency setup
```

Never reuse one WordPress database, secret set or user table for unrelated
clients. Use separate repositories and deployments; reserve Multisite for a
genuine organisational network.

## Client generation harness

- Start workflow work at `.agents/harness/README.md` and `.agents/harness/CONTRACT.md`; platform-specific skills are `.agents/skills/ecom-*/SKILL.md`.
- Before design, run `ecom-research`. It researches the company and its competitors online and crawls every competitor and reference with `bun run crawl:references` (Playwright, also available as the `playwright` MCP server). The design checkpoint fails until `bun run harness:research` passes and every site is captured or has a human waiver.
- Keep all client PRD/toolbook, questions, assets, product data, inventories, decisions and evidence in `context/`. Use a separate client repository; never store another client's private inputs in this template.
- Query `python3 .agents/harness/inventory.py --find <term> --limit 5` before broad source exploration; scan on source drift. Static extraction is not behavioral proof.
- Track every PRD service and selected web/native/admin surface, including non-commerce scope. Research current official marketplace options before building equivalent custom functionality.
- Merchant content (copy, media, products, section order/visibility, a small palette) and business settings require real dashboard persistence and runtime consumers. Agency-owned art direction (fonts, SVG motifs, shape language, signature sections, decorative layers) lives in the theme's `signature/` layer, is declared `agency_owned` in `context/design/editability.json` and is exempt from the admin-editor gate; it must not carry content claims. The default starter composition is a failing outcome: every client gets a signature system. Gate delivery on source audit, admin save/readback and cross-surface propagation evidence. Existing template literals are not automatically compliant.
- Run `bun run harness:check` and `bun run harness:test` after harness changes. Stage state and worker leases use the local CLI; only the coordinator writes shared state.

- Client-specific design and parametric reuse follow `.agents/harness/DESIGN.md`; run `bun run harness:design` and retain audience, brand differentiation and responsive/state evidence.

- Three-input client builds follow `.agents/harness/THREE-INPUTS.md`. Use its `templates/guidelines.md`; derive asset-plan/build-readiness records rather than asking clients to author harness JSON. `harness:design` requires these outputs; verify/release reject prototype readiness and unresolved declared launch dependencies.
- Design approval happens against running client theme code: `ecom-concept` (three previewed directions, owner pick) -> `ecom-design` (signature layer + design preview in the theme) -> `bun run harness:stamp-design` (CLI computes hashes, theme diff vs `.agents/harness/baseline/theme-baseline.json` and the approval template). The merged record is `context/design/design-record.json`. After changing boilerplate theme/storefront style files run `python3 .agents/harness/cli.py theme-baseline --write`.

- Website references default to `context/assets/moodboard/references/urls.json`; follow `.agents/harness/REFERENCE-RESEARCH.md`. The agent visits every source, retains live HTML/CSS/rendered evidence and compiles `context/design/reference-design-system.html`; design gates validate URL coverage and hashes. Screenshots are optional client inputs.

- Generated output quality follows `.agents/harness/QUALITY.md`: inventory all supplied catalog fields/media, derive a client-specific color/font/composition preflight and route/state contracts, then retain source-bound browser measurements and independent quality review. Passed stages enforce coverage, full-body content, explicit parameter contracts and scored acceptance; structural tests alone do not certify the generated design.

## Deterministic client email marketing

When the client scope includes email marketing, read `docs/email-runtime-profile.md` before generating sequences with `email_agent`. Use the optional email automation integration and a separate, reviewed client package. The agent authors the initial static JSON/HTML/text; clients then edit persisted content, design, sender settings and sequences through the dashboard described in `docs/email-editor.md`. Preserve merchant drafts, explicit import replacement, published history and runtime consumption; never replace editable client data with source-only literals. The application verifies authenticated events, queues steps and sends. Do not infer marketing consent from login, broaden unsupported workflow semantics, or enable live sending without that client's configured provider, scheduler and acceptance evidence. See `modules/email-automation/README.md` for wiring and activation.

## Client-owned WhatsApp support

When scope includes a WhatsApp chatbot or support inbox, read `docs/whatsapp-runtime-profile.md` before generating output with whatsapp_agent and `docs/whatsapp-automation.md` for activation. Use the client-owned Cloud API credential setup, persisted draft/published editor and signed webhook runtime. Preserve client dashboard edits, pinned live versions, human takeover, service-window checks and tenant isolation. The `order_status` lookup is a real WooCommerce adapter (`modules/whatsapp-automation/src/woocommerce-order-status-lookup.php`): it verifies the order number plus the phone or email on the order and is unavailable only when not configured. Other lookups and identity/action boundaries still hand off to a human until a separately reviewed server adapter exists; never substitute fixture values or claim template approval. Real Meta delivery and platform installation require client acceptance evidence.

- Client setup for email, WhatsApp and Pinterest happens in the client's own admin under Agency Agents → Setup (module `modules/agency-agents/`, also built as the installable plugin). See `docs/client-setup.md`.

## Code navigation and naming

- Read `START_HERE.md` and `docs/code-organization-and-naming.md` before changing marketing code. Keep the code map and affected documentation current when moving or renaming a feature.
- Prefer names that state the domain and action: `recordEmailSnapshotBeforeSending`, `WhatsAppConversationRecordRepository`, and `incoming-email-query-receiver.php`. Preserve framework entry names and public provider/storage contracts.
- Keep generated output and dated evidence separate from editable source; follow the ownership map rather than adding new catch-all utilities.

<!-- skills:begin (install_skills.py) -->
## Skills

Before a task that matches a skill, read `.agents/skills/<name>/SKILL.md`: `ecom-admin-model`, `ecom-assets`, `ecom-catalog`, `ecom-concept`, `ecom-design`, `ecom-explode`, `ecom-implement`, `ecom-intake`, `ecom-marketplace`, `ecom-mobile`, `ecom-plan`, `ecom-reconcile`, `ecom-release`, `ecom-research`, `ecom-resume`, `ecom-review`, `ecom-scaffold`, `ecom-scope`, `ecom-service`, `ecom-test`, `ecom-verify`, `ecom-visual-qa`, `seo-audit`, `seo-fix`, `wp-block-development`, `wp-client-composition`, `wp-woocommerce`.
<!-- skills:end -->

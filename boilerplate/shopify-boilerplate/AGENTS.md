# Shopify engineering rules

## Repository knowledge vault

- Start Shopify work at [the vault home](shopify-vault/00-Start/Home.md), then use [the task router](shopify-vault/00-Start/Task%20Router.md) and [index](shopify-vault/index.md) to read only the relevant notes.
- Check [versions](shopify-vault/01-Repository/Version%20Matrix.md), [capability status](shopify-vault/01-Repository/Capability%20Matrix.md), and [known gaps](shopify-vault/01-Repository/Consistency%20Register.md) against current code. The wiki is dated context, not proof of activation or a substitute for live official schema verification.
- Follow [the wiki maintenance schema](shopify-vault/AGENTS.md) when adding durable findings: preserve raw snapshots, update affected notes and the index, append the log, and run `python3 shopify-vault/tools/wiki.py lint --strict`.

## Engineering requirements

- Read the relevant official Shopify schema and docs before changing an API integration.
- Keep Admin/private tokens and model credentials in server-only environments.
- Derive merchant identity from verified sessions; isolate every client's secrets and data.
- Preserve the Shopify template's authentication, session, and webhook helpers.
- Keep Hydrogen's request-scoped state separate for every request and buyer.
- Keep Oxygen code compatible with Web APIs; do not assume a Node filesystem exists.
- Use public Storefront APIs in native clients and browser bundles.
- Check GraphQL errors and mutation userErrors; never invent commerce success.
- Implement the selected extension's activation step as well as its generated code.
- Require authorized buyer/merchant approval for payments, refunds, and sensitive writes.
- Keep generated extension UIDs and production configuration under controlled review.
- Run affected type/build/test checks and record manual Shopify verification.
- Use separate client repositories from this template; never reuse client credentials.
- Do not use parallel agents unless the user explicitly requests them.

## Client generation harness

- Start workflow work at `.agents/harness/README.md` and `.agents/harness/CONTRACT.md`; platform-specific skills are `.agents/skills/ecom-*/SKILL.md`.
- Before design, run `ecom-research`. It researches the company and its competitors online and crawls every competitor and reference with `bun run crawl:references` (Playwright, also available as the `playwright` MCP server). The design checkpoint fails until `bun run harness:research` passes and every site is captured or has a human waiver.
- Keep all client PRD/toolbook, questions, assets, product data, inventories, decisions and evidence in `context/`. Use a separate client repository; never store another client's private inputs in this template.
- Query `python3 .agents/harness/inventory.py --find <term> --limit 5` before broad source exploration; scan on source drift. Static extraction is not behavioral proof.
- Track every PRD service and selected web/native/admin surface, including non-commerce scope. Research current official marketplace options before building equivalent custom functionality.
- Merchant content (copy, media, products, section order/visibility, a small palette) and business settings require real dashboard persistence and runtime consumers. Agency-owned art direction (fonts, SVG motifs, shape language, signature sections, decorative layers) lives in `apps/storefront/app/signature/` and `apps/storefront/public/signature/`, is declared `agency_owned` in `context/design/editability.json` and is exempt from the admin-editor gate; it must not carry content claims. The default starter composition is a failing outcome: every client gets a signature system.
- The storefront theme and style layer (`apps/storefront/app/tokens.css`, `app.css`, `components/sections/`, `signature/`) is owned by the `ecom-design` and `ecom-implement` stages of a client build. Gate delivery on source audit, admin save/readback and cross-surface propagation evidence. Existing template literals are not automatically compliant.
- Run `bun run harness:check` and `bun run harness:test` after harness changes. Stage state and worker leases use the local CLI; only the coordinator writes shared state.

- Client-specific design and parametric reuse follow `.agents/harness/DESIGN.md`; run `bun run harness:design` and retain audience, brand differentiation and responsive/state evidence.

- Three-input client builds follow `.agents/harness/THREE-INPUTS.md`. Use its `templates/guidelines.md`; derive asset-plan/build-readiness records rather than asking clients to author harness JSON. `harness:design` requires these outputs; verify/release reject prototype readiness and unresolved declared launch dependencies.
- Design approval happens against running client theme code: `ecom-concept` (three previewed directions, owner pick) -> `ecom-design` (signature layer + design preview in the theme) -> `bun run harness:stamp-design` (CLI computes hashes, theme diff vs `.agents/harness/baseline/theme-baseline.json` and the approval template). The merged record is `context/design/design-record.json`. After changing boilerplate theme/storefront style files run `python3 .agents/harness/cli.py theme-baseline --write`.

- Website references default to `context/assets/moodboard/references/urls.json`; follow `.agents/harness/REFERENCE-RESEARCH.md`. The agent visits every source, retains live HTML/CSS/rendered evidence and compiles `context/design/reference-design-system.html`; design gates validate URL coverage and hashes. Screenshots are optional client inputs.

- Generated output quality follows `.agents/harness/QUALITY.md`: inventory all supplied catalog fields/media, derive a client-specific color/font/composition preflight and route/state contracts, then retain source-bound browser measurements and independent quality review. Passed stages enforce coverage, full-body content, explicit parameter contracts and scored acceptance; structural tests alone do not certify the generated design.

## Deterministic client email marketing

When the client scope includes email marketing, read `docs/email-runtime-profile.md` before generating sequences with `email_agent`. Use the optional email automation integration and a separate, reviewed client package. The agent authors the initial static JSON/HTML/text; clients then edit persisted content, design, sender settings and sequences through the dashboard described in `docs/email-editor.md`. Preserve merchant drafts, explicit import replacement, published history and runtime consumption; never replace editable client data with source-only literals. The application verifies authenticated events, queues steps and sends. Do not infer marketing consent from login, broaden unsupported workflow semantics, or enable live sending without that client's configured provider, scheduler and acceptance evidence. See `docs/email-automation.md` for wiring and activation.

## Client-owned WhatsApp support

When scope includes a WhatsApp chatbot or support inbox, read `docs/whatsapp-runtime-profile.md` before generating output with whatsapp_agent and `docs/whatsapp-automation.md` for activation. Use the client-owned Cloud API credential setup, persisted draft/published editor and signed webhook runtime. Preserve client dashboard edits, pinned live versions, human takeover, service-window checks and tenant isolation. The `order_status` lookup is implemented by the Shopify Admin API adapter (`read_orders`; it verifies the order number plus the phone or email on the order, and `unavailable` is used only when the adapter is turned off in settings); other lookup/identity/action boundaries still hand off to a human; never substitute fixture values or claim template approval. Real Meta delivery and platform installation require client acceptance evidence.

## Code navigation and naming

- Read `START_HERE.md` and `docs/code-organization-and-naming.md` before changing marketing code. Keep the code map and affected documentation current when moving or renaming a feature.
- Prefer names that state the domain and action: `recordEmailSnapshotBeforeSending`, `WhatsAppConversationRecordRepository`, and `incoming-email-query-capture.server.ts`. Preserve framework entry names and public provider/storage contracts.
- Keep generated output and dated evidence separate from editable source; follow the ownership map rather than adding new catch-all utilities.

<!-- skills:begin (install_skills.py) -->
## Skills

Before a task that matches a skill, read `.agents/skills/<name>/SKILL.md`: `ecom-admin-model`, `ecom-assets`, `ecom-catalog`, `ecom-concept`, `ecom-design`, `ecom-explode`, `ecom-implement`, `ecom-intake`, `ecom-marketplace`, `ecom-mobile`, `ecom-plan`, `ecom-reconcile`, `ecom-release`, `ecom-research`, `ecom-resume`, `ecom-review`, `ecom-scaffold`, `ecom-scope`, `ecom-service`, `ecom-test`, `ecom-verify`, `ecom-visual-qa`, `seo-audit`, `seo-fix`.
<!-- skills:end -->

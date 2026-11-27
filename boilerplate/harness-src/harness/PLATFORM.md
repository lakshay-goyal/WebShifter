<!-- platform:shopify -->
# Shopify harness adapter

This repository is a Bun/Turborepo **Hydrogen headless** storefront plus embedded admin, extension scaffolds, Expo mobile and shared packages. It contains no Liquid theme. Read root and nearest AGENTS.md before source changes, and use the Shopify AI Toolkit as required by storefront/admin instructions for Shopify API work.

## Ownership and capability routing

- `apps/storefront`: React Router/Hydrogen pages and request-scoped buyer integration. Preserve Oxygen/Web API compatibility and session helpers.
- `packages/components`: reusable React primitives/layouts/patterns; `apps/storefront/app/components/sections`: parameterized storefront sections. Read `context/knowledge` indexes before locating actual source.
- `packages/commerce-core`: pure money, variants, filters, cart, checkout, auth, pagination, search, recommendations, SEO and validation rules. `packages/commerce`: public Storefront API client.
- `apps/admin`: authenticated merchant application, server-only Admin API, session persistence and webhooks. `apps/admin/extensions`: Functions, UI targets, Flow, analytics and other scaffolded surfaces. Each needs explicit activation evidence.
- `apps/mobile`: Expo/React Native plus Checkout Kit. Native delivery requires actual device/build evidence; responsive web is required independently.
- `apps/agent-service`, `packages/ai`, `packages/ucp`: currently minimal service/policy/discovery foundations; they do not prove complete auth, tools or agent commerce.

Client PRDs may require operations, integrations, plugins/apps or mobile beyond ecommerce pages. Every such service must have requirement IDs, implementation/configuration/activation status, admin-editable values and end-to-end evidence. Use `ecom-marketplace` before bespoke development when a third-party option could satisfy requirements. Use `ecom-service` for custom apps, Functions, extensions, connectors and backend services. Do not force every service into storefront code.

## Single context folder

All client-private inputs and durable workflow state live in `context/`: intake PRD/toolbook, questions, moodboard/brand assets, product data, generated knowledge, requirements, tasks, design/editability, service choices, evidence and handoff. Skills/runtime stay in `.agents`. Existing `shopify-vault` remains reusable engineering reference; do not duplicate full source archives into client prompts or leak private client data into the template vault.

Run `python3 .agents/harness/cli.py --help` for the implemented CLI. Main flow uses stage `explore` for `ecom-explode`, then intake, catalog, scope, marketplace, scaffold, design, admin-model, plan, test, implement, review, verify and release. Service/mobile are conditional task skills, not an excuse to omit their requirements. At each fresh session use `ecom-resume`; on source/input drift use `ecom-reconcile`.

## Dashboard editing is required work

Prop-based reusable sections do not automatically make a Hydrogen site merchant editable. Use native Shopify resources and verified merchant-editable metafields/metaobjects or authenticated embedded settings; implement actual readers, controls and cache updates. Theme-editor controls do not automatically control Hydrogen. Persist merchant content (copy, media, section configuration, a small palette) and business rules through those admin models; agency-owned art direction stays in the signature layer below. Keep engineering/protocol constants classified separately.

Use `context/design/editability.json` and `ecom-admin-model`: static source/binding audit; integration mutation/readback tests; real admin edit/publish/render/revert with no rebuild. This proves client autonomy better than merely searching for quoted strings. Current template copy/design literals require client-specific migration and must not be treated as already compliant.
<!-- /platform -->
<!-- platform:wordpress -->
# WordPress harness adapter

Read root AGENTS.md and `docs/architecture/module-contract.md`. The app is native WordPress/WooCommerce in a Composer-managed Bedrock runtime. `modules/*/module.json` owns composition contracts; the theme owns presentation; generated MU loaders are never edited directly. Client context lives only in `context/` and skills in `.agents/skills/`.

## Existing reusable surfaces

Use generated `context/knowledge/` inventory to select components, sections and commerce classes; do not reread all source per task or hardcode counts in prompts. `modules/components` provides native PHP/CSS components and Gutenberg inspectors, theme sections adapt live catalog data, and `modules/commerce/lib` owns commerce behavior. Use real manifests and implementation to establish current availability.

Native WP pages/posts/media/navigation, Site Editor styles, Woo products/orders/accounts and selected plugin admin screens are runtime sources of truth. `.agents`/`context` files guide development; they are not a replacement for client administration. New custom business/content/design settings need registered storage, a real authorized admin UI and connected runtime readers. PRD may require any service, not only commerce.

## Service ownership and limits

| Service | Existing foundation | Remaining client work |
|---|---|---|
| Storefront and content | Native theme, components, live sections, editor | Client data, responsive composition, editable branding |
| Cart/checkout/orders | Woo native blocks/forms and CRUD/HPOS | Gateway/shipping/tax setup, actual payment/provider verification |
| Forms/email/CRM | Selectable service modules | Recipient/provider setup, delivery/retry acceptance |
| SEO/search/media/redirects | Owning modules/native records | Client rules and end-to-end output verification |
| Analytics/consent | Selectable modules; provider can be none | Consent composition and real event evidence |
| Backup/CDN/cache | Config and local backup foundations | Scheduling/off-host retention, restore, infrastructure activation |
| Headless/mobile | Headless hooks/contracts | Consumer/frontend/native app and authenticated delivery |
| AI/MCP | Optional module foundations | Provider, authenticated transport, bounded tools and verification |
| Booking/membership/LMS/custom workflows | Native models plus evaluated plugins/custom modules | Requirement-specific selection, implementation and acceptance |

Discover plugins from official marketplaces and verify current vendor contracts/prices. Prefer minimum total cost among candidates meeting all mandatory requirements; no plugin list is universally preapproved. Build a custom module/distributable plugin when requirements demand it. Test actual services, coexistence and admin operation.

## Commands and evidence boundaries

```sh
python3 .agents/harness/cli.py init --client <id> --platform wordpress
python3 .agents/harness/cli.py scan
python3 .agents/harness/cli.py resume
python3 .agents/harness/cli.py validate
python3 .agents/harness/cli.py audit-editability --strict
bun run agency plan --config config/clients/<id>.json
bun run agency validate --config config/clients/<id>.json
bun run agency scaffold --config config/clients/<id>.json --out <new-client-path>
bun run check
bun run agency lint --all
bun run components:smoke
bun run components:gallery
bun run components:variants
bun run test:storefront
bun run test:commerce
```

Python 3 is required for harness/context generation. Docker/WP must run for component/runtime/storefront/commerce commands. Lint touched PHP with the matching PHP runtime. `bun run check` proves offline composition/component/parity/CLI checks; it does not prove browser, gateway, mobile or external service behavior. Record passed/failed/blocked/skipped distinctly.

Scaffolding copies `.agents`, creates a fresh context and regenerates source inventories for selected modules; it does not copy private template/client context or the entire vault. Reconcile selected-service documentation rather than implying omitted modules are installed. Do not use scaffold --force on an existing client. Separate repository, database, secrets and deployment are required for every unrelated client.

Brand tokens: generate the client fragment and pass it explicitly with --tokens to `packages/design-tokens/bin/apply-theme.mjs`. Inspect Global Styles overrides. Client-specific content/design must remain editable after delivery; static defaults are not runtime editability evidence.
<!-- /platform -->

## Per-client signature layer (agency-owned)

<!-- platform:shopify -->
The storefront's theme and style layer (`apps/storefront/app/tokens.css`, `app.css`, `components/sections/`) is owned by the design and implement stages for each client. Bespoke art direction lives in the client repository's signature layer:

- `apps/storefront/app/signature/signature.css`: imported last by `app/app.css` (the boilerplate ships it empty). Use it for `@font-face`, font and shape token overrides, motifs, dividers, marquees, stickers and colour-blocked cards.
- `apps/storefront/app/signature/*.tsx`: signature section components and SVG motif components. They receive merchant content (copy, media, products) as props from loaders, never as literals.
- `apps/storefront/public/signature/`: self-hosted font files and static motif artwork.

Declare these paths under `agency_owned` in `context/design/editability.json` (owner `agency`, category, paths, rationale, `merchant_field_ids`). The admin-editor gate does not apply to them. Copy, media, products, section order/visibility and a small palette stay merchant content in metaobjects/metafields or the embedded admin. Signature files must not carry content claims; `audit-editability` rejects reviews, ratings, prices, offers, urgency and signup-success text there.

## Existing checks

From the repository root, run affected checks rather than claiming all checks always execute:

```sh
bun run typecheck
bun run test
bun run build
bun run --cwd packages/components test:render
bun run --cwd packages/commerce-core test
bun run check:design-system
python3 shopify-vault/tools/wiki.py lint --strict
python3 shopify-vault/tools/wiki.py repo-audit
```

For selected admin extensions, from `apps/admin`:

```sh
bunx shopify app build --skip-dependencies-installation
```

`bun scripts/storefront-smoke.ts` requires public Storefront credentials and creates an unpaid cart; it does not prove checkout/order completion. `check:design-system` may exit zero while printing skip if the external design_system artifact is absent. Neither counts as full client verification. Build/typecheck/test evidence must be followed by selected browser, merchant, provider and device checks.

Current inspection shows fixed US/EN/mock fallback in shop configuration, missing customer-session coordination in cart handlers, development SQLite, placeholder Flow endpoint and minimal AI/UCP foundations. Treat these as scoped work when affected. Always reconcile with actual source before repeating dated gaps; the existing vault contains older findings already changed in code.

## Skill resources and workers

Simple stages normally need 0–1 supporting subfolders, medium 1–2, complex 2–3; at most four standard resource folders (`references`, `scripts`, `assets`, `agents`) when each serves a real purpose. These are suggested organization budgets, not runtime enforcement or mandatory empty folders. Each skill records its complexity.

Use 2–3 workers when tasks are independent, normally no more than five, exceptionally ten. Runtime capacity and the shared global worker lease cap take precedence. No nested spawning without coordinator accounting. Coordinator owns shared configuration, schemas, tokens, lockfiles and state. Independent paths/worktrees are merged sequentially and the integrated result is tested again.

## Primary references

Verify changing contracts and pricing when used: [Shopify App Store](https://apps.shopify.com/), [Shopify metaobjects](https://shopify.dev/docs/apps/build/metaobjects), [Shopify developer documentation](https://shopify.dev/docs), [Expo versioned documentation](https://docs.expo.dev/versions/). Marketplace pricing is researched per client; this pack does not select a universally cheapest app.
<!-- /platform -->
<!-- platform:wordpress -->
The client theme is owned by the design and implement stages. Its art direction lives in `wordpress/themes/<theme>/signature/` inside the client repository (the boilerplate ships `agency-block-theme` without one):

- `signature/signature.css`: enqueued automatically after the theme and storefront styles, front end and editor. Use it for `@font-face`, font and shape token overrides, motifs, dividers, marquees, stickers and colour-blocked cards.
- `signature/signature.php`: required automatically when present. Use it to register signature block styles, block patterns, section renderers or theme.json font families.
- `signature/fonts/`, `signature/svg/`, `signature/sections/`: self-hosted faces, motif artwork and signature section templates.

Declare these paths under `agency_owned` in `context/design/editability.json` (owner `agency`, category, paths, rationale, `merchant_field_ids`). The admin-editor gate does not apply to them. Copy, media, products, section order/visibility and the small Global Styles palette stay merchant content edited through Site Editor, blocks, Woo or settings screens. Signature files must not carry content claims; `audit-editability` rejects reviews, ratings, prices, offers, urgency and signup-success text there.

## Required three-layer editability gate

1. Static inventory and source review: map every merchant-content value to a source, admin surface and runtime reader; record agency-owned signature paths and justified constants separately.
2. Admin persistence/authorization: save and reload edits through actual screens/API, verify denied roles and validation.
3. Web/native propagation: observe saved changes at responsive widths/devices without rebuilding source; verify cache invalidation.

No client PRD is supplied with this reusable harness. Do not invent client services or claim the baseline is already free of hardcoded content. Each generated client must satisfy these gates and record evidence before release.
<!-- /platform -->

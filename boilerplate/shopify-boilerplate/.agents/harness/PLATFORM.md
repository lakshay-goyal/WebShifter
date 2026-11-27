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

## Per-client signature layer (agency-owned)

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

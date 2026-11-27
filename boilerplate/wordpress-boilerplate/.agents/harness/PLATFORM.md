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

## Per-client signature layer (agency-owned)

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

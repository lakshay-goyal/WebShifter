---
title: "Shared component package"
type: "repository"
updated: "2026-11-15"
status: "verified with evidence"
summary: "The reusable React library now has 28 patterns, shared art-direction recipes and a validated repeatable landing composition contract."
sources: []
repo_paths: ["packages/components/package.json", "packages/components/src/index.ts", "packages/components/src/styles.css", "packages/components/SPEC.md", "packages/components/SPEC-PATTERNS.md", "packages/components/scripts/smoke.tsx", "packages/design-tokens/tokens.json", "apps/storefront/app/tokens.css", "apps/storefront/app/app.css", "apps/storefront/app/routes/design-system.tsx"]
tags: ["shopify", "storefront", "ui", "repository"]
api_versions: []
---

# Shared component package

## What exists

`packages/components` (`@agency/components`) is a React implementation of the
agency design system. It is deliberately shadcn-shaped: `class-variance-authority`
recipes, `cn()` class merging, compound parts, `data-slot` attributes,
controlled/uncontrolled state, and caller-owned commerce behavior.

| Layer | Count | Examples |
|---|---|---|
| Actions, content, feedback, forms, navigation, overlays, commerce | 45 component families | `Button`, `Field`, `Alert`, `Tabs`, `Dialog`, `ProductCard` |
| Layout primitives | 6 | `Container`, `Stack`, `Cluster`, `Grid`, `Sidebar`, `Section` |
| Pattern compositions | 28 | `Hero`, `CollectionGrid`, `EditorialStory`, `PromoShowcase`, `LogoCloud`, `Marquee`, `ProductSpotlight`, `ProductComparison`, `ProductDetail`, `PurchaseOptions`, `ReviewsSection`, commerce/discovery/account patterns |

All public components are exported from `src/index.ts`. Each group also has a
barrel for narrower imports. `SPEC.md` and `SPEC-PATTERNS.md` are the build
contracts; they are the first files to read before adding components.

## Theming and reuse

`src/styles.css` defines a complete `--ui-*` token contract: surfaces, ink,
brand, status, borders, focus ring, elevation, control heights, motion, layout,
and density. Defaults chain to the host storefront's existing semantic tokens
(`--color-canvas`, `--color-primary`, `--color-surface`, `--color-on-surface`,
`--color-border-strong`, `--color-rating-star`, `--font-body`, `--radius`,
`--shadow-*`) and fall back to neutral values when used standalone.

The 0.5 refresh is mirrored here: warm canvas + white surfaces, hairline
`--ui-border` for cards and a stronger `--ui-input`/`--ui-border-strong` for
controls, dedicated `--ui-rating` text and `--ui-rating-star` fills, 8px
controls, 12px cards, 600-weight buttons and a 1px/3px + 12px/32px elevation
pair. `packages/design-tokens/tokens.json` is the cross-platform mirror of the
same semantic roles for non-DOM surfaces.

- Global override: set `--ui-*` on `:root`.
- Scoped override: set tokens on any subtree (`.client-brand { --ui-primary: … }`).
- Presets: `data-ui-theme="boutique|editorial|marketplace|b2b|dark"`.
- Density: `data-ui-density="compact"` lowers control heights and spacing.
- Per-instance override: component `className` is merged last through `cn()`.

This is what makes one package usable for a boutique, marketplace, editorial
brand, B2B catalogue or denser admin-adjacent task surface without forking
markup.

## Integration in this repository

The storefront consumes the package through the workspace:

- `apps/storefront/package.json` declares `"@agency/components": "workspace:*"`.
- `apps/storefront/app/app.css` imports `@agency/components/styles.css` and
  scans `packages/components/src` with Tailwind `@source`.
- `apps/storefront/app/routes/design-system.tsx` renders an internal,
  `noindex` gallery at `/design-system` with a live theme/density switcher.
- The gallery is presentation only. Example prices, orders and testimonials are
  clearly fictional; no cart mutation, auth or order action is simulated.

## Boundaries

- Web DOM only. React Native cannot consume these components; share token data
  through `packages/design-tokens` instead.
- No Node, Prisma, filesystem or Hydrogen server imports. Components are
  SSR-safe and use browser APIs only inside effects/handlers.
- No commerce logic. `ProductCard`, `CartItem`, `PurchasePanel` and
  `CartSummary` render supplied state and emit callbacks; canonical cart and
  checkout behavior stays with Hydrogen helpers.
- Admin embedded screens keep Polaris/App Bridge chrome. These components can
  style merchant-facing content but do not replace Polaris primitives.
- Theme presets are starting points, not client branding decisions; a real
  client still needs its own token values and visual QA.

## Verification

On 2026-11-07 the following passed locally:

```bash
bun run --cwd packages/components typecheck
bun run --cwd packages/components test:render   # 71 families SSR-rendered
bun run check:design-system                      # token parity with the sibling repo
bunx turbo run typecheck --filter=@agency/components --filter=@agency/storefront
bunx turbo run build --filter=@agency/storefront
```

`bun run check:design-system` reads `../design_system/tokens/resolved-design-tokens.generated.json`
(override with `DESIGN_SYSTEM_DIR`) and compares the agency-default light
roles with `apps/storefront/app/tokens.css`. It skips with a notice when the
sibling repository is absent, so it is safe in CI clones that only contain this
repository.

The storefront build emits the package's Tailwind utilities and theme layer
(`--ui-*` occurrences are present in the built CSS). This proves compilation and
SSR rendering, not visual correctness on every browser. Manual review of
`/design-system` across themes, densities, 320px widths, keyboard navigation and
reduced motion remains required before client delivery.

## Expressive composition and contracts (2026-11-15)

Eleven reusable families bridge editorial, campaign and product-decision work:
CollectionGrid, EditorialStory, PromoShowcase, LogoCloud, Marquee, Newsletter,
ProductSpotlight, ProductComparison, ProductDetail, PurchaseOptions and
ReviewsSection. They accept caller-owned data/slots and preserve loading/error/
empty, native radios, logical mobile order and reduced-motion controls. No selling
plan, review, provider form or commerce mutation is fabricated.

`contracts/commerce-ui.json` version 2 maps native variants and explicit movement
semantics to the sibling WordPress library; `contracts/composition-recipes.json`
adds restrained editorial, playful campaign, dense marketplace and fashion story
sequences. These recipes are generation handoff, not final client brands. Read
`docs/architecture/expressive-commerce.md` for asset rights and art-direction rules.

`apps/storefront/app/components/sections/home-sections.tsx` replaces the home-only
three-key map with a registry consuming `parseHomeLayout()` from commerce-core.
The published setting accepts either legacy CSV or a bounded version-1 JSON object
with stable unique IDs, independent variants/content, repeated families and
visibility. URL/media/type/item validation and a 24-section/24-item bound run before
publish and render. Existing settings keys and persistence remain compatible; no
runtime definition migration was introduced by this change. Products/collections
remain bounded loader data, not component-fetched data.

The isolated preview now renders restrained and expressive full compositions in
addition to the original Hero/ProductGrid fixtures. On 2026-11-15, Playwright
Chromium completed 64 fixture assertions at 320/768/1440 widths including all new
families, controllable Marquee motion, computed tokens, overflow, focus and reduced
motion. This is fixture evidence, not an aesthetic approval or live-store test.

## Remaining limits

- The structured admin setting is validated JSON, not a complete visual section
  builder or secure public draft-preview service. Real owner/readback remains a
  client acceptance gate.
- Native mobile has its own composition; web section order is not a native app.
- `apps/storefront/app/components/*` still contains earlier storefront-specific
  components intentionally migrated incrementally. No global PDP/cart rewrite is
  implied by the new presentational patterns.
- Recipes and contracts cannot judge art direction, supply original assets or
  certify a store/provider. Client-specific browser and purchase evidence remains
  required.

## Related notes

[[01-Repository/Code Map]] · [[03-Storefront/UI and Design Consistency]] · [[02-Architecture/Runtime Boundaries]] · [[03-Storefront/Accessibility]]

## Repository evidence

- [packages/components/package.json](../../packages/components/package.json)
- [packages/components/src/index.ts](../../packages/components/src/index.ts)
- [packages/components/src/styles.css](../../packages/components/src/styles.css)
- [packages/components/SPEC.md](../../packages/components/SPEC.md)
- [packages/components/scripts/smoke.tsx](../../packages/components/scripts/smoke.tsx)
- [apps/storefront/app/app.css](../../apps/storefront/app/app.css)
- [apps/storefront/app/routes/design-system.tsx](../../apps/storefront/app/routes/design-system.tsx)

---
title: "Shared component package"
type: "repository"
updated: "2026-11-08"
status: "verified with evidence"
summary: "The workspace now has a reusable shadcn-style React UI package that implements the agency design system for storefront and other web surfaces."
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
| Pattern compositions | 17 | `Hero`, `PricingComparison`, `PurchasePanel`, `ProductGrid`, `Faq`, `TrustSignals`, `CollectionFilters`, `CartSummary`, `OrderStatus`, `AuthForm`, `ConsentBanner` |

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

## Gaps

- No visual regression or screenshot suite; the route is a manual gallery.
- No component is consumed by the admin or mobile app yet.
- No Storybook or isolated docs site; `SPEC*.md` and the gallery are the current
  documentation.
- `apps/storefront/app/components/*` still contains earlier storefront-specific
  components. They were intentionally not rewritten, so the package can be
  adopted incrementally without destabilizing cart/product routes.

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

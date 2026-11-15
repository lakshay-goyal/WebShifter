---
title: "UI and design consistency"
type: "topic"
updated: "2026-11-15"
status: "guidance"
summary: "Use the shared @agency/components package and synchronized semantic tokens to keep UI and commerce contracts consistent."
sources: ["hydrogen-products", "hydrogen-cart", "polaris"]
repo_paths: ["apps/storefront/app/tokens.css", "apps/storefront/app/app.css", "apps/storefront/app/routes/design-system.tsx", "apps/storefront/app/components/ProductCard.tsx", "apps/storefront/app/root.tsx", "packages/components/src/index.ts", "packages/components/src/styles.css", "packages/design-tokens/tokens.json", "apps/mobile/App.tsx"]
tags: ["shopify", "storefront"]
api_versions: []
---

# UI and design consistency

## Actual token ownership

The storefront imports Tailwind then `tokens.css` from `app.css`. Web styling defines surfaces, text, interactive states, sale/status colors, typography, layout, and drawer classes. The current web brand is the design-system agency-default evergreen (`#126747`) on a warm canvas (`#f8f7f3`) with white surfaces; hairline card borders and a stronger control border are separate roles. System fonts (Inter first when installed) are intentional in the current token file.

`packages/design-tokens/tokens.json` mirrors the same semantic roles (canvas, surface, text, muted, border, border-strong, action, sale, rating/rating-star) for native and other non-DOM consumers. The Expo app imports it through `@agency/design-tokens`, so native surfaces (canvas, card border, action button, muted/error text, control radius) now read the same values as the storefront instead of hardcoding a near-match. It is a data mirror, not an automatic generator. CSS consumers read `--color-*` in the storefront and `--ui-*` in `@agency/components`; all three now resolve to the same contract, so a brand change still starts from the `--color-primary` knob and the token file.

`packages/components` (`@agency/components`) is the shared React UI layer. Its `styles.css` defines `--ui-*` tokens that chain to the storefront semantic tokens and can be overridden globally or per subtree. It ships 45 component families, six layouts and twenty-eight patterns, plus opt-in genre presets and a compact density. The storefront gallery at `/design-system` renders the package through the real Tailwind pipeline. See [[01-Repository/Shared Component Package]].

## Component generation rules

- Prefer `@agency/components` primitives for new React surfaces instead of adding another local card, button, badge or form control.
- Reuse semantic classes such as `bg-surface`, `text-on-surface`, `text-on-surface-secondary`, `border-border`, `rounded-button`, and existing `type-*` typography for page-level chrome.
- Keep Shopify fixed payment branding where required; do not recolor provider marks as ordinary primary buttons.
- Reuse existing product/card fragments, providers, cart/search drawer helpers, and shop layout data. Never duplicate a root catalog fetch merely to render a badge or logo.
- Represent loading, empty, disabled, sold-out, pending, error, and success explicitly. Commerce success comes from returned API state.
- Use the selected variant for price, availability, image, and add-to-cart identity. A card's minimum price is not a guarantee that every variant costs that amount.
- Keep native styling/platform components, admin Polaris, and extension web components in their supported environments; shared brand semantics do not mean shared DOM/CSS.

## Cross-surface brand change

Before changing tokens, list web CSS semantic names, native values, and shared JSON roles. Choose a canonical semantic contract and mapping strategy, then update all authorized surfaces together with visual QA. Do not overwrite working web styles just because the package is named `design-tokens`. Avoid changing React versions as part of a branding task.

## Acceptance

Compare at mobile/tablet/desktop widths with real long titles, absent images, zero results, sale/no-sale, mixed variant availability, and different currencies. Test keyboard/focus/reduced motion and preserve the main landmark/skip link. Check [[03-Storefront/Media and Performance]] before adding heavy animation, fonts, or image libraries.

## Related notes

[[03-Storefront/Accessibility]] · [[03-Storefront/Products and Variants]] · [[09-Playbooks/Build a Storefront Component]] · [[01-Repository/Shared Component Package]]

## Official sources

- [hydrogen-products](https://shopify.dev/docs/storefronts/hydrogen/products) · [[90-Sources/hydrogen-products]]
- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]
- [polaris](https://shopify.dev/docs/api/polaris) · [[90-Sources/polaris]]

## Repository evidence

- [apps/storefront/app/tokens.css](../../apps/storefront/app/tokens.css)
- [apps/storefront/app/app.css](../../apps/storefront/app/app.css)
- [apps/storefront/app/routes/design-system.tsx](../../apps/storefront/app/routes/design-system.tsx)
- [apps/storefront/app/components/ProductCard.tsx](../../apps/storefront/app/components/ProductCard.tsx)
- [packages/components/src/index.ts](../../packages/components/src/index.ts)
- [packages/components/src/styles.css](../../packages/components/src/styles.css)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [packages/design-tokens/tokens.json](../../packages/design-tokens/tokens.json)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)

## Client-specific design gate (2026-11-11)

Harness v2.1.1 requires `.agents/harness/DESIGN.md` and the client-bound design
contract before approval. Audience evidence, gender relevance (separate from product
genre), non-color brand choices, actual adapter parameters and responsive/state
proof participate in design and delivery gates. See `docs/architecture/design-system-audit.md`
for closure of the adapter/token-hook findings and scoped runtime/browser evidence.
Client-specific approval and live provider acceptance remain per-project gates.

## Expressive library and structured home (2026-11-15)

Added editorial/campaign/product-decision families and four art-direction recipes
rather than expanding only paint variants. The home accepts validated version-1
JSON with stable unique section IDs and repeated families while retaining legacy
CSV. `HomeSections` maps real product/collection loader data and caller content to
shared patterns. Variant mappings are executable contracts in both component
libraries; limits, unsafe URLs and fake provider forms are rejected. The Admin
continues using owner-scoped draft/published/previous settings. Version 2.2 of the
harness additionally requires exact moodboard path/hash observations, one primary
direction and human approval of rendered desktop/mobile Hero + product/collection
grid before remaining page generation. See `docs/architecture/expressive-commerce.md`
and [[01-Repository/Shared Component Package]].

## Component audit closure (2026-11-11)

Resolved the audited Hero layout/tone differences through a tested shared intent
contract and native slot mappings; exposed the fixed Hero/Button values as tokens;
documented consumed hooks across all WordPress families; and added explicit
ProductGrid request states. See `docs/architecture/design-system-audit.md` and the
component package README for regression commands and browser fixture scope.

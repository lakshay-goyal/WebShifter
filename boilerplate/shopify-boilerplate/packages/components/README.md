# @agency/components

A shadcn-style React component library for every React surface in the Shopify
starter: Hydrogen storefront, embedded admin app, marketing pages and future
customer-facing tools. It is the React implementation of the agency design
system at `../../design_system` (outside this repository).

- **Variants, not forks.** Every component exposes `cva` variants, sizes,
  tones, states and slots so one component serves boutiques, marketplaces,
  editorial brands, B2B catalogues, subscription stores and dashboards.
- **Themeable.** All paint, radius, type, elevation and motion come from
  `--ui-*` custom properties defined in `styles.css`.
- **Accessible and SSR-safe.** Native elements first, real keyboard behavior,
  no browser APIs during render, no Node-only imports.
- **Dependency-light.** React + `class-variance-authority` + `clsx` +
  `tailwind-merge` only. Inline SVG icons ship with the package.

## Install in another workspace app

```jsonc
// package.json
{
  "dependencies": {
    "@agency/components": "workspace:*"
  }
}
```

Then make Tailwind scan the package and load the theme layer:

```css
/* app.css */
@import "tailwindcss";
@import "@agency/components/styles.css";

@source "../../../packages/components/src";
```

The `@source` path is relative to your CSS file. Adjust it for the app's depth.
The package theme falls back to neutral values but automatically chains to a
host's `--color-primary`, `--color-surface`, `--color-on-surface`,
`--font-body`, `--radius`, `--shadow-*` and status tokens when they exist.

## Use

```tsx
import { Button, ProductCard, Price, Badge } from "@agency/components";

<Button variant="express" size="lg" block>
  Buy it now
</Button>;

<ProductCard
  variant="editorial"
  href={`/products/${product.handle}`}
  image={{ src: product.image.url, alt: product.image.altText ?? "" }}
  title={product.title}
  vendor={product.vendor}
  price={<Price amount={product.price} compareAt={product.compareAtPrice} />}
  badges={<Badge tone="success">In stock</Badge>}
/>;
```

Every component accepts `className`, forwards a ref where a DOM node exists,
and merges caller classes with `cn()` so overrides win.

## Theming

Override tokens globally:

```css
:root {
  --ui-primary: #0f766e;
  --ui-primary-foreground: #ffffff;
  --ui-radius: 0.25rem;
  --ui-font-heading: "Fraunces", serif;
}
```

Or scope a theme to one section:

```css
.theme-editorial {
  --ui-primary: #111111;
  --ui-radius: 0;
  --ui-font-heading: "Playfair Display", serif;
  --ui-shadow-md: none;
}
```

Dark surfaces are opt-in; add `data-ui-theme="dark"` to `<html>` or a subtree.
Host applications remain in charge of when dark mode applies.

## Catalog

| Group | Components |
| --- | --- |
| Actions | Button, ButtonGroup, Link, IconButton |
| Content | Badge, Avatar, Icon, Image, Card, Accordion, Divider, List, Stat, Table |
| Feedback | Alert, Toast, Progress, Skeleton, EmptyState |
| Forms | Field, TextInput, Textarea, Select, Checkbox, Radio, Switch, FileInput, Range, DateInput, SearchInput |
| Navigation | Header, Breadcrumbs, Pagination, Tabs, DisclosureNav, Stepper |
| Overlays | Dialog, Drawer, Tooltip |
| Commerce | Price, Rating, QuantitySelector, VariantPicker, ProductCard, CartItem, DeliveryPromise |
| Layouts | Container, Stack, Cluster, Grid, Sidebar, Section |
| Patterns | Hero, FeatureGrid, PricingComparison, SiteFooter, Testimonial, PurchasePanel, ProductGrid, CollectionFilters, CartSummary, MediaGallery, OrderStatus, FormValidation, AuthForm, DashboardToolbar, ConsentBanner, Faq, TrustSignals, CollectionGrid, EditorialStory, PromoShowcase, LogoCloud, Marquee, Newsletter, ProductSpotlight, ProductComparison, ProductDetail, PurchaseOptions, ReviewsSection |

## Art-direction families and recipes

The expanded patterns cover both expressive landing pages and different PDP
structures without moving platform behavior into presentation components:

| Family | Composition choices | Adapter-owned content and behavior |
| --- | --- | --- |
| CollectionGrid | grid, mosaic, rail, minimal | Collection summaries, valid links, counts and original media |
| EditorialStory | alternating, stacked, editorial | Story blocks, media, calls to action and logical reading order |
| PromoShowcase | split, overlay, banner | Verified campaign/offer copy, media, actions and legal terms |
| LogoCloud | grid, rail, inline | Licensed retailer/press logos and accessible names |
| Marquee | static, scroll, opt-in motion | Benefit messages; motion has pause/resume and reduced-motion handling |
| Newsletter | inline, split, card | Provider-owned form, consent/privacy copy and result behavior |
| ProductSpotlight | split, stacked, editorial | Live product media, facts, specifications and purchase/actions |
| ProductComparison | table, cards | Two to four products and keyed fact values; unknown is explicit |
| ProductDetail | split, stacked, editorial | Breadcrumbs, media, info/purchase, details and recommendations |
| PurchaseOptions | radio-cards, compact | Real option IDs/plans, prices, selection and disabled state only |
| ReviewsSection | summary, cards, editorial | Genuine aggregates/distributions/reviews and all request states |

`contracts/commerce-ui.json` is the version-2 shared intent contract used by the
React and WordPress contract checks. `contracts/composition-recipes.json` gives
four deliberately different starting sequences: restrained editorial, playful
campaign, dense marketplace and fashion story. They are not brands or themes and
contain no copy. Pick one direction from the client brief, replace every fixture,
supply genuine media/data/providers, and compose a small client-specific signature
section rather than averaging every recipe.

The isolated preview renders restrained and expressive compositions from the same
production sources, including narrow-screen fallbacks and controllable motion.
UI changes must still be approved against the client's actual assets and content.

## Conventions

- `data-slot` identifies every rendered part.
- `data-variant`, `data-size`, `data-state` and `data-tone` mirror visual state.
- Interactive components accept controlled and uncontrolled props.
- Loading uses `aria-busy`; invalid controls use `aria-invalid`.
- `Button` defaults to `type="button"`; pass `type="submit"` explicitly.
- Commerce components render what they are given. They never fetch, mutate a
  cart or imply a successful purchase.

## Verification

```bash
bun run typecheck
bun run test          # SSR-renders 82 primitive, layout and pattern families
bun run test:render   # same check, explicit name for local use
```

The package is also rendered by the storefront showcase route at
`/design-system` so visual and responsive checks happen inside the real
Hydrogen + Tailwind pipeline. That route is `noindex` and demonstrates the
default, boutique, editorial, marketplace, B2B, dark and compact variants of
the same markup.

## Using it outside the storefront

The package has no Node or Hydrogen imports, so any React app in the workspace
can add it:

```jsonc
{ "dependencies": { "@agency/components": "workspace:*" } }
```

- **Admin app:** keep Polaris for embedded App Bridge chrome; use these
  components for merchant-facing content that must match the agency brand.
- **Marketing or docs apps:** import `styles.css`, add the `@source` path, and
  choose a `data-ui-theme` preset.
- **React Native:** components are DOM-based and do not run in React Native.
  Share the token contract as data instead; `packages/design-tokens` remains the
  cross-platform token source.

## Client design accountability

Follow [the client design contract](../../.agents/harness/DESIGN.md). Shared
components retain stable behavior; choose their supported parameters, semantic
tokens, slots and section compositions from each client brief. Cross-platform
behavior maps do not imply identical prop names or variant availability.

## Audit closure and browser acceptance

See `contracts/commerce-ui.json` for canonical Hero options and native prop/slot
mappings. Hero supports split/centered/overlay/minimal/compact and
transparent/surface/muted/brand tones. WordPress keeps its legacy soft/contrast
aliases. ProductGrid composes loading/error/empty/ready in that order, with
1–12 skeletons; the caller owns requests and recovery actions.

Hero tuning uses the platform prefix `--ui-hero-*` (React) or
`--agency-ui-hero-*` (WordPress): `title-size`, `title-size-<variant>`, `title-font`,
`title-weight`, `title-leading`, `title-tracking`, `title-width`, `description-size`,
`description-leading`, `description-width`, `padding`, `gap`, `media-radius`,
`media-ratio`, `min-height`, `overlay`. Inline fallbacks keep these values themeable
on a client or section wrapper. WordPress's generated catalog lists all supported
hooks; all 77 manifests now document consumed hooks. React Button adds
`--ui-button-height`, `--ui-button-padding-x/y`, per-size `--ui-button-padding-x/y-<size>`,
`--ui-button-font-size`, `--ui-button-font-weight` and `--ui-button-gap`. Native
WordPress Button uses its existing `--agency-ui-button-min-block-size`,
`padding-x/y`, `font-size`, `font-weight` and `gap` hooks.

Run `bun run check:design-system` at repository root for contract regressions.
The browser runner accepts `PLAYWRIGHT_MODULE` (package name or absolute module
path), optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, `UI_PREVIEW_URL` and
`UI_ARTIFACTS`. Install Playwright in a temporary tooling directory if it is not
already available. Browser output is fixture-scoped, not live payment proof.

Run `bun run preview` here to start the isolated UI at `http://127.0.0.1:4176`
using the workspace storefront's Vite/Tailwind dependencies. Then run
`node scripts/browser-check.mjs`. The preview exercises real production components
with explicit local fixture states and scoped brand themes; it never modifies a store.

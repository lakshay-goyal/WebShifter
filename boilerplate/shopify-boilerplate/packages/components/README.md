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
| Patterns | Hero, FeatureGrid, PricingComparison, SiteFooter, Testimonial, PurchasePanel, ProductGrid, CollectionFilters, CartSummary, MediaGallery, OrderStatus, FormValidation, AuthForm, DashboardToolbar, ConsentBanner, Faq, TrustSignals |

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
bun run test          # SSR-renders 71 primitive, layout and pattern families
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

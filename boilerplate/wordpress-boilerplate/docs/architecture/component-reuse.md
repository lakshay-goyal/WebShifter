# Reusing WordPress components across clients

Reviewed against the local Shopify component source on 2026-11-15. WordPress
ships **84 component families** with **547 props, 594 content slots and 958
documented CSS hooks**. Every family exposes multiple appearance/layout options.
The manifest is the public parameter contract; PHP, Gutenberg and server-rendered
editor previews consume the same renderer. This is the native WordPress equivalent
of choosing props on a shared shadcn component.

## Choose parameters at the right level

| Level | Change here | Example |
| --- | --- | --- |
| Whole client | Client composition `settings.components` and `presets.components` | Luxury palette, display font, compact spacing, sharp controls |
| Page or section | Wrapper `data-agency-ui-*` scopes | Editorial campaign inside a neutral store |
| Component instance | PHP arguments or Gutenberg Appearance controls | `product-card` editorial, `button` outline, `faq` split |
| Exact value | Instance `variables` object or scoped CSS selector | Button radius or gallery gap |
| Content and live data | Content slots; service adapters for live commerce | Real product price, real review data, client-supplied testimonials |

Client settings control branding; component props choose structure and state.
A theme preset does not select every component's layout automatically. Choose those
props in the page template/pattern or save them in Gutenberg. Do not fork renderer
markup for each niche.

```json
{
  "name": "example-luxury",
  "extends": "../../agency.config.json",
  "presets": { "components": "luxury" },
  "settings": {
    "components": {
      "density": "spacious",
      "radius_scale": "sharp",
      "accent_color": "#27211c",
      "accent_hover_color": "#15120f"
    }
  }
}
```

```php
echo agency_component('product-card', [
    'variant' => 'editorial',
    'title' => $product_title,
    'url' => $product_url,
]);

echo agency_component('button-group', [
    'variant' => 'separated',
    'direction' => 'horizontal',
    'size' => 'lg',
    'label' => 'Product actions',
    'buttons' => [
        ['label' => 'View collection', 'url' => '/shop/'],
        ['label' => 'Contact us', 'url' => '/contact/', 'variant' => 'outline'],
    ],
]);

echo agency_component('faq', [
    'variant' => 'split',
    'title' => 'Your questions',
    'items' => $client_questions,
    'variables' => ['--agency-ui-faq-gap' => '3rem'],
]);
```

Use `agency_commerce_render()` / `agency_storefront_render()` for live WooCommerce
sections. Standalone UI components present caller-supplied data. An appearance
state never records a purchase, grants consent or submits a real form by itself.
The `agency-ui/*` blocks expose every manifest prop; live `agency-storefront/*`
adapters expose their own supported subset. Consult their section contract before
assuming that a standalone prop also applies to a native Woo template.

## Useful starting combinations

| Client or niche | Brand settings | Component choices |
| --- | --- | --- |
| Fashion / editorial | `editorial`, spacious | Editorial product cards, split FAQ, quote testimonials |
| Premium / interiors | `luxury`, sharp | Bordered features, featured media gallery, plain trust signals |
| Consumer / playful | `playful`, rounded | Feature cards, card testimonials, reassurance band |
| B2B / dense catalogue | `compact` preset | Horizontal product cards, compact toolbar, pricing table |
| Service / subscription marketing | Neutral or editorial | Pricing cards/compact/table, split FAQ, grouped enquiry links |

These are composition examples. Supply actual copy, product data, images, policies
and plan information for the client.

## Gaps closed in this review

Existing action, form, content, navigation and commerce primitives already had
multiple variants. Several patterns had only tone/alignment or a column count.
The following additions retain the old default presentation:

| Component | Default | Available variants |
| --- | --- | --- |
| `button-group` (new) | `separated` | `separated`, `attached`; horizontal/vertical, alignment, size, disabled |
| `feature-grid` | `minimal` | `minimal`, `cards`, `bordered`, `icon-left`; automatic or 1–4 columns |
| `faq` | `stacked` | `stacked`, `split` |
| `testimonial` | `quote` | `quote`, `card` |
| `trust-signals` | `plain` | `plain`, `band`; automatic or 1–4 columns |
| `pricing-comparison` | `cards` | `cards`, `table`, `compact` |
| `media-gallery` | `grid` | `grid`, `stacked`, `featured` |
| `reviews-summary` | `standard` | `standard`, `cards`, `compact` |
| `shop-toolbar` | `default` | `default`, `compact`, `panel`; sticky remains independent |

Equivalent families can have different names/parameters across platforms. The
mapping in `config/storefront-parity.json` tracks these differences (for example
Shopify CollectionFilters → WordPress product-filters). It establishes family
coverage, not an identical React API or identical interactive behavior. WordPress
media-gallery uses native image layouts; Shopify's selected thumbnail interaction
is different. WordPress order-list is an order-status family counterpart, not a
shipping-event timeline. Dialog/drawer focus management remains application-owned.

## Discover and verify

The generated [component catalogue](../../modules/components/docs/COMPONENT-CATALOG.md)
now lists allowed values and defaults for every parameter, including layout axes.
To compare layouts locally, open `/design-system/`, select a component, theme and
density, and choose Preview. The choices affect the preview only. Example:
`/design-system/?ui_component=feature-grid&ui_theme=luxury&ui_density=spacious`.
The gallery is already excluded from indexing by the theme.

```sh
bun run components:check:strict
bun run components:catalog
bun run agency sync
bun run components:smoke
bun run components:gallery
bun run components:variants
bun run check
```

The variant test exercises every enum option, both boolean values, numeric bounds
and every manifest example through PHP and serialized Gutenberg content. It also
checks invalid PHP enum fallback and nested button-group behavior. These are
rendering and parameter-contract checks; they do not prove every cross-product of
options, keyboard interaction, or every responsive visual combination. Review the
chosen client composition in the editor and frontend before delivery.

The design audit is now closed; see [the closure report](design-system-audit.md).
All component families document consumed token hooks; canonical Hero options and
ProductGrid states have contract and browser regressions.

## Expressive commerce expansion

The shared version-2 contract and four composition recipes live in
`modules/components/contracts/`. Use them with the recipe names in the design
brief; do not imply that recipe selection alone generates appropriate assets or
brand identity. New editorial, campaign, logo, ribbon, product spotlight,
comparison, purchase-option and reviews families are standard dynamic blocks.
Existing collection, promo and newsletter components are default-compatible and
now expose richer layouts.

Live theme sections use the same shared renderers rather than bespoke happy-path
markup. Product grids accept `grid`, `list` and `rail` (mapped to the native
`carousel` renderer); collection grids support `grid`, `mosaic`, `rail` and
`minimal`; Hero supports all five shared layouts. Product spotlight accepts
`productId` and resolves catalog media, attributes and price strings through
`Templates::productSpotlight()`. Empty review/provider data must stay empty until
a genuine source is configured. Native Woo purchase, variation and checkout
behavior remains authoritative.

---
title: "Agency UI Components service"
type: "reference"
updated: "2026-11-15"
status: "repository-observation"
summary: "Theme-agnostic component package: 84 families plus shared composition recipes exposed as PHP renderers, dynamic Gutenberg blocks and scoped CSS-variable stylesheets."
sources: []
repo_paths: ["modules/components/module.json", "modules/components/README.md", "modules/components/components.php", "modules/components/docs/COMPONENT-CATALOG.md"]
tags: ["wordpress", "05-services", "design-system", "components"]
api_versions: []
---

# Agency UI Components service

## Responsibility and activation

`components` ports the Starter Shifter design-system component library into the
boilerplate as a reusable presentation package. Every component has one
`component.json` contract, one `render.php` template and one scoped `style.css`.
The package exposes three consumers:

1. **PHP**: `agency_component( 'button', [ ... ] )` for service blocks, patterns
   and theme templates.
2. **Editor**: one dynamic block per component under **Agency UI Components**
   (`agency-ui/button`, `agency-ui/card`, `agency-ui/price`, ...).
3. **CSS**: `--agency-ui-*` semantic tokens and `--agency-ui-<id>-*` component
   hooks, plus theme, density, radius, dark and motion presets.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime
manifest default `enabled`: `true`. Selection, resolved enabled value, installed
plugin, external credentials and runtime verification remain separate gates.

Hard module dependencies: `core`. Recommends: `blocks`, `accessibility`.
WordPress plugin dependencies and Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect
`bun run agency show components` and the selected composition.

| Key | Type | Default | Constraints / environment | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` | — | Load the registry, renderer, styles and blocks |
| `enable_blocks` | boolean | `true` | — | Register one dynamic block per component |
| `category` | string | `"agency-ui"` | sanitised | Gutenberg category slug |
| `theme_preset` | string | `"inherit"` | `inherit`, `neutral`, `editorial`, `warm`, `luxury`, `playful`, `contrast`, `dark` | Personality preset |
| `color_mode` | string | `"light"` | `light`, `dark`, `auto` | Semantic colour layer |
| `density` | string | `"comfortable"` | `comfortable`, `compact`, `spacious` | Control heights, padding, gaps |
| `radius_scale` | string | `"inherit"` | `inherit`, `sharp`, `soft`, `rounded`, `pill` | Global corner treatment |
| `accent_color` | string | `""` | CSS colour | Override action colour |
| `accent_hover_color` | string | `""` | CSS colour | Override action hover |
| `surface_color` | string | `""` | CSS colour | Override surface |
| `text_color` | string | `""` | CSS colour | Override text |
| `font_family` | string | `""` | CSS font stack | Override body font |
| `heading_font_family` | string | `""` | CSS font stack | Override display font |
| `motion` | string | `"full"` | `full`, `reduced`, `none` | Transitions and animation |
| `load_styles` | boolean | `true` | — | Register base and component styles |
| `load_mode` | string | `"per-component"` | `per-component`, `bundle` | Style loading strategy |
| `editor_preview` | boolean | `true` | — | Server-rendered editor previews |

## Presets

- `default`: inherits the active palette, comfortable density, theme radii.
- `editorial`: serif display type, tighter radii, calm spacing.
- `luxury`: sharp geometry, display serif, reduced motion.
- `playful`: rounded, high-energy consumer controls.
- `compact`: dense dashboards and B2B ordering.
- `dark`: dark semantic layer.

Preset token values live in `modules/components/tokens/presets.json`. The same
scopes are available without PHP through `data-agency-ui-theme`,
`data-agency-ui-density`, `data-agency-ui-radius`, `data-agency-ui-mode` and
`data-agency-ui-motion`, or their matching classes.

## Component catalogue

The package covers the full design-system component set. The generated
[component catalogue](<../../modules/components/docs/COMPONENT-CATALOG.md>) lists every block, prop and slot.

| Category | Components |
|---|---|
| Actions | `button`, `button-group`, `icon-button`, `link` |
| Forms | `field`, `text-input`, `textarea`, `select`, `checkbox`, `radio`, `switch`, `file-input`, `range`, `date-input`, `search-input` |
| Navigation | `header`, `breadcrumbs`, `pagination`, `tabs`, `disclosure-nav`, `stepper` |
| Feedback | `alert`, `toast`, `progress`, `skeleton`, `empty-state` |
| Content | `badge`, `avatar`, `icon`, `image`, `card`, `accordion`, `divider`, `table`, `stat`, `list` |
| Overlays | `dialog`, `drawer`, `tooltip` |
| Commerce | `price`, `rating`, `quantity-selector`, `variant-picker`, `product-card`, `cart-item`, `delivery-promise` |
| Sections | `announcement-bar`, `category-nav`, `site-footer`, `product-grid`, `shop-toolbar`, `product-filters`, `product-detail`, `reviews-summary`, `cart-drawer`, `order-summary`, `order-list`, `checkout-form`, `auth-form`, `account-nav` |

Every component is available through all three consumers. Commerce components
are presentation only; WooCommerce CRUD/HPOS remains the source of truth for
prices, stock, carts and orders. The 14 section components compose those
primitives into complete storefront regions and accept the same manifest-driven
props, slots and CSS-variable tuning as every other block. The [[05-Services/commerce]]
service maps live store data onto them through `agency_commerce_render()`.

## Default visual contract

The default token layer follows the sibling Shopify agency design system:
warm canvas, white surfaces, evergreen action colour, Inter, an 8px control
radius and a 12px card radius. `modules/components/assets/base.css` exposes
`--agency-ui-color-rating-ink` and `--agency-ui-color-rating-star` as separate
roles, and the cart drawer uses an inline-size container query so a cart line
stacks its actions instead of squeezing the title on a wide desktop viewport.
Client settings and presets can still override every value; the catalogue is
not locked to one brand.

## Runtime architecture

`Registry` loads `components/*/component.json`; `Renderer` merges defaults,
normalises types, validates enums, builds `data-*` attributes and safe CSS
variables, and includes `render.php`; `Blocks` registers `agency-ui/<id>` with
attributes derived from props and slots; `Assets` registers the base token layer,
one stylesheet per component and the shared editor script. `Settings` turns
client settings into `:root` custom properties and scoped preset selectors.

`assets/editor.js` registers every block and generates inspector controls from
the manifest. Each block preview uses `ServerSideRender`, so the editor shows the
real PHP output. No build step or per-component JavaScript exists.

## Tuning and extension

- Add a component by adding `components/<id>/` with the three files and running
  `node bin/components.mjs check --strict` and `catalog`.
- Add an icon to `src/Icons.php`; it appears in every icon control.
- Add a personality to `tokens/presets.json` and the `theme_preset` enum.
- Every block also accepts an appearance-level `variables` JSON object for
  one-off `--agency-ui-*` overrides.
- Service blocks that render components should declare
  `"requires": ["components"]` and call `agency_component()` rather than copying
  markup.

## Cross-service consequences

Provides the presentation contract used by every service and the theme. Disabling
it removes all component blocks and the PHP helper (calling the helper without
the module is a fatal `undefined function`, so dependent service blocks must
declare the requirement). Stored `agency-ui/*` blocks render empty custom HTML
when the service is absent because dynamic block rendering is unavailable.

## Verification specific to this service

- `node bin/components.mjs check --strict`
- `node bin/components.mjs catalog`
- `bun run agency lint components` and `bun run blocks:validate`
- PHP lint for every file under `modules/components`
- `bun run components:smoke` after sync: renders every component and every block
- `bun run components:gallery` after sync: renders all blocks through `do_blocks`
- Browser check for responsive layout, focus states, contrast and editor previews

The smoke scripts exercise structural rendering. A Playwright/Chromium pass at
1440, 768 and 390 px found no console/page errors, failed requests, horizontal
overflow or axe-core WCAG 2 A/AA violations. This is a first-pass review, not a
replacement for a full editor interaction test or WooCommerce cart/checkout
testing.

## Operator reference

The package README documents the settings, presets, PHP API, editor usage, CSS
variable scopes, extension workflow and loading modes. The component contract
documents the renderer variables, escaping rules and dead-prop check.

## Repository evidence

- [module.json](<../../modules/components/module.json>)
- [components.php](<../../modules/components/components.php>)
- [README](<../../modules/components/README.md>)
- [component catalogue](<../../modules/components/docs/COMPONENT-CATALOG.md>)
- [component contract](<../../modules/components/docs/COMPONENT-CONTRACT.md>)
- [tokens/presets.json](<../../modules/components/tokens/presets.json>)
- [assets/base.css](<../../modules/components/assets/base.css>)
- [bin/components.mjs](<../../bin/components.mjs>)

## Storefront expansion (2026-11-11)

The initial storefront expansion contained 74 components (480 props, 517 slots), adding Container, Stack, Cluster, Grid, Section, Sidebar and nine content/storefront patterns. The `storefront` product-card variant follows Shopify's product-first media/title/price layout. See [[01-Repository/Storefront Parity]] and the generated component catalogue.


Current commerce integration and verification: [[01-Repository/Storefront Parity]]. Read the owning module README and [ecommerce coverage](../../docs/architecture/ecommerce-features.md) for the native section, class, checkout and client-reuse contracts.


## Component reuse audit (2026-11-11)

The registry now contains **77 components, 501 props, 529 slots and 856 documented
CSS hooks**. Every family has multiple appearance/layout choices. Added native
button-group composition and layout variants for feature-grid, FAQ, testimonial,
trust-signals, pricing-comparison, media-gallery, reviews-summary and shop-toolbar.
Existing defaults are preserved. The catalogue now lists each parameter's allowed
values/default; `/design-system/` compares layouts with component/theme/density
filters. See [[01-Repository/Component Reuse Audit]] and the
[client reuse guide](../../docs/architecture/component-reuse.md).

`bun run components:variants` verifies every enum, boolean, numeric bound and
example through PHP and serialized Gutenberg content (1,472 cases), invalid enum
fallback and nested action propagation. This is structural runtime evidence, not
proof of every visual/interactive combination.

## Parametric audit closure (2026-11-11)

All 77 families document consumed customization hooks. Hero canonical options and
ProductGrid request states have native PHP/Gutenberg and browser regressions;
`docs/architecture/design-system-audit.md` records scope and results.

## Expressive commerce expansion (2026-11-15)

The registry now contains **84 components, 547 props, 594 slots and 958 documented
CSS variables** with 37 section families. Added editorial-story, logo-cloud,
marquee, product-spotlight, product-comparison, reviews-section and
purchase-options; expanded collection-grid, promo-banner and newsletter. The
version-2 shared contract and four composition recipes are synced with Shopify.
Native motion semantics differ deliberately and are documented in the contract.

Live sections now forward the expanded Hero/product/collection options instead of
using separate grid/hero markup. Product spotlight resolves Woo data through
`Templates::productSpotlight()`. Playful/editorial/dense patterns offer distinct
starting sequences, while standalone and live block attributes remain separate.
Strict manifest checks, the 20 CLI tests and all-module lint pass; affected PHP
files lint clean. A connected editor/browser/Woo provider acceptance run was not
executed during this expansion.

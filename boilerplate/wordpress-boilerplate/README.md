# WordPress commerce starter

New to this repository? Open **[START_HERE.md](START_HERE.md)** for the folder map, agent-to-runtime walkthrough, feature entry points and naming guide. Use `bun run code:find email` to locate code by purpose.

A Bun workspace monorepo for WordPress/WooCommerce stores, using the sibling
Shopify starter's visual system and storefront composition. Native WordPress
owns the Site Editor, content and administration; WooCommerce owns products,
sessions, variations, payments and orders.

The default homepage is a real store: collection-led hero, eight new arrivals,
three category cards, search/account/cart header and customer-care footer.
There is no agency portfolio content in the default storefront.

## Start everything

Prerequisites: Docker Desktop running, Bun 1.3.14, Node 22+ and Python 3 for the
optional commerce smoke check. PHP, Composer, WP-CLI and MariaDB run in Docker.

```bash
bun install
bun run dev
```

On a fresh checkout, `dev` bootstraps WordPress, installs the selected plugins,
creates the store pages and starts the complete stack. On an existing install,
it syncs composition, starts services, activates required plugins and seeds only
if the storefront migration has not run. Theme files are mounted; changes to
modules/config trigger a composition sync. Refresh the browser after editing.

| Surface | Local URL |
|---|---|
| Storefront | http://localhost:8080/ |
| WordPress / WooCommerce admin | http://localhost:8080/wp/wp-admin/ |
| Component gallery (76 components) | http://localhost:8080/design-system/ |
| Live storefront sections | http://localhost:8080/sections/ |
| REST health | http://localhost:8080/wp-json/agency/v1/health |
| Mailpit | http://localhost:8025/ |

The galleries are `noindex`. Default local admin is `agencyadmin` /
`local-development-password`; configure `WP_ADMIN_*` before the first install.
`bun run dev:stop` stops containers without removing the database. Ctrl-C stops
the source watcher; containers remain running.

```bash
bun run dev --setup      # rebuild, reapply plugin dependencies and safe seed
bun run dev --build      # explicitly rebuild the PHP image
SEED_WOO=0 bun run dev   # skip demo products on a new store
bun run dev:logs
bun run build           # generate loader and component catalogue; PHP has no JS build
bun run check           # composition, manifests, parity contract, CLI tests
bun run test:storefront # local section, visibility and checkout policy checks
bun run test:commerce   # local HTTP cart -> checkout -> persisted order test
```

Demo products are imported **only into an empty development catalogue**. Images
come from WooCommerce's own fashion sample dataset (URLs recorded in
`infrastructure/content/demo-products.json`). That demo-only store receives a
$5 shipping rate and an offline gateway labelled “Local test payment (no charge)”.
Replace these with the client's actual shipping, tax and payment configuration
before launch. Existing catalogues are preserved. Seeded pages are updated only
when they are empty, still match their previous seed, or match known legacy
starter content; merchant edits are preserved.

## Workspace and ownership

```text
apps/wordpress/                    @agency/wordpress: native runtime workspace
wordpress/site/                   Composer-managed Bedrock application
wordpress/themes/agency-block-theme/
  templates/, parts/, patterns/    Site Editor templates and reusable patterns
  sections/                       live Woo -> storefront presentation adapters
  inc/storefront.php              section registry and dynamic Gutenberg blocks
  assets/                         storefront CSS and section editor
modules/components/               @agency/components: 76 PHP/CSS components
modules/commerce/                 @agency/commerce-core: 20 PHP domain/adaptor classes
modules/woocommerce/              store policy and plugin dependency
modules/<service>/                28 selectable services in total
packages/design-tokens/           @agency/design-tokens: canonical tokens + outputs
config/clients/                   per-client compositions
infrastructure/                   Docker, setup, safe seed and purchase-path test
bin/                              composition, dev watcher and parity checks
wordpress-vault/                  persistent engineering knowledge
```

`apps/wordpress` is the application boundary. Storefront, wp-admin, REST and
checkout share WordPress's native session/database/runtime, so Docker Compose
orchestrates them together. Bun workspaces expose shared components, commerce
and tokens without duplicating WordPress into artificial React or mobile apps.
The architecture mapping and platform-specific activation gaps are in
[Shopify parity](docs/architecture/shopify-parity.md).

## Components, sections and commerce classes

The component library includes the original 45 primitives, commerce patterns,
six responsive layouts (Container, Stack, Cluster, Grid, Section, Sidebar), Hero,
Collection Grid, FAQ, Feature Grid, Trust Signals, Testimonial, Promo Banner,
Newsletter and Media Gallery. Every manifest generates a dynamic Gutenberg
block and editor inspector; PHP and Gutenberg use the same renderer.

```php
echo agency_component('button', ['label' => 'Shop now', 'url' => '/shop/']);
echo agency_storefront_render('product-grid', ['title' => 'New arrivals', 'limit' => 8]);
echo agency_storefront_render('collection-grid', ['limit' => 3]);
```

Use `agency-storefront/*` in the editor for live catalogue sections, or
`agency-ui/*` for directly configurable visual components. All 21 section types
in Shopify's section catalogue have WordPress counterparts. The default theme
uses native WooCommerce Mini-Cart/Cart/Checkout Blocks and variation forms, so
shipping, gateways, validation and inventory use the supported Woo framework.
Cart/Checkout remain in their assigned page content for plugin compatibility.

Commerce classes cover Settings, Money, Permission, ProductRepository,
Collections, RecentlyViewed, Filters, Cart, Coupons, Wishlist, Auth, Orders,
Checkout, Templates, Rest, Pagination, Search, Recommendations, Variants and Validation. They remain in must-use modules rather than the
theme. See [commerce](modules/commerce/README.md) and
[components](modules/components/README.md) for contracts and settings.

Newsletter rendering is opt-in: supply a real form with the
`agency_storefront_newsletter_form` filter. There is no placeholder subscription
success. Recommendations/history, wishlist, accounts and orders use native
products, sessions, users and Woo CRUD. Real provider credentials are server-only.

## Compose and deliver a client

```bash
bun run agency list
bun run agency show commerce
bun run agency plan --config config/clients/example-store.json
bun run agency scaffold --config config/clients/example-store.json --out ../clients/acme
cd ../clients/acme
bun install
bun run dev
```

The scaffold copies only selected modules, the runtime/workspaces, theme,
infrastructure and a resolved config. Each client needs its own database,
secrets and deployment. `example-marketing.json` explicitly excludes commerce;
`example-headless.json` demonstrates optional service selection. The baseline
selects 19 of the 28 available service modules.

## Reference and verification

```bash
bun run check:design-system              # offline snapshot + native contracts
bun run check:design-system ../shopify   # also detect changes to reviewed Shopify sources (read only)
bun run components:smoke
bun run components:gallery
python3 wordpress-vault/tools/wiki.py lint --strict
```

The parity check validates design tokens, layout/section coverage and native
contracts. It does not assert pixel equality between different catalogues or
between hosted Shopify checkout and native Woo checkout. Current verification
and remaining launch checks are recorded in
[the verification record](docs/verification/storefront-parity.md).

The homepage now uses three editable sections rather than one opaque home
block. The Site Editor includes Store home, Store campaign and Store support
patterns. Section inspectors expose data selection and appearance controls;
complex FAQ/plan/quote/link lists use validated JSON. WooCommerce is installed,
active and Composer-locked at 11.2.2. All 68 Shopify component files have a
recorded native equivalent; see [ecommerce coverage](docs/architecture/ecommerce-features.md).

## Client-generation harness

Use [the executable harness guide](.agents/harness/README.md) for the complete
PRD → marketplace/service selection → responsive/admin-editable design → TDD
→ review → end-to-end verification → delivery workflow. Eighteen platform-specific
skills live in `.agents/skills/`; all client inputs, generated context and evidence
live in `context/`. Start a client in an isolated scaffold, then run:

```sh
bun run harness resume
bun run harness:find hero
bun run harness:check
bun run harness:test
```

Python 3.10+ on macOS/Linux is required for local harness tools. The harness records
and validates evidence; the coding agent executes application/provider/browser work.
Existing template content is not certified dashboard-editable by installing the harness.

WhatsApp Premium adds the optional Python-backed reporting, reviewed outreach and assistance integration. See [setup and activation](docs/whatsapp-agent-premium.md).

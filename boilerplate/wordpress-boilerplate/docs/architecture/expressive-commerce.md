# Expressive commerce component and composition guide

Use this guide when generating a client store from a moodboard. Reuse commerce
behavior and stable patterns, then commit a bold, client-specific art direction:
the signature system of at least five concrete choices defined in
`.agents/harness/ART-DIRECTION.md`, carried through every page type. The starter's
look is a fixture, not a direction; a tuned starter fails the quality bar.

## Primary direction and factual boundaries

Review every image in `context/design/reference-observations.json`, then choose
one primary approved direction and at most one supporting reference. The
restrained, dense, playful, illustrated and oversized-fashion examples are not
compatible defaults.

A reference does not supply production assets, subscription/bundle behavior,
genuine offers/deadlines, ratings/retailer relationships, delivery claims or
motion timing. Use licensed client logos/fonts/photos/illustrations, real
providers and evidence-approved campaign content. Do not copy reference artwork
or trade dress into a component preset.

## Four layers of reuse

| Layer | Reuse | Client decision |
| --- | --- | --- |
| Commerce/accessibility | Woo repositories and native forms/cart/checkout/reviews, escaped PHP rendering, focus/list/state semantics | Required journeys, providers and acceptance evidence |
| Tokens | `--agency-ui-*`, theme presets/Global Styles, type/spacing/radius/motion roles | Approved values, scene surfaces, fonts, rhythm and media treatment |
| Composition | Manifest-driven blocks, expanded sections and theme patterns | Sequence, variants, repetition, hierarchy and omissions |
| Signature art direction | Original media, bounded CSS/SVG and as many client-specific compositions as the direction needs (hero scene, transitions, ribbons, callouts, story bands), each a small typed pattern or block | The signature system: display face, palette surfaces, shape language, recurring motif, card treatment, hero scene, imagery and motion (ART-DIRECTION.md) |

Do not turn geometry into arbitrary CSS/coordinates. A signature region needs a
small content contract, named media slots, logical source order and separately
reviewed mobile rules.

## Shared families and native differences

`modules/components/contracts/commerce-ui.json` is the version-2 shared intent
contract with the sibling React package. Native manifests and dynamic Gutenberg
blocks consume their own typed props/slots; do not paste React prop names into a
PHP call.

- Landing: `hero`, `collection-grid`, `product-grid`, `feature-grid`,
  `trust-signals`, `editorial-story`, `promo-banner`, `testimonial`, `logo-cloud`,
  `marquee` and `newsletter`.
- Product decision: `product-spotlight`, `product-comparison`, `product-detail`,
  `purchase-options`, `media-gallery`, `faq` and `reviews-section`.
- Operational commerce: existing filters, cart/order/account sections and native
  WooCommerce Cart, Checkout, Mini-Cart, variation and review behavior.

`promo-banner` is a large campaign region, not `announcement-bar`. React `rail`
maps to native `carousel`; React card comparison maps to native `stacked`. Native
Marquee `motion` smooths intentional scrolling without autoplay. The opt-in
`autoplay` prop adds a CSS ticker with a visible pause toggle, hover/focus pause
and a static fallback under reduced motion, close to React's autoplay with
pause/resume. Similar intent does not mean identical behavior.

## Art-direction primitives

These primitives exist so a client build can express bold DTC references and not
only tune template values:

- `display-heading`: oversized display type with outline, overlap or shadow.
- `layered-media`: a product cutout over a colour field or scene, with a
  decorative oversized word behind it.
- `sticker`: a rotated stamp or chip for verified facts only.
- `shape-divider`: inline-SVG wave, drip, blob, zigzag or curve edges.
- `product-card` `tone`: colour-blocked media fields. The product-grid
  `cardTone: "cycle"` attribute alternates them.
- Core block styles (`inc/expressive.php`): wavy, drip, zigzag and blob section
  edges on Group/Cover, sticker and stat-chip paragraphs, and oversized or
  outline headings.
- Theme style variations (`styles/`): Bold DTC, Editorial, Playful and Poster.
  Each has self-hosted OFL display and body fonts (see
  `wordpress/themes/agency-block-theme/assets/fonts/README.md`).

## Recipes

`modules/components/contracts/composition-recipes.json` gives four reusable
starting sequences: restrained editorial, playful campaign, dense marketplace
and fashion story. Each records required content and at least two non-color
choices. Replace all fixture copy, tune actual tokens and omit unsupported
sections rather than averaging every recipe.

Corresponding theme patterns are available:

- `store-home` — catalogue-first baseline;
- `store-playful-campaign` — original campaign scene, benefit ticker, blob edge,
  mosaic and colour-blocked product rail;
- `store-bold-dtc` — overlap headline, cutout on a blob field with a fact sticker,
  wavy edges, ticker, colour-blocked shelf and stat chips;
- `store-poster-drop` — outline poster headline, framed arch cutout, zigzag edge
  into the drop grid and ticker;
- `store-editorial-story` — story chapters, curated products, optional comparison
  and genuine proof;
- `store-dense-marketplace` — compact categories, multiple live product rows and
  a concise campaign.

Any placeholder comparison/review/provider block must be configured or removed.
No default testimonial, subscription or submission should leak into a client page.

## Live adapters and persistence

Live `agency-storefront/*` sections reuse the same component renderers instead of
maintaining separate happy-path markup:

- Hero forwards all five layouts plus tone, align, media position and actions.
- Product grid forwards grid/list/rail with live query filters, card options and
  loading/error/empty handling. `rail` maps to native `carousel`.
- Collection grid forwards grid/mosaic/rail/minimal, content and actions.
- Product spotlight resolves `productId` through
  `Templates::productSpotlight()` with real media, attributes and price strings.
- Editorial story, logo cloud, marquee, comparison, reviews and purchase options
  are registered native dynamic sections. Their caller-authored attributes do
  not imply a live review, selling plan or form integration.

### Merchant-arranged product and collection pages

Shopify stores product and collection page layouts as module lists
(`commerce-core/src/product-layout.ts`, `collection-layout.ts`). WordPress does
the same job in the Site Editor: each module is its own block or pattern, so a
merchant drags them into a new order and saves the template.

- Product page: `single-product.html` puts `product-gallery` in the media column
  and `product-summary`, `product-excerpt`, `product-purchase` and
  `product-description` in the info column. `product-dimensions` and
  `product-specs` are optional blocks. `product-details` still renders the old
  fixed order for templates that use it.
- `product-gallery` has `galleryStyle`: `slider` (default, native Woo slider and
  lightbox), `grid`, `stack` or `single`. The other three keep Woo's `.images`
  markup, so variation image swaps still work.
- `product-purchase` has `swatches`: `auto` draws colour circles for colour
  attributes (term meta `agency_swatch`, `swatch_color` or `color`, else a CSS
  colour name); `pill` keeps text pills.
- Patterns built from core blocks: room scene (`core/cover`), lookbook
  (`core/gallery`), bulk quote (group + buttons), collection story and
  collection lookbook. Alternative product templates `product-layout-editorial`
  and `product-layout-showroom` are listed in `theme.json` `customTemplates`.
  They are deliberately not named `single-product-<name>`: WordPress would apply
  such a file to the product whose slug is `<name>`, so a merchant picks them per
  product in the editor instead.
- Collection pages: breadcrumbs → `collection-header` (`split`, `banner` or
  `display`, using the category description and thumbnail with the
  display-heading and layered-media primitives) → `catalog` (`showTitle`,
  `columns`, `cardTone`, `filters`). The first three cards load eagerly with
  high fetch priority; product cards fade in the first gallery image on hover,
  with no fade for reduced motion.
- `/collections` uses `page-collections.html` (pattern `collections-index`)
  when the page has no other template assigned.

`bin/storefront-parity.mjs` maps every Shopify module type in `pageModules` to
one of these blocks or patterns. With the Shopify path it also fails when
Shopify adds a module type that has no WordPress counterpart.

Dynamic block attributes persist per page/template. Global brand settings stay in
canonical composition/theme defaults plus native Global Styles. Do not duplicate
section content as global options or move durable business behavior into theme
templates. Use attachment IDs/native media controls for client work so responsive
images and alt text remain first-class.

## Motion and responsive acceptance

Static markup and links must work without JavaScript. No recipe requires
autoplay. Respect `prefers-reduced-motion` and `data-agency-ui-motion`, hide
purely decorative layers from assistive technology, preserve source reading
order and review alternate mobile crops rather than merely shrinking scenes.

Review 320/768/1440 widths, 200% zoom, keyboard use, long translations, missing
images, 1/12-item sets, reduced motion and actual loading/error/empty/sold-out
states. A CSS variant or editor preview is never proof of purchase success.

## Generation and verification

1. Complete intake/inventory and the reference-observation manifest.
2. Record the primary direction, at least two non-color choices and the
   `signature_system` (five or more concrete choices) in `client-design.json`; map actual variants/slots/tokens, data readers and
   editor bindings in `component-map.json`.
3. Obtain human approval of desktop/mobile Hero and product/collection grid
   before generating the remaining pages.
4. Build vertical slices and verify admin save/readback, runtime propagation,
   browse/product/cart/checkout and configured providers.
5. Run `bun run check:design-system`, `bun run check`, PHP lint and the component
   dynamic/variant smoke suites in the development environment.
6. Export the actual production-PHP design preview and run its browser check with
   retained screenshots. Compare the approved direction, not just token output.

Contract checks verify families and recipes across the sibling libraries. They do
not assess visual fit, activate a provider, replace editor/browser evidence or
certify a store's purchase path.

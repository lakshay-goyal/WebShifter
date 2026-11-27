# Expressive commerce component and composition guide

Use this guide when generating a client store from a moodboard. Reuse commerce
behavior and stable patterns, then commit a bold, client-specific art direction:
the signature system of at least five concrete choices defined in
`.agents/harness/ART-DIRECTION.md`, carried through every page type. The starter's
look is a fixture, not a direction; a tuned starter fails the quality bar.

## 1. Start with a primary direction

Review every supplied image in `context/design/reference-observations.json`, but
choose one primary approved direction and at most one supporting reference. Do
not average restrained editorial, dense marketplace and playful campaign motifs
into one store. Screenshots establish visual vocabulary only; they do not supply

- production logos, fonts, photographs or illustrations;
- subscription/bundle/payment behavior;
- genuine offers, discounts, deadlines or delivery claims;
- ratings, retailer relationships or review evidence;
- animation timing or an autoplay requirement.

The supplied cake, drink, wellness, pet, marketplace, beauty and fashion examples
require different composition and asset treatment, not merely different colors.

## 2. Work through four layers

| Layer | Reuse | Client decision |
| --- | --- | --- |
| Commerce and accessibility | Catalog adapters, real product state, forms, cart/checkout, focus, list semantics, loading/error/empty | Which journeys/providers are in scope and how they are verified |
| Semantic tokens | Surface/ink/action/accent roles, font roles, type scale, spacing, radii, borders, elevation, motion | Approved font assets/stacks, values per scene, section rhythm and image treatment |
| Component composition | `packages/components` patterns and structured `HomeSections` | Sequence, variants, repeated sections, content hierarchy and deliberate omissions |
| Signature art direction | Original media, bounded CSS/SVG decoration, and as many client-owned composed regions as the direction needs (hero scene, transitions, ribbons, callouts, story bands), each a small, typed section | The signature system: display face, palette surfaces, shape language, recurring motif, card treatment, hero scene, imagery and motion (ART-DIRECTION.md) |

Do not turn a moodboard into arbitrary `x/y/rotate/z-index` controls. Keep a
signature composition in its own small client-owned section with named media slots,
logical DOM order and reviewed desktop/mobile layouts.

## 3. Select a reusable family

The version-2 `packages/components/contracts/commerce-ui.json` maps React and
WordPress intent while recording native differences. Use these families first:

- Landing: Hero, CollectionGrid, ProductGrid, FeatureGrid, TrustSignals,
  EditorialStory, PromoShowcase, TestimonialSection, LogoCloud, Marquee and
  Newsletter.
- Product decision: ProductSpotlight, ProductComparison, ProductDetail,
  PurchasePanel, PurchaseOptions, MediaGallery, Faq and ReviewsSection.
- Operational commerce: existing CollectionFilters, CartSummary, AuthForm,
  OrderStatus, SiteHeader/Footer and platform-native checkout/account behavior.

`PromoShowcase` is a campaign region. `PromoBannerSection`/announcement bars are
small global messages. Interactive PDP `MediaGallery` and an editorial mosaic
serve different purposes. React `rail` and WordPress `carousel` express the same
manual-scroll intent. WordPress ProductComparison calls its card layout `stacked`.
Do not assume the similar Marquee `motion` option has identical autoplay behavior
across adapters.

## 4. Use recipes as handoff, not as final designs

`packages/components/contracts/composition-recipes.json` contains four starting
sequences:

| Recipe | Choose when the brief calls for | Distinguishing non-color decisions |
| --- | --- | --- |
| restrained-editorial | Considered purchases and material/product education | Story before density, restrained display type, generous space |
| playful-campaign | Expressive consumer launches with original scene assets | Rounded media, mosaic collections, campaign scenes, optional ribbons |
| dense-marketplace | Large catalogues, comparison and quick discovery | Workhorse type, compact rhythm, category/product rows, comparison |
| fashion-story | Image-led fashion/beauty launch storytelling | Oversized type, editorial asymmetry, product spotlight and rails |

Each recipe lists required content and non-color decisions. Replace all generic
content, select only supported components, and omit sections that lack genuine
provider data. Do not add an empty review, retailer, countdown, subscription or
newsletter UI just because a reference contains it.

## 5. Landing and PDP implementation

For Shopify, migrate legacy `hero,products,collections` settings to the validated
version-1 JSON consumed by `parseHomeLayout()` and `HomeSections`. Keep repeated
IDs stable and unique. Its supported families/limits and an example are documented
in `apps/storefront/app/components/sections/README.md`. Published, draft and
previous snapshots use the existing owner-only persistence. Product data remains
loader-owned and bounded; do not fetch in presentation components.

For WordPress, compose native `agency-storefront/*` and `agency-ui/*` blocks in
pages/Site Editor. The playful, editorial and dense theme patterns mirror the
recipe intent. Live sections forward the expanded Hero/product/collection options
and resolve ProductSpotlight through WooCommerce. Native variation, product forms,
reviews, Mini-Cart, Cart and Checkout remain authoritative.

A basic landing sequence can combine Hero + CollectionGrid + ProductGrid +
Campaign + provider-owned engagement. A PDP can use ProductDetail with separate
media/info/purchase/details/recommendation slots. Changing that structure should
not require copying route commerce logic or forking a card.

## 6. Motion and responsive acceptance

- Static content and real links must work before JavaScript.
- Do not autoplay by default. Long-running React Marquee motion has pause/resume;
  reduced motion produces a readable static rail. WordPress keeps user-controlled
  motion rather than pretending to provide the same autoplay.
- Keep decorative layers `aria-hidden`, pointer-free and out of the reading order.
- Review 320px, 768px and 1440px plus 200% zoom, long/localized text, missing
  images, 1-item/12-item sets, keyboard focus and reduced motion.
- Use original mobile crops/focal points where required; proportional shrinking
  is not an art-directed mobile layout.
- Use truthful loading/error/empty precedence and actual product/provider state.
  A skeleton, CSS class or JSON variant is never proof of commerce success.

## 7. Generation and validation sequence

1. Complete intake, inventory and moodboard observations.
2. Record the selected primary direction, at least two non-color decisions and the
   `signature_system` (five or more concrete choices) in
   `context/design/client-design.json`.
3. Map actual component variants/slots/tokens, data readers and admin bindings in
   `component-map.json`, including required states and mobile behavior.
4. Render and obtain human approval for desktop/mobile Hero + ProductGrid (and a
   campaign/story section where relevant) before generating every page.
5. Implement bounded vertical slices: browse, product, cart, checkout and admin
   save/readback. Preserve native provider ownership.
6. Run source contracts, type/build/PHP checks and browser scenarios. Compare the
   rendered app against the approved direction, not just another preset.
7. Keep screenshots, computed token results, interaction records, review and
   genuine Shopify/WooCommerce save/readback and purchase evidence in the harness.

The isolated `/design-system` gallery and `packages/components/preview` show
component states, including full restrained and expressive composition fixtures.
`bun run check:design-system` and the two component contract checks validate the
shared intent/recipes; they do not judge aesthetics, activate providers or
certify a client store.

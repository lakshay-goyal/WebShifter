# Storefront sections

Composable, parameter-driven page sections for client storefronts. Each section
owns layout and accessibility; content, routes, limits, currencies, labels and
thresholds come from props. Open `/sections` in the running storefront for a
live gallery using the connected catalog.

## Import

```tsx
import {
  ProductGridSection,
  HeroSection,
  FilterSection,
  FooterSection,
} from "~/components/sections";
```

## Example

```tsx
<HeroSection
  title={hero.title}
  description={hero.description}
  image={hero.image}
  actions={[
    { label: "Shop now", to: "/collections/all", variant: "primary" },
    { label: "Learn more", to: "/pages/about" },
  ]}
  variant="overlay"
/>

<ProductGridSection
  id="new-arrivals"
  eyebrow="Just landed"
  heading="New arrivals"
  products={products}
  columns={4}
  priorityCount={2}
  action={{ label: "View all", to: "/collections/all" }}
  emptyTitle="Nothing here yet"
  emptyDescription="Publish products or pick another collection."
/>
```

## Sections

| Section | Use it for | Main tuning points |
|---|---|---|
| `HeroSection` | Home/campaign hero | variant, tone, align, media position, actions, badges |
| `PromoBannerSection` | Announcement/promo bar | messages, tone, dismissible, storage key |
| `ProductGridSection` | Product listings | products, columns, card renderer, priority count, empty state |
| `CollectionGridSection` | Category tiles | collections, columns, card renderer |
| `ProductDetailsSection` | PDP layout | media/info slots, sticky info, breadcrumbs, related content |
| `ProductGallerySection` | PDP media | gallery variant, ratio, labels, empty state |
| `ProductAccordionSection` | Description/shipping/returns/size guide | items, variant, sign, open state |
| `ProductReviewsSection` | Reviews summary/list | average, total, distribution, review cards |
| `FilterSection` | Collection/search filtering | facets, sort options, drawer id, toolbar/chips visibility |
| `BreadcrumbsSection` | Navigation + JSON-LD | items, origin, current path |
| `FaqSection` | FAQ/help | items, accordion variant, sign |
| `NewsletterSection` | Email capture | endpoint, method, hidden fields, status |
| `FooterSection` | Global footer | groups, legal links, socials, contact, newsletter, payment visibility |
| `RecentlyViewedSection` | Browse history | products, storage key, limit, hide-when-empty |
| `WishlistSection` / `WishlistButton` | Saved products | storage key, limit, empty state, toggle label |
| `CartSummarySection` | Cart totals | cart, checkout action, shipping/tax/total visibility |
| `FreeShippingProgress` | Cart threshold | subtotal, threshold, labels |
| `ValuePropsSection` | Benefits strip | feature items, columns, variant |
| `TestimonialsSection` | Social proof | items, variant, columns |
| `RichTextSection` | CMS content | HTML or children, heading, action |
| `TrustBadgesSection` | Shipping/returns/security | badge items, columns |

## Rules

- Never hard-code a merchant's copy, route, currency, threshold or policy in a
  section. Pass it from the route loader or CMS.
- Sections never invent commerce state. Show the server-provided price,
  availability, cart total and checkout URL.
- Use `renderProduct`/`renderCollection` when a client needs a different card.
- Use `~/lib/checkout.ts`, `~/lib/auth.ts` and `@agency/commerce-core` for
  business rules instead of reimplementing them inside a section.

## Versioned landing-page composition

`HomeSections` consumes the published `sections` setting through
`parseHomeLayout()`. The legacy value remains valid:

```text
hero,products,collections
```

For independent variants, repeated families, per-instance content and stable
keys, save a version-1 JSON object instead. Always use unique lowercase IDs and
include `enabled` and `items` on every instance. The server parser rejects unknown
properties/types/variants, duplicate IDs, unsafe URLs, excessive lists and
family-specific invalid content before anything can be published.

```json
{
  "version": 1,
  "sections": [
    {
      "id": "launch-hero",
      "type": "hero",
      "enabled": true,
      "variant": "split",
      "tone": "muted",
      "title": "Client-authored headline",
      "description": "Client-authored campaign copy",
      "image": "https://cdn.shopify.com/s/files/approved-image.jpg",
      "imageAlt": "Describe the approved image",
      "actionLabel": "Shop the collection",
      "actionUrl": "/collections",
      "items": []
    },
    {
      "id": "featured-products",
      "type": "products",
      "enabled": true,
      "variant": "rail",
      "title": "Featured products",
      "limit": 8,
      "columns": 4,
      "items": []
    },
    {
      "id": "best-products",
      "type": "products",
      "enabled": true,
      "variant": "grid",
      "title": "Best sellers",
      "limit": 4,
      "columns": 4,
      "items": []
    },
    {
      "id": "material-story",
      "type": "story",
      "enabled": true,
      "variant": "alternating",
      "title": "Materials and process",
      "items": [
        {
          "id": "origin",
          "title": "Our process",
          "description": "Client-authored story",
          "image": "https://cdn.shopify.com/s/files/process.jpg",
          "imageAlt": "Describe the process image",
          "actionLabel": "Read more",
          "actionUrl": "/pages/process"
        }
      ]
    },
    {
      "id": "launch-offer",
      "type": "campaign",
      "enabled": true,
      "variant": "overlay",
      "tone": "brand",
      "title": "Verified campaign title",
      "offer": "Only include a genuine current offer",
      "legalText": "Actual eligibility and expiry terms",
      "actionLabel": "Shop the offer",
      "actionUrl": "/collections",
      "items": []
    }
  ]
}
```

Supported families and variants:

| Type | Variants | Content contract |
| --- | --- | --- |
| `hero` | split, centered, overlay, minimal, compact | title, description, image/alt, action, media position; legacy fields remain fallbacks |
| `products` | grid, rail | heading/action, limit 1–24 and 2–4 columns; live products come from the route loader |
| `collections` | grid, mosaic, rail, minimal | heading/action, limit/columns; live collections and truthful counts come from the loader |
| `features` | minimal, cards, bordered, icon-left | items require title; optional body/action |
| `story` | alternating, stacked, editorial | items require title; optional body, media/alt and action |
| `campaign` | split, overlay, banner | title required; optional eyebrow, verified offer, legal terms, media and action |
| `logos` | grid, rail, inline | items require text title and optionally licensed image/link |
| `testimonials` | quote, card, grid | each item requires quote and author; native attribution, not invented aggregate reviews |
| `faq` | stacked, split | each item requires question and answer |
| `newsletter` | inline, split, card | title and an HTTPS `formAction` are required; without a real provider the instance is invalid |
| `marquee` | static, scroll, motion | items require title; motion renders pause/resume and reduced-motion output |
| `spotlight` | split, stacked, editorial | live product or supplied media; optional productHandle, features and action |
| `hero` (`layered`) | layered | product cutout `image` + `imageAlt` required; optional `backdropText` (≤40 chars) set oversized behind the product; display-type headline |
| `signature` | default | `signature` (a registered ID) + `fields` validated against `packages/commerce-core/src/theme/signature-sections.json`; see `components/signature/README.md` |

### Art direction on any section

Every section also accepts these optional, strictly validated properties:

```json
{
  "background": { "kind": "color-block", "color": "#ffd966", "foreground": "#111111" },
  "divider": { "top": "wave", "bottom": "drip" },
  "decorations": [
    { "kind": "sticker", "text": "Limited edition", "position": "top-start", "rotate": -12, "size": "md", "tone": "accent" },
    { "kind": "motif", "motif": "burst", "position": "bottom-end" }
  ],
  "cardTones": ["#ffd966", "#cdeac0", "#f8b9a5"]
}
```

- `background.kind`: `tone` (same as `tone`), `color-block` (`color`),
  `gradient` (`from`, `to`, optional `angle`) or `image` (HTTPS `image`,
  `imageAlt`, black scrim `overlay` 45–85, default 45). A supplied `foreground`
  must reach 4.5:1 against the colours (for images, against the black scrim);
  otherwise near-black or white is chosen automatically.
- `divider.top` / `divider.bottom`: `none`, `wave`, `drip`, `blob`, `zigzag`,
  `curve`. Edges are inline SVG painted in the neighbouring section's colour.
- `decorations` (max 6): `sticker` / `badge` need `text` (≤40 chars), `motif`
  needs a `motif` (star, burst, squiggle, circle, leaf, sparkle, arrow) or an
  image with `imageAlt`. Positions: top/center/bottom × start/center/end;
  `rotate` −45…45. Text that asserts ratings, review counts or urgency
  ("4.9 stars", "1,200 reviews", "ends tonight") is rejected: render real data.
- `cardTones` (products only, 1–8 `#rrggbb`): colour-blocked product cards,
  cycled in order, with contained cutouts and derived readable text. Each tone
  must reach 4.5:1 with near-black or white text, so mid greys are rejected.

All decorative layers are `aria-hidden`; motion (sticker wobble, motif float,
layered product float) stops under `prefers-reduced-motion`. The first enabled
section owns the page `h1` and the high-priority LCP image; later sections
lazy-load their media.

## Product and collection page layouts

`product_layout` and `collection_layout` settings take blank (the stock page) or
`{ "version": 1, "modules": [...] }`. Parsers live in
`packages/commerce-core/src/product-layout.ts` and `collection-layout.ts`.

Product modules, in order: `gallery` (`style`: grid | stack | single; media
column), info-column modules `summary`, `excerpt`, `options` (`swatches`: auto |
pill), `purchase`, `details`, `dimensions`, `bulk-quote` (`title`,
`actionLabel`, local `actionUrl`), and full-width modules `specs`, `room-scene`
(`image`, `imageAlt`), `lookbook` (`images[]` with alt), `reviews`, `related`
(`limit` 1–8). `gallery`, `summary` and `purchase` are required; `options` must
precede `purchase`. When `options` is omitted and the product has more than one
variant, the PDP renders options (auto swatches) inside the purchase form.
`swatches: "pill"` shows text pills even when the store has swatch colours or
images; `auto` uses swatches whenever the option values carry them. `dimensions`, `specs` and `reviews` read Storefront-visible
metafields (`custom.dimensions`, `custom.specifications`, `reviews.rating`,
`reviews.rating_count`) and render nothing when the data is absent.

Collection modules: `breadcrumbs`, `header` (`style`: split | banner | display),
`story`, `lookbook`, `products` (`columns` 2–4, `filters` boolean, `cardTones`).
`header` and `products` are required.

At most 24 sections with at most 24 repeating items each are accepted. `limit`
is capped at 24. Home currently queries a bounded latest-product/collection data
set; `productHandle` selects a spotlight from that set. For curated per-instance
queries, extend the route's bounded data adapter rather than fetching in a visual
component. Draft, publish and previous versions use the same existing owner-only
persistence path. A real Shopify owner save/readback is still required for a
client; the synthetic tests do not activate a store.

Use `packages/components/contracts/composition-recipes.json` for broader starting
sequences and keep client-specific layered artwork in a small composed section,
not in arbitrary HTML, coordinates or executable settings.

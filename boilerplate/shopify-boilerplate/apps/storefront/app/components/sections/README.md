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

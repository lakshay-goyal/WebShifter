# Layout and pattern build contract (phase 2)

These files compose the primitives built in phase 1. Read `SPEC.md` first; every
rule there still applies (tokens, `cn`, `cva`, `data-slot`, SSR safety,
accessibility, no new dependencies, forwardRef where a DOM node exists).

Layouts are structural: they receive `as`, `gap`, `className` and children.
Patterns are *presentational compositions*: they accept data/slots and render
the real primitives. They never fetch, never mutate a cart, never claim a
successful action and never invent prices, reviews or order state.

## Layout inventory

| File | Component | Props |
| --- | --- | --- |
| `layouts/container.tsx` | `Container` | `as`, `max` (`prose\|content\|wide\|full\|CSS length`), `gutter` (`none\|sm\|md\|lg`), `className` |
| `layouts/stack.tsx` | `Stack` | `as`, `gap` (`none\|xs\|sm\|md\|lg\|xl` or CSS length), `align` (`start\|center\|end\|stretch`), `className` |
| `layouts/cluster.tsx` | `Cluster` | `as`, `gap`, `align`, `justify` (`start\|center\|end\|between`), `wrap` (default true) |
| `layouts/grid.tsx` | `Grid` | `as`, `minColumn` (default `16rem`), `columns` (`auto\|1\|2\|3\|4\|6\|12`), `gap`, `className` |
| `layouts/sidebar.tsx` | `Sidebar`, `SidebarPrimary`, `SidebarAside` | `side` (`start\|end`), `basis` (default `--ui-sidebar-basis`), `gap`, `collapse` (`md\|lg`), `className` |
| `layouts/section.tsx` | `Section` | `as`, `spacing` (`none\|sm\|md\|lg\|xl`), `tone` (`transparent\|surface\|muted\|brand`), `heading`, `description`, `actions`, `container` (`prose\|content\|wide\|none`), `className`, children |

Layouts must preserve DOM order, support 320px, and avoid magic breakpoints
outside Tailwind's `sm/md/lg/xl` scale. `Section` heading level defaults to `h2`
and is overridable via `headingAs`.

## Pattern inventory

### Marketing

- `patterns/hero.tsx` — `Hero`
  - Variants: `split`, `centered`, `overlay`, `minimal`, `compact`.
  - Slots: `eyebrow`, `title` (default `h1`), `description`, `primaryAction`,
    `secondaryAction`, `media` (`{src,alt,srcSet?}` or ReactNode), `badges`.
  - Props: `align`, `tone`, `mediaPosition`, `className`.
  - Overlay needs a real scrim token and readable contrast.

- `patterns/feature-grid.tsx` — `FeatureGrid`
  - Variants: `cards`, `minimal`, `bordered`, `icon-left`.
  - Props: `eyebrow`, `heading`, `description`, `features` array
    (`{icon?, title, description, href?, actionLabel?}`), `columns` 2|3|4,
    `action`, `className`.

- `patterns/pricing-comparison.tsx` — `PricingComparison`
  - Variants: `cards`, `table`, `compact`.
  - Props: `heading`, `description`, `plans`
    (`{name, description?, price, currency?, period?, badge?, featured?, features:
    {label, included?, note?}[], action}[]`), `billing` (`monthly|yearly`),
    `onBillingChange`, `footnote`, `className`.
  - Never hard-code agency prices; render supplied data. Featured plan uses
    brand border/fill, not colour alone.

- `patterns/testimonial.tsx` — `TestimonialSection`
  - Variants: `quote`, `card`, `grid`.
  - Props: `items` (`{quote, name, role?, avatar?, rating?, source?}[]`),
    `heading`, `columns` 1|2|3, `className`.
  - Use `<figure>/<blockquote>/<figcaption>`.

- `patterns/site-footer.tsx` — `SiteFooter`
  - Variants: `columns`, `minimal`, `mega`, `newsletter`.
  - Props: `brand` (logo/name/description), `groups`
    (`{title, links:{label,href,external?}[]}[]`), `contact`, `social`,
    `legalLinks`, `copyright`, `newsletter` slot, `className`.
  - Real anchors only. No fake newsletter submission.

### Commerce

- `patterns/purchase-panel.tsx` — `PurchasePanel`
  - Variants: `standard`, `sticky`, `compact`.
  - Props: `title`, `vendor?`, `price`, `compareAtPrice?`, `availability`
    (`in-stock|low-stock|out-of-stock|preorder` + label), `rating?`,
    `variants` (options for `VariantPicker`), `quantity` controls,
    `primaryAction`, `secondaryAction`, `delivery` slot, `description`,
    `onSubmit`, `pending`, `error`.
  - Render a real `<form>`; submit is caller-owned. Out-of-stock must disable
    purchase honestly.
- `patterns/collection-filters.tsx` — `CollectionFilters`
  - Variants: `sidebar`, `inline`, `drawer`.
  - Props: `groups` (`{id,label,options:{value,label,count?,selected?}[]}[]`),
    `sort` (`{value,label}[]`, `value`, `onSortChange`), `resultCount`,
    `onApply`, `onReset`, `activeCount`, `mobileOpen`, `onMobileOpenChange`,
    `children` (grid), `pagination`, `className`.
  - Use checkbox/radio groups with real names; a submit/reset form; drawer
    variant reuses `Drawer`.
- `patterns/cart-summary.tsx` — `CartSummary`
  - Variants: `panel`, `inline`, `drawer`.
  - Props: `lines` (`{id,title,href?,image?,options?,quantity,price}[]` or
    ReactNode), `subtotal`, `discounts`, `shipping`, `tax`, `total`,
    `checkoutHref`, `checkoutLabel`, `note`, `emptyState`, `loading`,
    `className`.
  - Money rows use `<dl>`; totals use `<data>` where appropriate. No fake
    shipping/tax promises; say "calculated at checkout" when unknown.
- `patterns/media-gallery.tsx` — `MediaGallery`
  - Variants: `thumbnails-start`, `thumbnails-bottom`, `carousel`, `stacked`.
  - Props: `media` (`{type:'image'|'video', src, alt, poster?, caption?,
    width?, height?, srcSet?}[]`), `selectedIndex`/`defaultIndex`/
    `onSelectedIndexChange`, `ratio`, `className`.
  - Keyboard arrow navigation between thumbnails, `aria-current`, real video
    `controls`, captions, reserved aspect ratio.
- `patterns/order-status.tsx` — `OrderStatus`
  - Variants: `timeline`, `panel`, `compact`.
  - Props: `orderNumber`, `status` (`confirmed|processing|shipped|delivered|
    cancelled|unknown`), `events` (`{label, description?, timestamp, state:
    complete|current|upcoming|error}`), `estimatedWindow`, `estimatedLabel`,
    `updatedAt`, `timezone`, `supportAction`, `cancelAction`, `className`.
  - Honest unknown state; timestamps in `<time dateTime>`.

### Forms and dashboards

- `patterns/form-validation.tsx` — `FormValidation`, `FormErrorSummary`,
  `FormStatus`
  - `FormValidation` props: `title?`, `description?`, `errors`
    (`{field,message,href}[]`), `success?`, `pending?`, `submitLabel`,
    `onSubmit`, `children`, `className`.
  - Error summary links to field ids; `role="alert"` only when errors exist;
    success uses `role="status"`; pending sets `aria-busy`.
- `patterns/auth-form.tsx` — `AuthForm`
  - Variants: `sign-in`, `sign-up`, `reset`.
  - Props: `title`, `description`, `fields` config, `onSubmit`, `pending`,
    `error`, `success`, `recoveryHref`, `sso` slot, `passkey` slot,
    `footer`, `className`.
  - Real labelled inputs, autocomplete tokens (`email`, `current-password`,
    `new-password`), no fake provider claims.
- `patterns/dashboard-toolbar.tsx` — `DashboardToolbar`
  - Variants: `default`, `compact`, `sticky`.
  - Props: `heading`, `description?`, `resultCount?`, `search` slot,
    `filters` slot, `primaryAction`, `bulkActions` slot, `selectedCount`,
    `className`.
  - Bulk actions only render when selection exists; wraps on mobile.
- `patterns/consent-banner.tsx` — `ConsentBanner`
  - Variants: `bottom`, `top`, `inline`, `card`.
  - Props: `title`, `description`, `acceptLabel`, `rejectLabel`,
    `manageLabel`, `onAccept`, `onReject`, `onManage`, `open`/`defaultOpen`/
    `onOpenChange`, `policyHref`, `managePanel` slot, `className`.
  - Never auto-accept, never hide reject behind manage, no fabricated legal
    claims. `role="region"` with an accessible label; manage opens a panel or
    controlled slot.

## Composition rules

- Import only from `../<group>` barrels and `../lib/*`; patterns may import
  layouts and primitives, never the root barrel.
- Every pattern root gets `data-slot="hero"` etc. and accepts `className`.
- Use real primitives (`Button`, `Card`, `Field`, `Price`, `Badge`, `Dialog`,
  `Drawer`, `Table`, `Rating`, `Progress`) rather than re-styling duplicates.
- Responsive: mobile first, no horizontal overflow at 320px, grids collapse,
  media stays reserved, action rows wrap.
- Export prop interfaces and any named data types.
- No "demo copy" baked into components except neutral defaults that callers can
  replace; sample/fictional content belongs in the storefront showcase route.

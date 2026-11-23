# Ecommerce scope and implementation inventory

Owner direction: 2026-10-18. Storefronts, marketplaces, grocery and delivery; client branding varies. Web HTML/Tailwind is the executable reference surface. Native apps and hosted checkout need native adapters.

## Decisions before implementation

| Journey | Reuse | Change / gap |
| --- | --- | --- |
| Discover and search | search-input, breadcrumbs, collection-filters, product-card, pagination | Preserve filter state in application; autocomplete needs an adapter |
| Evaluate and select | media-gallery, price, rating, variant-picker, quantity-selector, purchase-panel | Put terms beside purchase; distinguish selectable products from fixed-SKU quick add |
| Cart and checkout handoff | cart-item, cart-summary, cart-page, form-validation | Honest total breakdown; actual checkout is platform owned |
| Fulfilment and recovery | alert, empty-state, stepper, accordion | Add delivery-promise and order-status references; live ETA, cancellation, refunds need adapters |
| Client identity | existing JSON, two brands, light/dark, density | Add component property tokens and tenant-scoped theme export |
| Authoring | 71 existing IDs and dependency graph | Compile Tailwind component styles; retain offline HTML and semantics |
| Design handoff | No agency Figma library exists in vault | One parent Figma file, editable components, token bindings, local index and reproducible importer |

UX consistency means stable information order, behavior, labels and recovery. Product category, device and runtime can require different compositions. No single pixel position fits all ecommerce.

## Core versus optional

The ecommerce profile selects storefront journeys and their dependency closure. Other existing IDs remain compatible optional references, excluded from the default catalog view. Do not delete source still adopted by clients. Shorten repeated prose; preserve inputs, states, keyboard/focus and adapter boundaries.

## Acceptance

Build and static validation; browser checks across brands/modes, 320px, keyboard, reduced motion; selected export with hashes; tenant theme isolation; Tailwind compiler output; Figma native components and visual review. Real cart/payment/order and assistive technology acceptance remain project work.

## Existing source inventory

| ID | Kind | Decision |
| --- | --- | --- |
| `button` | component | Reuse; Tailwind and Figma representation |
| `link` | component | Reuse; Tailwind and Figma representation |
| `icon-button` | component | Reuse; Tailwind and Figma representation |
| `field` | component | Reuse; Tailwind and Figma representation |
| `text-input` | component | Reuse; Tailwind and Figma representation |
| `textarea` | component | Reuse; Tailwind and Figma representation |
| `select` | component | Reuse; Tailwind and Figma representation |
| `checkbox` | component | Reuse; Tailwind and Figma representation |
| `radio` | component | Reuse; Tailwind and Figma representation |
| `switch` | component | Reuse; Tailwind and Figma representation |
| `file-input` | component | Optional reference |
| `range` | component | Optional reference |
| `date-input` | component | Reuse; Tailwind and Figma representation |
| `search-input` | component | Reuse; Tailwind and Figma representation |
| `header` | component | Reuse; Tailwind and Figma representation |
| `breadcrumbs` | component | Reuse; Tailwind and Figma representation |
| `pagination` | component | Reuse; Tailwind and Figma representation |
| `tabs` | component | Reuse; Tailwind and Figma representation |
| `disclosure-nav` | component | Reuse; Tailwind and Figma representation |
| `stepper` | component | Reuse; Tailwind and Figma representation |
| `alert` | component | Reuse; Tailwind and Figma representation |
| `toast` | component | Reuse; Tailwind and Figma representation |
| `progress` | component | Optional reference |
| `skeleton` | component | Reuse; Tailwind and Figma representation |
| `empty-state` | component | Reuse; Tailwind and Figma representation |
| `badge` | component | Reuse; Tailwind and Figma representation |
| `avatar` | component | Optional reference |
| `icon` | component | Reuse; Tailwind and Figma representation |
| `image` | component | Reuse; Tailwind and Figma representation |
| `card` | component | Reuse; Tailwind and Figma representation |
| `accordion` | component | Reuse; Tailwind and Figma representation |
| `divider` | component | Reuse; Tailwind and Figma representation |
| `table` | component | Optional reference |
| `stat` | component | Optional reference |
| `list` | component | Reuse; Tailwind and Figma representation |
| `dialog` | component | Reuse; Tailwind and Figma representation |
| `drawer` | component | Reuse; Tailwind and Figma representation |
| `tooltip` | component | Reuse; Tailwind and Figma representation |
| `price` | component | Reuse; Tailwind and Figma representation |
| `rating` | component | Reuse; Tailwind and Figma representation |
| `quantity-selector` | component | Reuse; Tailwind and Figma representation |
| `variant-picker` | component | Reuse; Tailwind and Figma representation |
| `product-card` | component | Reuse; Tailwind and Figma representation |
| `cart-item` | component | Reuse; Tailwind and Figma representation |
| `container` | layout | Reuse; Tailwind and Figma representation |
| `stack` | layout | Reuse; Tailwind and Figma representation |
| `cluster` | layout | Reuse; Tailwind and Figma representation |
| `grid` | layout | Reuse; Tailwind and Figma representation |
| `sidebar` | layout | Reuse; Tailwind and Figma representation |
| `section` | layout | Reuse; Tailwind and Figma representation |
| `hero` | pattern | Optional reference |
| `feature-grid` | pattern | Optional reference |
| `pricing-comparison` | pattern | Optional reference |
| `site-footer` | pattern | Optional reference |
| `purchase-panel` | pattern | Reuse; Tailwind and Figma representation |
| `collection-filters` | pattern | Reuse; Tailwind and Figma representation |
| `cart-summary` | pattern | Reuse; Tailwind and Figma representation |
| `form-validation` | pattern | Reuse; Tailwind and Figma representation |
| `auth-form` | pattern | Reuse; Tailwind and Figma representation |
| `dashboard-toolbar` | pattern | Optional reference |
| `consent-banner` | pattern | Reuse; Tailwind and Figma representation |
| `media-gallery` | pattern | Reuse; Tailwind and Figma representation |
| `landing-page` | template | Optional reference |
| `collection-page` | template | Reuse; Tailwind and Figma representation |
| `product-page` | template | Reuse; Tailwind and Figma representation |
| `cart-page` | template | Reuse; Tailwind and Figma representation |
| `dashboard-page` | template | Optional reference |
| `settings-page` | template | Optional reference |
| `content-page` | template | Optional reference |
| `onboarding-page` | template | Optional reference |
| `testimonial` | pattern | Optional reference |

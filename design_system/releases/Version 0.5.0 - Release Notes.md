# Version 0.5.0 — storefront visual refresh

[Changelog](../governance/Design%20System%20-%20Changelog.md) · [Status](../governance/Design%20System%20Status%20and%20Roadmap.md) · [Agency default theme](../themes/agency-default/Agency%20Default%20-%20Theme.md) · [Visual research](../references/Storefront%20Visual%20Direction%20-%202026.md)

This release makes the default library read like a contemporary e-commerce storefront rather than a generic
component sampler. It is a visual and composition release: the 45 component IDs, their variant attributes,
sizes, tones, states and dependency closures are unchanged. Consumers can adopt the new tokens and reference
CSS without renaming existing markup.

## Design direction

- **Product-first neutrals.** Warm canvas (`#F8F7F3`), white surfaces, stone media stages and near-black
  text replace the green-tinted page wash. Brand green is reserved for primary actions, links and focus.
- **Two border tiers.** Hairline borders (`--ss-color-border`) separate cards and rows; a stronger control
  border (`--ss-color-border-strong`) meets the 3:1 threshold for inputs, checkboxes, radios, steppers and
  selectable controls.
- **Retail colour semantics.** Sale uses a restrained burnt red; star fills use a bright gold
  (`--ss-color-rating-star`) while rating text uses a darker gold (`--ss-color-rating`) that meets 4.5:1 on
  every light surface.
- **Commerce geometry.** Controls are 8px-radius and 44px tall; cards use 12px radius with a 1px/3px shadow;
  buttons use a 600 weight and no longer default to pill shapes. Pills remain explicit variants.
- **System typography.** Inter when installed, then the platform UI font. No network font request.

## Component changes

- **Product card** is rebuilt around edge-to-edge media: 4:5 default crop, neutral studio backdrop, 12px media
  radius, uppercase sale flags, a 36px glass wishlist button, compact rating and price hierarchy, muted
  delivery metadata, and a neutral add-to-cart that fills ink on hover. The card itself is borderless so the
  product image carries the tile. Deal, editorial, overlay, horizontal and mini frames keep their contracts.
- **Site header** gains a container-aware storefront layout: identity, pill search, quiet icon cluster,
  count bubble, centered department row and mounted announcement bar. Header padding values now render
  (the previous underscore-separated custom properties were invalid CSS).
- **Forms** use accessible control borders, subtle inset field shadows and a soft action-tinted focus ring.
  Choice rows, tiles, switches and variant pickers inherit the lighter chrome; variant chips select to ink
  with white text, while swatches keep their image with a high-contrast ring.
- **Commerce feedback** keeps the tone system but uses warmer surfaces: sale badges, delivery promises,
  order status, toasts, alerts, progress and cart summaries now share one neutral frame language.
- **Bugs fixed:** invalid `--ss-*` values containing underscores (header, tooltip, alert, empty-state,
  product image ratio); rating histogram link/grid collapse and zero-height fills; missing space in the
  file-input minimal picker; media gallery forcing an aspect-ratio change; the purchase panel and collection
  filters using labels outside the variant-option wrapper; the cart template accidentally appending an empty
  state.

## Composition changes

- **Purchase panel** is now a real buy box: brand eyebrow, title, rating, price with sale context, colour and
  size option groups, quantity, add-to-cart, secondary buy action, delivery/returns promise and help copy.
- **Product media gallery** has a primary 4:5 frame and three selectable thumbnail crops; the demo script no
  longer changes the frame ratio when switching crops.
- **Collection filters** present a filter rail beside a proper product-card preview and active filter chips.
- **Cart summary** is a bordered order panel with line totals, free-delivery context, promo entry, checkout
  action, payment note and trust copy.
- **Site footer** is a modern four-column footer with brand copy, social slots, email capture, shop/help/studio
  navigation, legal links and currency/payment metadata.
- **Order status** is a fulfilment card with a status header, horizontal progress stepper, delivery window,
  item recap, totals and a help disclosure.
- **Page recipes.** Collection is a filter rail plus a six-card product grid and pagination. Product is a
  two-column gallery and buy box with supporting details and related products. Cart is a cart-line list plus
  an authoritative order summary.

## Verification

- `python3 tools/build.py` and `python3 tools/validate.py` pass after regenerating the Figma snapshot.
- Static token contrast checks cover 104 pairs, including rating text, dark rating chips and control borders.
- Browser checks cover every reference in `agency-default`/`editorial` and light/dark at 1280px and 320px,
  plus the catalog, keyboard interactions, reduced motion and the export closure.
- Sample copy remains illustrative. No live stock, price, delivery, rating or payment claim is made.

## Adoption notes

Copy the changed token files, component reference CSS and any selected pattern/template sources. Existing
client overrides on `--ss-color-border` continue to work for hairlines; add `--ss-color-border-strong` when
the client needs a custom control border. `--ss-color-rating` is now rating text; use
`--ss-color-rating-star` for star fills. Do not copy the generated bundle into a client project.

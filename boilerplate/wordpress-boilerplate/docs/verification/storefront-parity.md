# WordPress storefront parity verification

2026-11-11; local WordPress 7.1.4 / WooCommerce 11.2.2 / PHP 8.3.36.
Changes remain uncommitted; the sibling Shopify repository was read only.

- `bun run check`: 28 valid service manifests, 19 selected modules, strict
  validation of 76 components / 482 props / 522 slots, parity contract, 11 CLI
  tests and 41 assertions passed. Component equivalents cover 68 reference
  source files, six layouts and 21 Shopify section types.
- `bun run agency lint --all`, modified PHP lint and JavaScript syntax checks
  passed. Composer validation passed; Woo 11.2.2 was added to the lockfile with
  no other package updates. Required plugin installation/activation succeeded.
- `bun run components:smoke` and `components:gallery`: all 76 individual and
  combined Gutenberg renders passed, including existing unique-ID checks.
- `bun run test:storefront`: 67 live regression checks passed for public/draft/
  protected/hidden catalogue behavior, sale selection, positive/negative product
  reads, variation selection, search, pagination, recommendation visibility,
  section registration/configuration, content escaping, native checkout policy,
  optional consent registration and theme/core asset version behavior.
- `bun run test:commerce`: actual HTTP Store API calls verified missing-nonce
  and private-account denial; cart add/update/remove; stock overflow rejection;
  variation add/remove; 10% coupon; $5 shipping; offline COD checkout; persisted
  $41 order; correct-key confirmation and invalid-key denial; and empty cart.
  Test order was cancelled/trashed with Woo CRUD; fixture products/coupons were
  trashed. No payment was collected. This passed after HPOS became active.
- Home, collections, shop, category, variable product, account, cart, checkout,
  wishlist, search and both galleries returned 200 (empty checkout redirects to
  cart). Product HTML contains the native review form and Woo Product JSON-LD.
- Brave desktop and 390×844 device viewport: homepage typography, hero,
  new-arrivals grid and header inspected. Keyboard mobile menu opened/closed
  and native Mini-Cart opened with its real empty state. Gutenberg Home showed
  three separate blocks; selecting Product grid displayed its category/tag,
  limits/columns, ordered IDs, sale/featured, wishlist/rating and action controls.
  These editor settings were inspected without saving changes to the page.
- First wp-admin initialization exposed four pending local orders before Woo's
  automatic HPOS switch. `wp wc hpos sync` synchronized them through native Woo
  APIs; wp-admin then loaded and HPOS reported enabled. Development seed keeps
  the preview out of Woo coming-soon mode; production visibility is untouched.
- Root `bun run dev` started all three healthy services, activated the required
  plugin, printed local URLs and watched source changes. Ordinary starts now
  reuse the cached image; `--build` or `--setup` rebuild deliberately. Ctrl-C
  stopped the watcher; containers remain running.
- Shopify source hashes passed the read-only parity check. Contract checks and
  browser inspection do not prove pixel equality across different catalogues,
  device sizes or Shopify-hosted versus Woo-native checkout.

Before each client launch, configure actual content, gateways, shipping/tax,
email/newsletter and external services. Verify approved/declined real gateway
payments, refunds, customer account isolation, notifications, consent, tablet/
mobile purchase flows and a complete keyboard/accessibility pass against that
client's selected extensions. No production provider activation is claimed.

## Product-page UI follow-up — 2026-11-11

Rebuilt the product presentation with a responsive native Woo gallery (responsive
full-size image sources, zoom/lightbox/thumbnail support), category/title/price/
stock hierarchy, sticky desktop purchase column, accessible size buttons over
native selects, and a quantity stepper over the original Woo quantity input.
Native variation events update availability and image state. Without JavaScript,
native selects/forms and linked gallery images remain usable. Large option lists
and arbitrary-step quantity inputs retain their native controls.

Details/attribute disclosures, reviews and recommendations are separate visual
sections. Recommendations are now an independent template block with their own
limit/source controls. No product description, price, inventory, policy, review
or delivery claim was invented or changed.

Verified PHP lint, JS syntax, composition/component checks and CLI tests; the
existing HTTP cart/checkout/order test passed. In Brave, selected Small, changed
quantity to 2 and submitted the real native form; Mini-Cart showed Sweater / Small
/ quantity 2 / subtotal $96. Removed those test items and confirmed the empty
cart. Native full-screen image gallery opened. Desktop and 390px mobile gallery/
purchase-panel screenshots were inspected. Browser console showed existing Woo
Interactivity API deprecation warnings; no new product-script errors were shown.

# Commerce Services

A reusable WooCommerce domain layer and section adapter for the agency
boilerplate. It turns catalogue, cart, customer, checkout and order behaviour
into small services and exposes them through global PHP helpers, REST routes,
shortcodes and the Agency UI component package.

The block is intentionally thin at the edge: **business decisions live in
`lib/`**, reusable functions in `utils/`, and presentation in
`modules/components`. A client tunes settings, presets and component props; it
does not fork the logic.

## What is in the box

```text
modules/commerce/
├── module.json              # settings, presets, composition contract
├── commerce.php             # bootstrap, assets, shortcodes
├── lib/
│   ├── Settings.php         # typed settings, URLs, brand, interpolation
│   ├── Pagination.php    # bounded numbered-page state
│   ├── Search.php        # normalised public product suggestions/URLs
│   ├── Recommendations.php # Woo related, upsells and cart cross-sells
│   ├── Variants.php      # Woo variation matching and bounded DTOs
│   ├── Validation.php    # reusable form field validation
│   ├── Money.php            # currency formatting, discounts, parsing
│   ├── Permission.php       # nonce, capability and rate-limit boundaries
│   ├── ProductRepository.php# catalogue query + normalised product DTO
│   ├── Collections.php      # public categories + media -> collection cards
│   ├── RecentlyViewed.php   # bounded session-only product history
│   ├── Filters.php          # query-string filters, chips, URLs
│   ├── Cart.php             # add/update/remove/clear/coupons/totals
│   ├── Coupons.php          # coupon validation over WC_Coupon
│   ├── Wishlist.php         # user/session/guest wishlist persistence
│   ├── Auth.php             # login, register, logout, reset, password policy
│   ├── Orders.php           # customer orders, downloads, address book
│   ├── Checkout.php         # field map, gateways, terms, validation
│   ├── Templates.php        # domain DTO -> component arguments
│   └── Rest.php             # agency/v1 routes and permissions
├── utils/helpers.php        # guarded global API for themes and blocks
└── assets/
    ├── commerce.css         # cross-section utility styles
    └── commerce.js          # progressive enhancement over the REST API
```

## Requirements and composition

The default composition now includes this service and WooCommerce. The theme
renders live adapters from `wordpress/themes/agency-block-theme/sections`, with
84 reusable components under `modules/components`. Root `bun run dev` starts
all native services; `/sections/` and `/design-system/` expose the two galleries.
The storefront uses WooCommerce's native Mini-Cart, Cart/Checkout Blocks and
product variation forms. The older `agency_commerce_*` render helpers remain
available for custom client compositions.

`recently_viewed_enabled` (boolean, default `true`) turns on the recently viewed section. As on the
Shopify storefront, the history (up to 15 product IDs) lives in the shopper's browser (localStorage key
`agency:recently-viewed`, written by the theme's `assets/recently-viewed.js`). No cookie is set, so product
pages stay cacheable. The section renders an empty placeholder and the browser fills it from
`GET /wp-json/agency/v1/recently-viewed?ids=…`, which only returns visible, published products.

- `requires`: `core`, `woocommerce`
- `requiresPlugins`: `woocommerce`
- `recommends`: `components`, `email`, `crm-webhooks`

Enable it for a store client:

```json
{
  "include": ["woocommerce", "commerce", "components"],
  "presets": { "commerce": "storefront" }
}
```

The module never writes orders with raw `wp_posts`/`postmeta`. Orders, carts and
customers go through WooCommerce CRUD/HPOS APIs.

## Three ways to use it

### 1. Render a complete section

```php
echo agency_commerce_render('product-detail', ['id' => 42]);
echo agency_commerce_render('product-grid', ['category' => ['totes'], 'per_page' => 8]);
echo agency_commerce_render('filters');
echo agency_commerce_render('cart', ['variant' => 'page', 'open' => true]);
echo agency_commerce_render('checkout');
echo agency_commerce_render('account');
echo agency_commerce_render('footer');
```

`agency_commerce_render()` maps live domain data to the matching component. Any
second argument is a normal component override, so a client can tune layout,
labels, columns and CSS variables without copying markup.

### 2. Use the domain services directly

```php
$result = agency_commerce_products([
    'category' => ['totes'],
    'min_price' => 20,
    'max_price' => 80,
    'rating' => 4,
    'stock' => 'in_stock',
    'orderby' => 'price-asc',
    'page' => 1,
]);

$line = agency_commerce_add_to_cart(42, 2, ['variation_id' => 43]);
if (is_wp_error($line)) {
    // $line->get_error_message() is safe to display.
}
```

### 3. Use a shortcode in any pattern or classic page

```text
[agency_commerce_product id="42"]
[agency_commerce_product_grid category="totes" per_page="8"]
[agency_commerce_filters]
[agency_commerce_toolbar]
[agency_commerce_cart]
[agency_commerce_checkout]
[agency_commerce_account]
[agency_commerce_auth mode="register"]
[agency_commerce_wishlist]
[agency_commerce_orders]
[agency_commerce_reviews id="42"]
[agency_commerce_category_nav]
[agency_commerce_footer]
[agency_commerce_announcement]
```

Shortcodes are registered only when `enable_shortcodes` is true.

## Public PHP API

Every function is guarded with `function_exists` and returns data or escaped
component HTML.

| Function | Returns |
| --- | --- |
| `agency_commerce_setting($key, $default)` | one resolved setting |
| `agency_commerce_money($amount, $overrides)` | formatted money string |
| `agency_commerce_pages()` | cart, checkout, account, shop, terms, home URLs |
| `agency_commerce_product($id)` | normalised product DTO or `null` |
| `agency_commerce_products($args)` | `items`, `total`, `pages`, `page` |
| `agency_commerce_filter_groups()` | filter group definitions |
| `agency_commerce_filters($query)` | groups, active chips, sort, result count |
| `agency_commerce_cart()` | cart summary |
| `agency_commerce_add_to_cart($id, $qty, $variation, $data)` | summary or `WP_Error` |
| `agency_commerce_update_cart($lineKey, $qty)` | summary or `WP_Error` |
| `agency_commerce_remove_cart($lineKey)` | summary or `WP_Error` |
| `agency_commerce_clear_cart()` | summary |
| `agency_commerce_apply_coupon($code)` | summary or `WP_Error` |
| `agency_commerce_remove_coupon($code)` | summary or `WP_Error` |
| `agency_commerce_wishlist()` | ids, count, items |
| `agency_commerce_wishlist_toggle($id)` | summary or `WP_Error` |
| `agency_commerce_login($login, $password, $remember)` | user + redirect or `WP_Error` |
| `agency_commerce_register($data)` | user + redirect or `WP_Error` |
| `agency_commerce_logout()` | redirect |
| `agency_commerce_current_user()` | user DTO or `null` |
| `agency_commerce_checkout()` | full checkout state |
| `agency_commerce_validate_checkout($fields)` | `valid` + `errors` |
| `agency_commerce_orders($limit, $page)` | customer order page |
| `agency_commerce_order($id)` | order DTO or `null` |
| `agency_commerce_render($section, $args)` | escaped section HTML |
| `agency_commerce_product_card($id, $overrides)` | escaped product card HTML |
| `agency_commerce_add_to_cart_form($id, $args)` | progressive-enhancement form |
| `agency_commerce_is_woo_active()` | boolean |

### Normalised product DTO

Every product consumer receives the same keys:

```text
id, name, slug, type, sku, url, description, short_description,
price, display_price, regular_price, sale_price, price_formatted,
regular_formatted, sale_formatted, discount_label, currency,
on_sale, in_stock, stock_quantity, stock_status, low_stock,
rating, review_count, rating_counts, image, gallery, categories, tags,
attributes, variations, badge, delivery, add_to_cart { url, text, description }
```

A component never needs to know whether a value came from a simple product, a
variation or a cached DTO.

### Normalised cart summary

```text
available, is_empty, items[], item_count, currency,
subtotal, subtotal_raw, discount, discount_raw, shipping, shipping_raw,
tax, tax_raw, total, total_raw, savings, savings_raw,
needs_shipping, coupons[], free_shipping { enabled, qualified, progress, message },
urls { cart, checkout, account, shop, terms, home }, messages[]
```

Each cart line also carries `line_key`, `product_id`, `variation_id`, quantity
bounds, options, formatted prices, delivery and state.

## REST API

Namespace: `agency/v1`. Mutating routes require the standard `X-WP-Nonce`
(`wp_rest`) header and a real permission callback. Public catalogue reads are
non-mutating and return published products only.

| Method | Route | Permission |
| --- | --- | --- |
| GET | `/products` | public read |
| GET | `/products/{id}` | public read |
| GET | `/products/{id}/related` | public read |
| GET | `/products/filters` | public read |
| GET | `/search/suggest?q=` | public read |
| GET | `/cart` | REST nonce + rate limit |
| POST | `/cart/items` | REST nonce + rate limit |
| PATCH | `/cart/items/{key}` | REST nonce + rate limit |
| DELETE | `/cart/items/{key}` | REST nonce + rate limit |
| POST | `/cart/clear` | REST nonce + rate limit |
| POST | `/cart/coupons` | REST nonce + rate limit |
| DELETE | `/cart/coupons/{code}` | REST nonce + rate limit |
| GET | `/wishlist` | wishlist enabled + nonce |
| POST | `/wishlist` | wishlist enabled + nonce |
| DELETE | `/wishlist/{id}` | wishlist enabled + nonce |
| GET | `/auth/nonce` | public read; returns a fresh REST nonce for the current cookie |
| POST | `/auth/login` | nonce + auth rate limit |
| POST | `/auth/register` | nonce + auth rate limit |
| POST | `/auth/logout` | signed-in customer + nonce |
| POST | `/auth/lost-password` | nonce + auth rate limit |
| POST | `/auth/reset-password` | nonce + auth rate limit |
| GET | `/account` | signed-in customer + nonce |
| GET | `/account/orders` | signed-in customer + nonce |
| GET | `/account/orders/{id}` | owner or `manage_woocommerce` |
| GET | `/account/downloads` | signed-in customer + nonce |
| GET | `/account/addresses` | signed-in customer + nonce |
| POST | `/account/addresses` | signed-in customer + nonce |
| GET | `/checkout` | nonce + guest policy |
| POST | `/checkout/validate` | nonce + guest policy |

Rate limits use the generated `agency_rate_limit()` helper. Authentication uses
the configured `auth_rate_limit` and `auth_rate_window`.

## Settings

All settings are read through `agency_setting('commerce', ...)`, so an
environment variable or the `agency_commerce_setting` filter can override them.

### Catalogue and money

| Setting | Type | Default | What it changes |
| --- | --- | --- | --- |
| `store_currency` | string | `""` | Formatting currency; empty follows WooCommerce |
| `price_decimals` | integer | `2` | Decimal places |
| `price_decimal_separator` | string | `.` | Decimal separator |
| `price_thousand_separator` | string | `,` | Thousand separator |
| `price_display_mode` | enum | `auto` | `auto`, `incl`, `excl` tax display |
| `catalog_page_size` | integer | `12` | Default page size |
| `low_stock_threshold` | integer | `3` | Low-stock badge threshold; `0` disables |
| `product_image_ratio` | enum | `4 / 3` | Default card and gallery ratio |
| `enable_reviews` | boolean | `true` | Review summaries and product tabs |
| `catalog_filters` | array | `["category","price","rating","stock","attribute"]` | Enabled filter groups |

### Cart and storefront

| Setting | Type | Default | What it changes |
| --- | --- | --- | --- |
| `cart_page` | string | `cart` | Cart page slug |
| `checkout_page` | string | `checkout` | Checkout page slug |
| `account_page` | string | `my-account` | Account page slug |
| `shop_page` | string | `shop` | Shop page slug |
| `add_to_cart_redirect` | enum | `none` | `none`, `cart`, `checkout`, `url` |
| `add_to_cart_redirect_url` | string | `""` | Custom redirect |
| `mini_cart_mode` | enum | `drawer` | `drawer`, `page`, `none` |
| `free_shipping_threshold` | number | `0` | Threshold used by the cart progress message |
| `coupons_enabled` | boolean | `true` | Apply/remove coupon service |
| `delivery_note` | string | `Free delivery over {threshold}` | Product delivery line |
| `returns_note` | string | `30-day returns` | Product trust note |
| `dispatch_note` | string | `Dispatches in 1–2 business days` | Product dispatch note |

### Wishlist

| Setting | Type | Default | What it changes |
| --- | --- | --- | --- |
| `enable_wishlist` | boolean | `true` | Wishlist service and REST routes |
| `wishlist_storage` | enum | `user_meta` | `user_meta` or `session` |
| `wishlist_max_items` | integer | `50` | Maximum saved products |
| `wishlist_ttl_days` | integer | `30` | Guest wishlist lifetime |

### Authentication

| Setting | Type | Default | What it changes |
| --- | --- | --- | --- |
| `auth_allow_registration` | boolean | `true` | Registration service |
| `auth_require_terms` | boolean | `true` | Terms checkbox on registration |
| `auth_min_password_length` | integer | `8` | Minimum password length |
| `auth_login_redirect` | string | `""` | Destination after login |
| `auth_logout_redirect` | string | `""` | Destination after logout |
| `auth_rate_limit` | integer | `10` | Attempts per window |
| `auth_rate_window` | integer | `300` | Window in seconds |

### Checkout

| Setting | Type | Default | What it changes |
| --- | --- | --- | --- |
| `checkout_guest` | boolean | `true` | Guest checkout |
| `checkout_terms_page` | string | `""` | Terms page slug |
| `checkout_phone_required` | boolean | `false` | Require billing phone |
| `checkout_newsletter_opt_in` | boolean | `false` | Add marketing consent field |

### Presentation and operations

| Setting | Type | Default | What it changes |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Load the block |
| `enqueue_assets` | boolean | `true` | Front-end script and utility CSS |
| `enable_shortcodes` | boolean | `true` | Register `[agency_commerce_*]` |
| `rest_enabled` | boolean | `true` | Register `agency/v1` routes |
| `footer_menu_location` | string | `footer` | Footer column menu location |
| `footer_legal_menu_location` | string | `legal` | Footer legal menu location |
| `announcement_enabled` | boolean | `false` | Announcement section |
| `announcement_text` | string | `Free delivery on orders over {threshold}` | Bar message |
| `announcement_label` | string | `Shop the collection` | Link label |
| `announcement_url` | string | `""` | Link URL; empty uses shop |
| `announcement_tone` | enum | `contrast` | Bar tone |

## Presets

| Preset | Use it for |
| --- | --- |
| `default` | Standard WooCommerce store |
| `storefront` | Balanced DTC defaults with drawer cart, guest checkout, wishlist and reviews |
| `marketplace` | Dense catalogue, square media, larger page size |
| `membership` | Accounts-first store, no guest checkout, persistent wishlist |
| `minimal` | Catalogue-first, page mini cart, no wishlist or reviews |

## Hooks and filters

| Hook | Purpose |
| --- | --- |
| `agency_commerce_ready` | Fires after the domain layer initialises |
| `agency_commerce_setting` | Override one resolved setting |
| `agency_commerce_page_urls` | Override storefront URLs |
| `agency_commerce_money_format` | Override the formatted money string |
| `agency_commerce_sort_options` | Add or remove catalogue sort options |
| `agency_commerce_filter_groups` | Add or remove filter groups |
| `agency_commerce_add_to_cart_args` | Change product, quantity, variation or cart item data |
| `agency_commerce_cart_added` | After a successful add |
| `agency_commerce_cart_updated` | After a successful quantity update |
| `agency_commerce_cart_removed` | After a line is removed |
| `agency_commerce_coupon_applied` | After a coupon is applied |
| `agency_commerce_coupon_removed` | After a coupon is removed |
| `agency_commerce_wishlist_added` | After a product is saved |
| `agency_commerce_wishlist_removed` | After a product is removed |
| `agency_commerce_login_failed` | After a failed login |
| `agency_commerce_customer_registered` | After account creation |
| `agency_commerce_address_saved` | After an address book update |
| `agency_commerce_checkout_steps` | Change the checkout step labels |
| `agency_commerce_auth_social` | Provide social sign-in links |
| `agency_commerce_footer_social` | Provide footer social links |
| `agency_commerce_newsletter_action` | Change the footer newsletter action URL |

## Progressive enhancement

The server-rendered sections work without JavaScript:

- Add-to-cart forms post to WooCommerce's real add-to-cart URL.
- Auth forms are real native forms; the progressive-enhancement script submits
  them to the commerce REST auth routes. The action URL stays configurable when
  a client uses a different identity provider.
- Filters and sort are normal GET forms.
- Checkout fields are a normal POST to WooCommerce checkout, including its
  nonce and the ship-to-different-address flag the adapter supplies.
- Announcement and drawer are readable without motion.

### Search as you type

`GET agency/v1/search/suggest?q=…` returns up to six products (name, URL,
formatted price, sale price, stock and a thumbnail) and up to four matching
product categories, plus the URL of the full product search page. Terms are
trimmed and capped at 100 characters. Terms shorter than two characters return
empty lists without a query. Each term is cached in a transient for five
minutes, and the response is sent with `Cache-Control: public, max-age=60`.
Logic lives in `Search::suggest()`; run
`php modules/commerce/tests/search-suggest-tests.php` to test it.

The theme's `assets/search.js` uses it on every `form.storefront-search`. The
input becomes an ARIA combobox with a listbox. Arrow keys move through the
options, Enter opens the active one, and Escape closes the list. A polite live
region reads out the result count. Without JavaScript, or if the request
fails, the form is a normal GET search.

### Announcement bar

The theme's `parts/header.html` starts with the
`agency-storefront/announcement-bar` block. It renders `Templates::announcement()`
from the `announcement_*` settings and outputs nothing while
`announcement_enabled` is off. Block attributes only override the settings when
an editor changes them from the component default.

`assets/commerce.js` upgrades them with REST cart mutations, a cart drawer,
wishlist toggles, filter auto-submit and toast feedback. It exposes a small
`window.agencyCommerceApi` object for integrations. If the script is disabled,
the PHP and WooCommerce paths remain authoritative.

## Security boundaries

- Nonces protect CSRF; every mutating route also checks account or capability.
- `permission_callback` is never `__return_true` for a mutating route.
- Public product reads are non-mutating and expose published data only.
- Wishlist guest tokens are random, HTTP-only cookies mapped to transients.
- Authentication is rate-limited by IP and returns a generic login error.
- Order reads enforce customer ownership unless the user can
  `manage_woocommerce`.
- Checkout validation is a helper; WooCommerce still performs the authoritative
  validation and creates the order through its own handler.
- No WooCommerce `/wc/v3` consumer secret is ever exposed to a browser.
- No raw `wp_posts`/`postmeta` order writes.

## Verification

```bash
bun run agency validate
bun run agency lint commerce
bun run agency sync

docker run --rm -v "$PWD":/app -w /app php:8.3-cli sh -c \
  'find modules/commerce -name "*.php" -print0 | xargs -0 -n1 php -l'

# After a store is running:
curl -s http://localhost:8080/wp-json/agency/v1/products?per_page=2
curl -s http://localhost:8080/wp-json/agency/v1/products/filters
```

Any commerce change should be tested through cart and checkout, not only unit
tests: add a product, change quantity, remove it, apply a coupon, start checkout
and verify the order appears in the account order list.

## Extending it

1. Add a new service class in `lib/` with typed settings and no output.
2. Expose it through a guarded helper in `utils/helpers.php`.
3. Add a REST route in `lib/Rest.php` only with a real permission callback.
4. Add a component adapter method in `lib/Templates.php`.
5. Document the setting in `module.json` and this README.
6. Run the verification commands above.

## Native storefront integration

The live theme exposes section-specific Gutenberg controls from
`inc/section-contracts.php`. Tune catalogue categories/tags, sale/featured
selection, ordered product IDs, card columns, hero media/content/actions,
FAQ/value-prop items, testimonial lists and footer groups. The homepage is three
independent editor blocks; safe seed migration 2 preserves merchant edits.
Pricing comparison and form-validation components add the remaining shared
presentation patterns. Prices/plans are caller-provided display data; a pricing
card does not create a subscription product. Product grids support
`grid`/`list`/`rail` (native carousel), Hero forwards all five layouts, and
`product-spotlight` uses `Templates::productSpotlight()` with `productId` to map
real product media, attributes and formatted prices. Editorial/comparison/review/
purchase-option components remain presentation-only until genuine data/providers
are supplied.

Additional public helpers:

| Helper | Contract |
| --- | --- |
| `agency_commerce_recommendations($id, $limit, $strategy)` | `related`, `upsell`, or `cross-sell`; Woo product DTOs |
| `agency_commerce_cross_sells($limit)` | Current Woo cart cross-sells, excluding products already in cart |
| `agency_commerce_variant($id, $selection)` | Native variation match or `null`; keys are attribute names or `attribute_*` |
| `agency_commerce_validate_form($values, $schema)` | Field => error messages for `required`, `email`, `minLength`, `maxLength` |

`Pagination::state()` reports empty/out-of-range pages without fictitious item
ranges. Product/search listings honor published status, catalogue/search
visibility and password protection; product-by-ID API reads reject drafts and
password-protected products. Direct hidden-product URLs follow Woo's native
published-product behavior. Sale sections use Woo's real sale product IDs.
`Variants::forProduct()` bounds API DTOs to 100 children; native Woo variation
forms/AJAX own authoritative selection for larger catalogues.

Native checkout honors `checkout_guest=false`,
`auth_allow_registration=false`, and `checkout_phone_required=true` in addition
to the custom adapters. Registration=true still requires Woo's account setting;
it does not automatically open registration. `checkout_newsletter_opt_in=true`
registers the optional `agency/marketing-consent` order checkbox through Woo's
additional-fields API. Woo stores consent; connect a real email provider before
subscribing anyone. Native product review forms preserve Woo's verified-buyer,
rating, login and moderation rules. Merchant review settings still apply.

Run `bun run test:storefront` for live data/visibility/section/policy regressions,
and `bun run test:commerce` for the HTTP purchase path. Both use local-only,
recoverable test fixtures. See [feature coverage](../../docs/architecture/ecommerce-features.md).

## Client administration

Use Settings → Client settings → Commerce for persisted non-sensitive business/presentation settings. Native WooCommerce owns guest checkout, account registration and phone requirement. `Settings` reads those saved native options rather than forcing them through `pre_option` filters. Site title uses WordPress General Settings. Products, media, menus and theme styles retain their native editors. Shipping/checkout changes require the affected purchase-path tests after saving.

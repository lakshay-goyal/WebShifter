# Input contracts and boundaries

Canonical catalog JSON is illustrated by `examples/merchant-catalog.json`.
`collected_at` is the time the source facts were actually observed. Re-reading an
old file never refreshes them. Product IDs are unique within the tenant.
Missing price/currency/stock/rights/image/dimensions block drafting for that product.
Destination URLs must be HTTPS and match the merchant store exactly; images must
match the store or explicit `image_hosts`. No URL is fetched by catalog validation,
so HTTP reachability and mobile checkout remain operator verification tasks.

`catalog_reader: shopify_export` accepts an envelope with `tenant_id`,
`collected_at`, and `products`; each row needs `id`, `title`, `product_type`,
`online_store_url`, `image: {src,width,height}`, explicit `price`, `currency`,
`in_stock`, `image_rights_confirmed`, and optional `verified_facts`.
Multi-variant Shopify products are rejected; flatten variants into distinct
canonical product rows to avoid selecting an invented price or stock state.

`catalog_reader: woocommerce_export` uses the same envelope. Rows use `id`, `name`,
`permalink`, `categories: [{name}]`, `images: [{src,width,height}]`, `price`,
explicit `currency`, `stock_status`, `image_rights_confirmed`, and `verified_facts`.
WordPress exports typically require adding store currency and media dimensions
from verified store evidence; missing fields stay unknown.

Research is a list of `KeywordOpportunity` records from merchant-approved SEO or
Pinterest research exports. Each needs keyword, category, observed_at and source
reference. Relative interest is optional and never converted to absolute search
volume. Old evidence is excluded; future evidence fails. Seasonal windows need
explicit start and end with timezones. No competitor scraping is implemented.

The LLM chooses product, keyword, format and existing fact keys. Python assembles
copy from those facts. This deliberately prevents an LLM from inserting discounts,
shipping promises or material claims into free-form text. It provides content
strategy selection rather than unrestricted copywriting or raster image generation.

The image adapter produces editable SVG layouts referencing merchant photography.
For a styled final image, visually review/export a raster PNG/JPEG and host it on
the merchant-approved CDN, update canonical media and regenerate before approval.
No generated raster image service, visual similarity model or photography engine
is included. Exact media/destination deduplication is deterministic.

Account creation, OAuth issuance/refresh, website claiming, native Shopify/
WooCommerce integration, actual tag/CAPI installation, ad activation, custom
storefront changes and live analytics are outside this repository's execution.
Their checklist status remains pending unless the operator supplies evidence.
The optional ads feature exports a readiness proposal, never creates spend.

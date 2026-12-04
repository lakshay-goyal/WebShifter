# Pinterest Engine

Tier-neutral Pinterest agent core (`tier: engine`), required by both `pinterest-agent` (one-time launch) and `pinterest-agent-premium`. Its entry loads classes only; the tier module registers its profile (`PinterestPluginFactory::registerProfile()`) with its own operation catalog and then calls `create($profile)->register()`.

It owns the connection resolver and API client, the WooCommerce catalog/evidence feed `/wp-json/agency/v1/pinterest/snapshot?profile=…` (registered once by whichever profile is composed; a profile that is not composed is refused), the workspace repository and operation factory, the profile-parameterised admin dashboard and the portable handoff archive. Settings stay in each tier module's namespace (`pinterest-agent.*`, `pinterest-agent-premium.*`), so existing configuration keeps working. Agency Agents uses `PinterestPluginFactory::primaryProfile()` (premium on premium clients, else launch) for Setup status, health and telemetry pulls.

Tests run once per profile module present in the checkout: `php modules/pinterest-engine/tests/pinterest-plugin-boundary-tests.php` and `pinterest-plugin-events-loopback-and-dashboard-tests.php` (pass `launch` or `premium` to run one). `php modules/pinterest-engine/tests/pinterest-woocommerce-catalog-feed-tests.php` covers the catalog feed: stock mapping, paging past 500 variants and headless storefront links.

On a headless site, set the headless module's `storefront_base_url` (an `https://` origin). The feed then swaps the origin of every product permalink to it and keeps the path and query. Without the headless module, or when the value is unset or invalid, the feed sends WordPress permalinks.

Stock: `instock` and `onbackorder` (continue selling) are in stock, `outofstock` is out of stock, and any other stock status stays unknown (`in_stock: null`). See [the integration guide](../../docs/pinterest-agent-integration.md).

## Erase all Pinterest data

Mu-plugin modules have no uninstall step. Administrators (`manage_options`) find **Erase all Pinterest data** at the bottom of the Pinterest page. To confirm, type `ERASE PINTEREST DATA`. It deletes every `agency_pinterest_*` option: settings for both profiles, saved evidence, the catalog preview and the dashboard cache. It also stops the premium review job. Pins already on Pinterest stay. Connection secrets in Agents → Setup stay. Source: `src/pinterest-store-data-erasure.php`. Test: `php modules/pinterest-engine/tests/pinterest-erase-all-data-tests.php`.

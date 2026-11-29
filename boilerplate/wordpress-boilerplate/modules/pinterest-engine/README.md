# Pinterest Engine

Tier-neutral Pinterest agent core (`tier: engine`), required by both `pinterest-agent` (one-time launch) and `pinterest-agent-premium`. Its entry loads classes only; the tier module registers its profile (`PinterestPluginFactory::registerProfile()`) with its own operation catalog and then calls `create($profile)->register()`.

It owns the connection resolver and API client, the WooCommerce catalog/evidence feed `/wp-json/agency/v1/pinterest/snapshot?profile=…` (registered once by whichever profile is composed; a profile that is not composed is refused), the workspace repository and operation factory, the profile-parameterised admin dashboard and the portable handoff archive. Settings stay in each tier module's namespace (`pinterest-agent.*`, `pinterest-agent-premium.*`), so existing configuration keeps working. Agency Agents uses `PinterestPluginFactory::primaryProfile()` (premium on premium clients, else launch) for Setup status, health and telemetry pulls.

Tests run once per profile module present in the checkout: `php modules/pinterest-engine/tests/pinterest-plugin-boundary-tests.php` and `pinterest-plugin-events-loopback-and-dashboard-tests.php` (pass `launch` or `premium` to run one). See [the integration guide](../../docs/pinterest-agent-integration.md).

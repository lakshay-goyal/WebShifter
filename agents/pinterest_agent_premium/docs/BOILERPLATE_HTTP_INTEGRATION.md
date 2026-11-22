# Boilerplate HTTP service integration

The follow-up request on 2026-11-22 expands the initial repository-only scope: the normal and premium agents now have authenticated HTTP adapters for the Shopify and WordPress plugins. Each agent remains standalone; no sibling package is imported. Existing CLI operations still work.

Use `examples/service-connections.json` as a template for server-owned tenant bindings. Each binding names the complete agent configuration, its own control-state directory, and independent viewer/operator secret environment references. Supply random values of at least 32 bytes. Credentials are never accepted through plugin forms or returned to a browser. Relative paths resolve beside the binding/config file.

Run `uv sync --frozen --extra dev`, then `pinterest-premium-api --connections /private/path/service-connections.json --port 8094` through `uv run --frozen`. The server defaults to loopback. Terminate HTTPS at a trusted reverse proxy and keep durable SQLite/artefact state on persistent disk. This does not deploy the service or activate a merchant account.

Routes:

- `GET /health`: non-sensitive protocol health.
- `GET /v1/tenants/{tenant}/dashboard`: viewer/operator role; reports, immutable drafts, jobs, cached handoff and command statuses.
- `GET /v1/tenants/{tenant}/reports/{id}`: saved premium review, scoped to the binding.
- `POST /v1/tenants/{tenant}/commands/{command}`: operator role and an `Idempotency-Key` of 16–100 letters, digits, underscores or hyphens.

Commands are an allowlist. Actor identity comes from the verified platform owner/admin through its server-side bridge. Every Pin still requires exact individual selection and approval; API access does not bypass current-source validation, duplicate reservations, dry/live separation or uncertain-outcome holds.

A repeated completed key returns the saved result. A conflicting payload or interrupted operation is held and must be inspected instead of replayed. One tenant mutation runs at a time in a service process; use one API worker and one scheduler owner per deployment. Underlying publishing claims remain in the existing tenant-scoped repositories. The HTTP adapter bounds request bodies and never accepts arbitrary CLI arguments, model credentials, configuration paths or live-policy settings from forms.

`pause` and `resume` control HTTP-managed operations. A disabled plugin pauses this service before disabling its local data feed. Legacy direct CLI workers do not consume the HTTP pause flag; route managed scheduling through this API when the plugin owns pause controls. No cron, public listener or real provider account was installed during development.

## Native product feed

The registered `boilerplate_http` source reads only its configured credential-free HTTPS URL, with an independent feed-token environment reference, no redirects, timeouts and response-size checks. It verifies the returned tenant and validates canonical product/evidence records. The plugin must be enabled before the feed can be read.

```json
{
  "source_options": {
    "snapshot_url": "https://store.example/PLATFORM_FEED_PATH",
    "feed_token_environment": "CLIENT_PINTEREST_FEED"
  }
}
```

Shopify feed: `/api/pinterest-agent/snapshot?shop=client.myshopify.com&profile=PROFILE`. WordPress feed: `/wp-json/agency/v1/pinterest/snapshot?profile=PROFILE`. Replace `PROFILE` with `launch` or `premium`. The normal source exports a launch catalog/research; premium exports a marketing snapshot. Prices/stock are native reads; research/measurement dates retain their actual observations. Missing stock quantities remain unknown rather than becoming fabricated inventory.

Plugin-owned board/category mappings and normal setup verification records are reloaded before managed operations. They may change merchant evidence and planning, never server credentials, model configuration or the live-publication opt-in. Changes invalidate old approvals as required by the existing policies.

## Activation and limits

The plugin guide in each boilerplate, `docs/pinterest-agent-integration.md`, covers module selection, server mapping, role tokens, merchant review, source coverage and scheduling. Native integration installation, account claiming, tracking validation, image synthesis, OAuth refresh and ad mutations are not added by this bridge. Normal cached ZIP deliverables remain readable after the Python service is disconnected. Premium store-side attribution requires canonical input/source integration; no unconfigured GA4 or order-attribution connector is implied.

HTTP tests use temporary databases and fake network/model boundaries. A connected loopback fixture additionally exercises real plugin handlers, catalog projections and Python workflows with synthetic Shopify identity and dry-run publication. No live credentials, models, account reads, posts or advertising spend were used.

# Boilerplate HTTP service integration

The follow-up request on 2026-11-22 expands the initial repository-only scope: the normal and premium agents now have authenticated HTTP adapters for the Shopify and WordPress plugins. Each agent remains standalone; no sibling package is imported. Existing CLI operations still work.

Use `examples/service-connections.json` as a template for server-owned tenant bindings. Each binding names the complete agent configuration, its own control-state directory, and independent viewer/operator secret environment references. Supply random values of at least 32 bytes. Credentials are never accepted through plugin forms or returned to a browser. Relative paths resolve beside the binding/config file.

Run `uv sync --frozen --extra dev`, then `pinterest-launch-api --connections /private/path/service-connections.json --port 8093` through `uv run --frozen`. The server defaults to loopback. Terminate HTTPS at a trusted reverse proxy and keep durable SQLite/artefact state on persistent disk. This does not deploy the service or activate a merchant account.

Routes:

- `GET /health`: non-sensitive readiness per tenant (by index, never ID): database writable, token status, scheduler heartbeat. `status` is `ok`, `degraded` (token missing/expired/refresh failing, or an enabled scheduler that has not run for 15 minutes) or `failing` (HTTP 503: storage not writable).
- `GET /v1/tenants/{tenant}/dashboard`: viewer/operator role; reports index, immutable drafts, jobs (state, attempts, next retry), `summary` counts (drafts, scheduled, pending, rate-limited, published, …), `token_health`, `scheduler`, `analytics`, queued `live_actions`, recent `product_events`, cached handoff and command statuses.
- `GET /v1/tenants/{tenant}/reports/{id}`: saved launch report (each `prepare` stores one) or premium review, scoped to the binding.
- `GET /v1/tenants/{tenant}/token-health`, `GET …/analytics`, `GET …/events?after=SEQ&limit=500`: viewer role.
- `POST /v1/tenants/{tenant}/commands/{command}`: operator role and an `Idempotency-Key` of 16–100 letters, digits, underscores or hyphens. Launch commands: `prepare`, `approve-pin`, `publish-pin`, `reconcile-accepted`, `enable-scheduler`, `disable-scheduler`, `apply-live-action`, `pause`, `resume`.
- `POST /v1/tenants/{tenant}/events/product`: operator role; `{"event_id","type","product_ids":[canonical ids],"occurred_at"?,"source"?}`; 202, deduplicated by `event_id` (same id with different content → 409). Processed after the response or by the next scheduler cycle.
- `POST /v1/tenants/{tenant}/scheduler/run`: operator role; one idempotent scheduler cycle for the tenant.
- `POST /v1/tenants/{tenant}/oauth`: operator role; installs an OAuth grant (write-only; returns token health).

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

The plugin guide in each boilerplate, `docs/pinterest-agent-integration.md`, covers module selection, server mapping, role tokens, merchant review, source coverage and scheduling. Native integration installation, account claiming, tracking validation, image synthesis and ad mutations are not added by this bridge (2:3 creatives only frame the merchant photo; OAuth refresh lives in the agent). Normal cached ZIP deliverables remain readable after the Python service is disconnected. Premium store-side attribution requires canonical input/source integration; no unconfigured GA4 or order-attribution connector is implied.

HTTP tests use temporary databases and fake network/model boundaries. A connected loopback fixture additionally exercises real plugin handlers, catalog projections and Python workflows with synthetic Shopify identity and dry-run publication. No live credentials, models, account reads, posts or advertising spend were used.

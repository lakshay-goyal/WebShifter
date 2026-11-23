# Read-only collection

`ClientDataSource.collect_client_data(tenant_id, window)` returns the canonical `CollectedClientData` in
`data_models/`. Adapters do not mutate stores, install plugins, record consent, or
send messages. `ClientDataSourceFactory` constructs adapters; `CombinedClientDataSource` combines
their results. All record IDs must be stable and scoped consistently within a
tenant. A source failure aborts collection rather than publishing invented zeros.

## Available adapters

| Kind | Input | Credentials | Boundary |
|---|---|---|---|
| `json` | Canonical CollectedClientData JSON | Local file permission | Offline fixture or pre-authorized export |
| `https` | Paginated canonical CollectedClientData feed | Bearer token environment reference | Requires an existing authorized endpoint |
| `shopify` | Admin GraphQL commerce records | Admin access token environment reference | Read-only Shopify commerce; no native WhatsApp ledger |
| `plugin_export` | Existing Shopify/WordPress per-conversation downloads | Operator supplies downloaded files | No headless dashboard login or plugin modification |

Configuration uses secret references only:

```json
{
  "kind": "shopify",
  "options": {
    "shop_domain": "client.myshopify.com",
    "token_env": "CLIENT_SHOPIFY_TOKEN",
    "api_version": "2026-10",
    "max_pages": 100,
    "include_checkouts": true,
    "include_recovery_urls": false
  }
}
```

The Shopify collector fetches current customer/variant state, orders created in
the requested window and abandoned checkouts updated in that window. Nested order
and checkout line items are paginated independently. Missing/repeated cursors,
page limits, HTTP failures and GraphQL errors are explicit failures. A larger
store may need larger bounded windows or a future bulk-operation adapter.

Shopify normally limits accessible order history to 60 days; additional access is
needed for older orders. `read_customers`, `read_products`, `read_orders` and the
merchant's abandoned-checkout permission are needed for the selected collections.
The schema lists additional order scopes as alternatives, not all mandatory
scopes. See [CustomerOrder access](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/CustomerOrder)
and [abandonedCheckouts](https://shopify.dev/docs/api/admin-graphql/2026-10/queries/abandonedCheckouts).

`abandonedCheckouts` includes recovered records; `completedAt` is retained as
`checkout.completed`. Its GraphQL ID is not a checkout webhook token. This adapter
does not guess a token from the ID or a recovery URL. Events therefore include
`data.checkout_id` and `data.requires_token_correlation=true`; executable recovery
requires an authoritative token mapping/recheck from a canonical event feed.
The optional recovery URL field needs protected customer-data access and will
have stricter access requirements from December 2026. See
[AbandonedCheckout](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/AbandonedCheckout).

Shopify phone/SMS/email records never grant WhatsApp consent. Shopify contact IDs
remain distinct from plugin conversation IDs until an independently verified
account link is supplied. Prices describe the store's default market currency.
Native Shopify Messaging is not represented as a readable messaging API.

## Canonical HTTPS feed

```json
{
  "kind": "https",
  "options": {
    "url": "https://client.example/authorized-premium-feed",
    "token_env": "CLIENT_FEED_TOKEN",
    "max_pages": 100
  }
}
```

Each GET carries `tenant_id`, ISO `start`, ISO `end` and an optional opaque
`cursor`. The server must return exactly:

```json
{
  "snapshot": {
    "tenant_id": "client",
    "collected_at": "2026-11-22T00:00:00Z",
    "contacts": [],
    "products": [],
    "orders": [],
    "messages": [],
    "interactions": [],
    "events": [],
    "capabilities": {"read_receipts": null},
    "warnings": []
  },
  "next_cursor": null
}
```

Use a stable dataset across pages. Keep entity IDs consistent. Conflicting copies
of products/orders/messages/events fail; exact duplicate entities deduplicate.
Unknown permission cannot overwrite known permission. Dated contact consent
merges use the latest record; a tied revocation wins. Human takeover is preserved.
Conflicting phone, customer identity or preferences fail for operator resolution.

`collected_at` must describe actual source freshness. Historical messages are
observations, not refreshed by their download time. The composite timestamp is
the oldest contributing source timestamp, so stale consent/catalog data cannot be
hidden by a newer source. Missing read/click/cost telemetry must remain unknown.

HTTP requests have a timeout, a 10 MB per-page limit, no redirects and bounded
pagination. Configured URLs must use HTTPS and cannot contain credentials or
point at literal private/loopback addresses. Tenant configuration is trusted
operator configuration, not a user-submitted arbitrary URL. Deployment-level
egress controls should restrict DNS-resolved destinations as well.

## Existing plugin downloads

```json
{
  "kind": "plugin_export",
  "options": {
    "tenant_id": "client",
    "paths": ["exports/conversation-1.json", "exports/conversation-2.json"]
  }
}
```

The adapter accepts the existing per-conversation envelope with `conversation`,
`messages`, `queries`, `statuses`, `interactions` and `transitions`. It preserves
the plugin's nested selection IDs, labels, accepted status, source/destination
nodes and pinned revisions. Read/delivery receipt ordering cannot downgrade a
message from read to delivered. Raw message bodies, private query text and media
contents are not imported into this analysis adapter.

The current download excludes the separate marketing-consent ledger and verified
account-link records. The adapter consequently leaves consent/identity unknown;
STOP suppression remains revoked. For live campaigns, supply these independently
through an authorized canonical feed. Country is also unknown unless supplied.

Exports without `exported_at` conservatively use their latest observed activity
as the snapshot timestamp and include a warning. File copy/mtime does not renew
freshness. Old or incomplete downloads are useful for reports but should not pass
live sending freshness checks. An operator must export every authorized
conversation of interest; the adapter cannot discover missing conversations.

WordPress/WooCommerce can use these existing exports or a canonical HTTPS feed.
WooCommerce-specific event capture, PHP workflows, dashboards and local Docker
development remain deferred under the conversation's Q7 decision.

## Extend and test

Implement `collect_client_data()` returning validated CollectedClientData records, then register a builder
with `ClientDataSourceFactory.register_data_source_builder("new_source", builder)`. No graph/service branch is
needed. A builder receives options, `EnvironmentCredentialReader` and an optional httpx
client. Tests use `httpx.MockTransport`, never production credentials or endpoints.

Run `.venv/bin/python -m pytest tests/data_sources -q`. The test module was
written before implementation; the initial run failed on missing source imports.
It covers tenant mismatch, explicit permission handling, timestamps, pagination,
redirect prevention, conflict merges, plugin choice normalization and GraphQL
errors. `docs/shopify-queries.graphql` contains the exact eight read operations.
Shopify AI Toolkit validated revision 2 against the 2026-10 schema successfully;
an invalid `UPDATED_AT` sort enum found in revision 1 was corrected to `CREATED_AT`.

# Source contracts and current integration limits

Collectors implement `SnapshotSource.collect(tenant_id, since, until)` and return a
validated `Snapshot`. Windows are timezone-aware and half-open: `[since, until)`.
They perform read operations only. They never change a Shopify app, WordPress
plugin, store customer, catalog, consent record, or provider setting.

## Factory inputs

```json
{
  "kind": "shopify",
  "options": {
    "shop_domain": "your-store.myshopify.com",
    "token_env": "CLIENT_SHOPIFY_TOKEN",
    "api_version": "2026-10",
    "max_pages": 100
  }
}
```

Construct with `ShopifySnapshotSource(source_config.options)`. Supply a
client-owned token with the necessary read scopes (`read_customers`, `read_products`,
`read_orders` and access to protected customer data where required). Shopify's
default order-history scope is normally the last 60 days; longer history needs
approved `read_all_orders` access. This adapter does not claim to recover missing
historical records or certify lifetime completeness. Its warnings explain this.

The adapter reads the currency, all paginated customers, all paginated variants,
orders inside the requested window and each order's complete paginated line-item
list. It uses variant IDs for both catalog and purchase records, so recommendations
can refer to a real price and stock quantity rather than a misleading product-wide
minimum. Products without a published HTTPS storefront URL are unavailable for
recommendations. Market-specific prices, tax and customer pricing are not inferred.

All five operations were checked using the official Shopify toolkit validator
against the **2026-10** schema during implementation. Reference:
[CustomerEmailAddress](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/CustomerEmailAddress),
[productVariants](https://shopify.dev/docs/api/admin-graphql/2026-10/queries/productVariants),
[orders](https://shopify.dev/docs/api/admin-graphql/2026-10/queries/orders).

```json
{
  "kind": "woocommerce",
  "options": {
    "base_url": "https://your-store.example",
    "key_env": "CLIENT_WC_KEY",
    "secret_env": "CLIENT_WC_SECRET",
    "currency": "USD",
    "max_pages": 100
  }
}
```

Construct with `WooCommerceSnapshotSource(source_config.options)`. Use a
client-owned **read-only** WooCommerce REST API key over HTTPS. WordPress installed
in a subdirectory is supported by including that subdirectory in `base_url`.
The WooCommerce REST v3 API supplies orders, customers and products; variable
products are expanded through the variations collection. Credentials use HTTP
Basic authorization, never URL query strings. Redirects are rejected. Reference:
[WooCommerce REST API v3](https://woocommerce.github.io/woocommerce-rest-api-docs/).

WooCommerce's standard customer response does **not** establish marketing consent.
Every imported customer retains `marketing_consent: null` until an authoritative
consent source is merged. Neither an account email nor an order's billing email
is an opt-in. Guest orders receive order-scoped synthetic IDs instead of an
unverified identity join. External and grouped products are unavailable until a
dedicated purchasable-product adapter is supplied.

## Existing plugin and ESP records

The inspected Shopify and WordPress boilerplates do not currently expose a complete
email interaction ledger or ingestion of delivery/open/click/bounce/complaint
events. This repository does not invent an endpoint or silently install one.
Use native commerce collection alongside a **normalized export** and/or the premium
service's verified provider event ingestion. If the existing plugin cannot export
a particular field, that field remains unavailable and must not be represented as
zero or inferred from a successful queue job.

```json
{
  "kind": "export",
  "options": {"path": "/private/client-a/email-snapshot.json"}
}
```

Construct with `JsonSnapshotSource(path, source_name="plugin-export")`.
`FixtureSnapshotSource(path)` uses identical validation and marks the source as
`fixture`. Paths are resolved by the application factory relative to its config.
Exports are complete snapshot documents matching `domain.Snapshot`, not arbitrary
screenshots, raw database dumps or provider JSON. Example:

```json
{
  "tenant_id": "client-a",
  "collected_at": "2026-11-21T12:00:00Z",
  "source": "plugin-export",
  "customers": [{
    "id": "gid://shopify/Customer/123",
    "email": "consented@example.test",
    "marketing_consent": true,
    "consent_updated_at": "2026-11-20T09:00:00Z",
    "suppressed": false
  }],
  "messages": [{
    "id": "provider-message-123",
    "customer_id": "gid://shopify/Customer/123",
    "campaign_id": "welcome-v2",
    "sent_at": "2026-11-21T10:00:00Z",
    "category": "marketing",
    "template_version": "sha256-reviewed-template",
    "provider_id": "provider-message-123"
  }],
  "events": [{
    "id": "provider-event-456",
    "kind": "delivered",
    "occurred_at": "2026-11-21T10:00:10Z",
    "message_id": "provider-message-123",
    "customer_id": "gid://shopify/Customer/123",
    "campaign_id": "welcome-v2",
    "source": "verified-provider-export"
  }],
  "coverage": {"messages": true, "events": true, "consent": true},
  "warnings": []
}
```

Export timestamps must reflect collection at the original source; they are never
rewritten to make an old export appear fresh. An external authorized extraction
job must refresh exports before scheduled live sends. Exports larger than 20 MiB,
future collection timestamps, malformed records and tenant mismatches are rejected.
No customer email address or raw response body is included in validation errors.

## Composite collection and consistency

### Authenticated HTTP snapshot feeds

An existing client application or ESP export service may expose the normalized
snapshot contract over HTTPS. Configure that known endpoint explicitly:

```json
{
  "kind": "http_snapshot",
  "options": {
    "url": "https://existing-client.example/private/email-snapshot/",
    "token_env": "CLIENT_SNAPSHOT_TOKEN",
    "max_bytes": 20971520
  }
}
```

`HTTPSnapshotSource(options, client=None)` issues a Bearer-authenticated GET. It
shares the local export validator, tenant and future-timestamp checks, source
freshness preservation, and half-open record filtering. Downloading is streamed
with a decompressed byte cap (default and maximum 20 MiB), bounded timeout/retries,
and redirects disabled so tokens are not forwarded to another origin. The source
URL must use HTTPS with no embedded credentials, query string or fragment; keep
tokens in the named environment variable. A trailing slash is preserved.

The endpoint must return a complete `Snapshot` document containing the required
analysis lookback, current customer/consent state and catalog. This adapter does
not invent a dashboard route or install a feed into the existing plugins. Once an
authorized feed exists, daily scheduled collection can refresh its data without
manual local copies. `collected_at` still describes collection at the origin, not
the HTTP fetch time. `close()` releases the adapter-owned client.

### Merging sources

Construct `CompositeSnapshotSource([commerce_source, export_source])`. The merger:

- Rejects any source returning another tenant's data.
- Joins records only by exact canonical IDs. Normalize IDs in the export to the
  native platform's identifiers; it never matches people by a shared email address.
- Deduplicates equal messages/events/orders and rejects conflicting duplicates.
- Marks conflicting catalog records unavailable for sending or recommendations.
- Keeps the oldest constituent `collected_at`, so a fresh catalog cannot refresh
  stale consent or plugin data.
- Merges consent by dated changes, retains suppressions, and fails conservatively
  on conflicting or undated permissions. An undated denial cannot be overwritten by
  an alleged opt-in whose chronology cannot be established. Resolve it at source.
- Suppresses customers whose source records disagree about their email identity.
- Keeps warnings and combines declared stream coverage. A `true` stream flag means
  one source explicitly claims that stream complete; it is not proof of historical
  completeness or of cross-system identity coverage.

Native commerce sources explicitly mark `messages`, `events` and `workflows` as
unavailable. Accepted provider submissions and completed queue steps do not become
`delivered` or `opened` events. No collector fabricates reading duration.

HTTP requests use a 30-second timeout, at most three attempts for retryable failures
and bounded backoff. GraphQL throttling has its own bounded retry budget. Pagination
is bounded by `max_pages` (1–1000); exceeding it rejects the snapshot rather than
returning a silently incomplete report. Errors omit upstream bodies, tokens and
request URLs. Inject `httpx.Client` for tests; call `close()` for standalone adapter
usage to release owned HTTP clients.

## Optional sender-domain health check

`SenderDomainAuditor(domain_id, key_env="RESEND_API_KEY", client=None,
expected_domain=None).audit(tenant_id)` performs one read-only
`GET https://api.resend.com/domains/{domain_id}` through the same bounded HTTP client.
The ID must be a UUID; an optional expected domain prevents accidental auditing of
a different sender. This needs a client-owned key with permission to read domain
metadata; a sending-only key may not be sufficient. It never calls domain create,
verify, update or delete operations and never modifies DNS.

The returned `SenderDomainAudit` has `provider_status`, separate `spf` and `dkim`
statuses (`verified`, `pending`, `failed`, `unknown`), `sending_capability`, optional
tracking booleans, timestamped findings and explicit limitations. Each SPF/DKIM
status is based on its own `records[].status`; a domain-level `verified` flag does
not fill in missing record evidence. All provider-listed SPF records (including
TXT, MX and newer CNAME arrangements) must be verified for the aggregate SPF
result to be `verified`. Unknown provider values remain unknown.

**DMARC remains `unknown`.** This implementation neither performs DNS resolution
nor examines received-message authentication headers. Resend's SPF/DKIM domain
verification is provider evidence, not proof of DMARC alignment, enforcement,
sender reputation, inbox placement, a human email open or reading duration.
Tracking booleans report settings without altering them.

API reference: [Retrieve a Resend domain](https://resend.com/docs/api-reference/domains/get-domain),
[Resend domain verification statuses](https://resend.com/docs/dashboard/domains/manage-domains).

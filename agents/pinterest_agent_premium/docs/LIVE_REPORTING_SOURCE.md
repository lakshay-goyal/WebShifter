# Read-only Pinterest account analytics and trend evidence

The default `json` source runs without network access. To enrich a merchant
catalog/order export with authorized Pinterest account analytics, select
`source_provider: "pinterest_reporting"` and configure the numeric
`pinterest_account_id` and the token environment reference. The adapter verifies
the authenticated account before requesting metrics. The token needs appropriate
read scopes, including `user_accounts:read`, and the application must have access
to the requested endpoints. No permission grant or account activation is performed
by this repository.

```json
{
  "source_provider": "pinterest_reporting",
  "pinterest_account_id": "123456789012345",
  "pinterest_token_environment": "CLIENT_PINTEREST_TOKEN",
  "source_options": {
    "analytics_lookback_days": 62,
    "trends_region": "US",
    "keyword_categories": {
      "small living room ideas": "Living room"
    }
  }
}
```

These are fields to merge into the complete example configuration, not a complete
configuration file. The ID and keyword mapping are illustrative. Supply the actual
merchant account, market-supported region and category names present in its
catalog. Keep the token value out of JSON. Omit `trends_region` to skip Trends.

The source wraps the canonical JSON merchant source and makes only GET requests
to the fixed `https://api.pinterest.com/v5` origin. Redirects are not followed.
Requests use bounded timeouts and responses have an import size limit. Failed
reads raise sanitized errors; they never expose provider response bodies.

## Evidence semantics

- Organic metrics come from `GET /user_account/analytics` for the merchant's own
  Pins, with no split, using complete UTC dates ending yesterday. The configured
  lookback is at most 89 days. A 62-day default covers previous-month reports.
- Imported records are stable account/day buckets of daily deltas. Existing
  exported performance rows are replaced, not added to account aggregates.
  Summary totals are ignored to avoid counting them again alongside daily rows.
- Missing, processing or estimated days retain null measurements. The source
  does not turn unavailable dates into zero activity.
- Metrics are account aggregates; they do not identify individual winning Pins
  or products. Sessions, carts, spend and purchases remain unavailable from this
  read. Merchant orders are preserved separately and never added to Pinterest
  conversion totals.
- Original catalog `collected_at`, products, order coverage and setup evidence
  stay unchanged. A new Pinterest response does not refresh stale store exports.
- Optional Trends reads use the growing-keyword endpoint. Only exact keywords
  in the merchant's supplied keyword-to-category mapping are accepted, and only
  for categories present in the catalog. Relative interest is left unknown rather
  than inferred from rank or growth percentage. Nothing is scraped.

See [Pinterest's API specification](https://github.com/pinterest/api-description/blob/main/v5/openapi.yaml)
for the current reporting and Trends contracts. Endpoint availability and reporting
latency are external limitations. Validate the account in a test environment before
relying on production data. This implementation is verified with HTTP mocks; it
has not connected to a live merchant account during development.

# Merchant evidence contract

`examples/merchant_snapshot.json` is the canonical schema accepted by
`JsonMerchantSnapshotSource`. It represents a verified Shopify/WooCommerce export,
not a claim that those native APIs expose all marketing or third-party app data.
Implement `MerchantSnapshotSource` to collect another system. Keep tenant identity
and the true catalog collection time. Rereading a file never refreshes evidence.

- `products`: stable ID, product title/category, HTTPS product and merchant raster
  image URLs, nonnegative decimal price, ISO currency, stock, image-rights evidence,
  known raster dimensions and timezone-aware landing-page verification time.
  Publication requires allowed hosts, stock, verified rights, at least 600 × 900
  source dimensions and current page evidence. DNS is not probed and URLs are not
  fetched by catalog checks; evidence must come from a merchant-approved checker.
  HTTPS must use the standard port and no credentials/private literal address.
- `keywords`: actual supplied/authorized source and category, optional relative
  0–100 interest and optional seasonal month numbers. Missing interest stays null;
  relative interest is not search volume. For canonical imports research freshness
  is bounded by the snapshot collection time. No live trends are implied by sample
  keywords.
- `performance`: **nonoverlapping UTC daily delta buckets**, `observed_at` at UTC
  midnight, `measurement_kind: "daily_delta"`, stable record ID, Pin and product ID.
  Never supply lifetime/cumulative snapshots. Duplicate record IDs must agree;
  different records for the same Pin/day are rejected. Metrics sum supplied
  buckets only; missing days/Pins are unknown. A null component makes that aggregate
  unknown. Do not mix account aggregates and per-Pin metrics for the same account
  window; the optional reporting adapter replaces imported performance rows.
- `orders`: merchant order ID, timezone-aware order time, decimal revenue/currency,
  explicit source and attribution window. Only `merchant_utm` rows contribute to
  the report's order/revenue totals. Pinterest/GA4 rows are retained as evidence but
  excluded from totals. Exact duplicates are counted once; conflicting duplicate
  merchant orders fail. Revenue remains separated by currency. A mixed-window
  export is disclosed as such; it is not a unified attribution estimate.
- `orders_coverage_complete`: set true only when this export covers the report's
  requested order period completely. Otherwise counts remain unknown and observed
  counts/revenue are labeled partial evidence. Do not infer zero sales from a
  missing export.
- `setup_evidence`: named evidence references for business account, website claim,
  native catalog sync, purchase tracking test and shopping eligibility. Missing
  references are pending. Strings record supplied evidence, not an independent
  verification or actual account installation by the agent.

Daily/weekly/monthly windows are UTC and half-open `[start, end)`. Observed
order/session ratios are descriptive, not a rigorously matched conversion funnel.
Attributed revenue is not incremental revenue, net revenue, margin or profit.
Do not send Pinterest-derived audience information into email/WhatsApp/Meta targeting.

JSON imports are limited to 10 MB; API read payloads are bounded. Store sensitive
merchant files outside version control. No audience/person record schema exists.

## Plugin feed observations

Native catalog refreshes do not refresh keyword evidence. Keywords may include an aware `observed_at`; undated or stale/future research is shown with unknown freshness and is not scored as current demand. Unknown native inventory quantity is `null`, with publication blocked until verifiable. Plugin-supplied prices and availability are fetched from native store APIs rather than browser commands.

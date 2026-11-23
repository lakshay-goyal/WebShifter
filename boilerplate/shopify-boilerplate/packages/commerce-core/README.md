# `@agency/commerce-core`

Framework-free commerce rules for every surface in the starter (Hydrogen,
Expo, embedded admin, web components, scripts). No React, no Shopify SDK, no
network calls, no storage. Every business value is a parameter.

```ts
import {
  buildCheckoutUrl,
  formatMoney,
  getFreeShippingProgress,
  rankRelatedProducts,
  upsertCartLine,
} from "@agency/commerce-core";
```

## Modules

| Module | Responsibility |
|---|---|
| `money` | Parse/format/compare money, sale percentages, price ranges, currency-safe sums |
| `variants` | Match variants, resolve options, compute option availability, stock labels |
| `filters` | Read/toggle/clear URL filter params, sort tokens, price-bound clamping |
| `cart` | Immutable line upserts, quantity caps, subtotal, discounts, validation, free-shipping progress |
| `checkout` | Checkout URL composition, no-JS cart permalinks, readiness checks, step labels |
| `auth` | Safe redirect/login URLs, open-redirect protection, customer display helpers |
| `pagination` | Cursor params, page links, page merging, range labels |
| `search` | Term normalization, search links, suggestion counts and ranking |
| `recommendations` | Weighted related products and cart upsells |
| `seo` | Product, breadcrumb, organization and FAQ JSON-LD builders |
| `validation` | Composable form validators, including email |

## Design rules

- Callers pass currency, locale, thresholds, labels, routes and limits.
- No function claims that a cart, checkout or payment succeeded.
- All cart mutation helpers are pure and return new arrays.
- The package is safe to import in browsers and Workers alike.

## Checks

```bash
bun run --cwd packages/commerce-core typecheck
bun run --cwd packages/commerce-core test
```

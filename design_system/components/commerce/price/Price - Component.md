---
id: price
title: Price
type: component
status: reference
version: 0.4.0
tags: [design-system, commerce]
---
# Price

Present currency amounts, discounts and pricing context consistently.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/price-reference.html) · [CSS](reference/price.css) · [Metadata](price.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** every customer-visible amount — product cards, product detail, cart lines, order summaries, delivery lines.

**Avoid:** mixing typographic styles; every amount on one screen should come from this component.

| Need | Variant | Subparts |
| --- | --- | --- |
| Default product detail and cart amount | `standard` | `current` |
| Dense card and row amount | `compact` | `current` (+ `compare`, `off` for sales) |
| Amount inside a sentence or summary row | `inline` | `current` |
| Single decisive amount (landing, total) | `hero` | `current` |
| Marketplace-style discount emphasis | `deal` | `current` + `compare` + `off` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-price--*` | `standard` (default), `compact`, `inline`, `hero`, `deal`. |
| `.ss-price-current` | The payable amount; bold, tabular numerals. |
| `.ss-price-compare` (or `<s>`) | Struck reference amount; only for a real previously charged price. |
| `.ss-price-off` | Discount pill in the sale tone ("20% off"). |
| `.ss-price-save` | Optional savings line ("You save USD 8.00"). |
| `.ss-price-emi` | Financing context ("or USD 108.25/month"); wrap the amount in `<strong>`. |
| `.ss-price-free` | Zero-cost amount ("Free") so "USD 0.00" never appears. |
| `.ss-price-note` | Tax, unit-price or shipping note on its own line. |
| `data-state="unavailable"` | Muted, struck price for withdrawn products — the amount stays visible. |
| screen-reader text | Label sale and compare amounts ("Sale price:", "Regular price:") when both appear. |

## Variants, states and behavior

Variants set scale through `--ss-price-*` hooks; the base and subpart rules read them, so a project can re-scale any variant without editing component CSS. The `deal` variant paints the current amount in the sale token and inverts the discount pill — it is the loudest form and belongs on cards and campaign strips, not on order summaries.

Amounts are static text and use `font-variant-numeric: tabular-nums` so columns align in carts and tables. Discount percentages are display values: the adapter computes them from real compare prices and never rounds a discount upward.

## Accessibility

Keep the currency unambiguous ("USD 32.00" or "32.00 EUR"), never color-only. When a sale line shows both amounts, prefix each with visually hidden context for screen readers. Struck-through text is announced as regular text — the hidden labels supply the meaning. Never animate prices.

## Responsive and content rules

At 320px the line wraps by parts (`current`, `compare`, `off`), never mid-amount; notes take a full line via `flex-basis`. Long locale formats with separators are supported by wrapping. Localize currency placement, separators and the "From"/"You save" wording; do not hardcode "$".

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-price-size` | `--ss-type-lead` (per variant) | Current amount size. |
| `--ss-price-color` | `--ss-color-text` | Whole-line ink; `deal` uses `--ss-color-sale`. |
| `--ss-price-gap` | `--ss-space-2` | Space between amount, compare and pill. |
| `--ss-price-current-weight` | `--ss-weight-bold` | Amount weight. |
| `--ss-price-compare-size` / `-color` | `--ss-type-body` / muted | Struck amount. |
| `--ss-price-off-background` / `-color` | sale subtle / sale | Discount pill paint. |
| `--ss-price-save-color` | `--ss-color-sale` | Savings line. |
| `--ss-price-emi-color` | `--ss-color-text-muted` | Financing line. |
| `--ss-price-free-color` | `--ss-color-success` | Zero-cost amount. |
| `--ss-price-note-color` | `--ss-component-price-color` | Notes. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The adapter owns currency data, tax display rules, compare-price history and promotion eligibility.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1938)

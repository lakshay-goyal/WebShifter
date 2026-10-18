---
id: price
title: Price
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Price

Present currency amounts, discounts and pricing context consistently.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/price-reference.html) · [CSS](reference/price.css) · [Metadata](price.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product headers, cards, cart lines, order and comparison summaries.

**Avoid:** hand-built currency strings, invented compare-at amounts, or a discount that hides the amount actually charged.

| Need | Variant |
| --- | --- |
| Product detail or cart line amount | `standard` (default) |
| One decisive amount for a landing page or bundle total | `hero` |
| Dense grid, card or sticky bar summary | `compact` |
| Real, previously charged reference amount | `standard` + `.ss-price-compare` |
| Percentage or amount saved | `standard` + `.ss-price-off` |
| Price varies by option | `standard` + “From” wording in `.ss-price-current` |
| Nothing can be bought | `data-state="unavailable"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| amount / currency | Integer minor units or the platform money object; format with the platform formatter or `Intl.NumberFormat`. |
| `data-variant` / `ss-price--*` | `standard`, `hero` or `compact`; default `standard`. |
| `data-state` / `ss-price--*` | `default` or `unavailable`. |
| `.ss-price-current` | Visible amount being charged now. |
| `.ss-price-compare` (or `s`) | Only a valid higher reference amount, with a hidden “Regular price:” label. |
| `.ss-price-off` | “20% off” style saving on a soft success chip. |
| `.ss-price-note` | Tax, shipping, unit or availability wording; the snapshot logic treats it as its own text line. |
| `.ss-sr-only` labels | Name each amount (“Sale price:”, “Regular price:”) so strike-through is never the only signal. |

## Variants, states and behavior

The amount line is a wrapping flex row: current, compare-at, discount chip, then the note on its own full-width line. Variant rules only set `--ss-price-size` and `--ss-price-compare-size`, so a variant change never changes the markup contract. The unavailable state mutes the whole line, strikes the current amount and keeps the note readable. The reference demonstrates standard, hero, compact, sale with compare-at and discount, a “From” range, a unit note and the unavailable state.

The row wraps at 320px because the flex basis is flexible and `overflow-wrap:anywhere` is set; hero amounts use the same wrap rules as standard.

## Accessibility

Never rely on strike-through or colour alone: pair every compare-at and sale amount with a hidden label and announce the authoritative amount at checkout. Keep the discount chip text as readable text, not decoration. Amounts use tabular figures so columns of prices line up for low-vision readers.

## Responsive and content rules

Keep the currency symbol with its amount using the platform's formatting-aware spacing. Let ranges and notes wrap to their own line rather than truncating. Do not fabricate scarcity or discount copy; a discount chip must correspond to a real reference price.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-price-size` | `--ss-type-lead` | Amount scale; `hero` sets `--ss-type-h2` and `compact` sets `--ss-type-body`. |
| `--ss-price-color` | `--ss-color-text` | Base amount colour. |
| `--ss-price-compare-color` | `--ss-color-text-muted` | Compare-at colour. |
| `--ss-price-off-color` | `--ss-color-success` | Discount text on the soft success chip. |
| `--ss-price-off-background` | `--ss-color-success-subtle` | Discount chip fill. |
| `--ss-price-gap` | `--ss-space-2` | Gap between amount, compare-at and discount. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The platform adapter owns money formatting, currency rules, tax display and the authoritative total.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1938)

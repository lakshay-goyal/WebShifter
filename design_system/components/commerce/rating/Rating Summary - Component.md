---
id: rating
title: Rating summary
type: component
status: reference
version: 0.5.0
tags: [design-system, commerce, trust]
---
# Rating summary

Show review scores with the vocabulary shoppers already read.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/rating-reference.html) · [CSS](reference/rating.css) · [Metadata](rating.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product cards, search results, product detail summaries, review submission, trust rows beside the buy box.

**Avoid:** inventing or rounding scores up; never render stars without the numeric score.

| Need | Variant | Typical use |
| --- | --- | --- |
| Score with stars on a product surface | `stars` (default) | Product detail header, cards with room |
| One-line dense score | `compact` | Rails, search results, cart cross-sell |
| Marketplace-style score chip | `chip` (+ `data-tone="rating"`) | Dense grids, comparison rows |
| Full review summary with histogram | `panel` | Product detail reviews section |
| Write-a-review input | `input` | Review form (native radios) |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-rating--*` | `stars` (default), `compact`, `chip`, `panel`, `input`. |
| `data-size` / `ss-rating--*` | `xs`, `sm`, `md` (default 1rem stars), `lg` (1.25rem stars). |
| `.ss-rating-stars` + `-empty`/`-fill` | Two stacked star rows; `--ss-rating-value` (e.g. `92%`) clips the filled layer. Decorative. |
| `.ss-rating-text` | Visible score ("4.6"). Required whenever stars appear. |
| `.ss-rating-count` | Review count; keep "sample" honesty in demos. |
| `.ss-rating-bars` + `.ss-rating-bar-*` | Histogram; wrap rows in links to enable star filtering via the adapter. |
| `role="img"` + `aria-label` | The whole summary announces as one sentence: "Rated 4.6 out of 5 from 28 reviews". |
| `data-state="empty"` | Muted "No ratings yet" — never zero fake stars. |

## Variants, states and behavior

Stars are decorative layers; the wrapper or the visible text carries the value, so screen readers get one clean sentence. Partial scores use the percentage fill; sizes compose with every variant. The chip is a text chip (no star layers) so it stays fast in long grids. The histogram rows are real links (`ss-rating-bar-link`) so keyboard and agent users can filter by star; the adapter owns the query and result count.

The input variant is a native radio group in order 5 → 1: the checked radio and its predecessors fill. It is a form control — label it with a `<legend>`.

## Accessibility

Never make color the only signal: stars always sit beside the numeric score and count. The `role="img"` label supplies the full sentence; inner star glyphs stay `aria-hidden="true"`. Histogram links keep visible focus and an underline/hover affordance. The review input keeps 1.75rem hit areas and a visible focus ring on the label.

## Responsive and content rules

At 320px the summary wraps as one unit; do not let stars and score separate across lines (use `flex-wrap` with the count as a whole token). Card stars stay 12–16px; product detail uses 20px and up. Localize the score decimal separator and the review-count wording; keep "out of 5" meaning in the accessible label even when the visible style changes.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-rating-size` | `--ss-type-body` | Text scale. |
| `--ss-rating-star-size` | `1rem` | Star glyph scale. |
| `--ss-rating-star-color` | `--ss-color-rating-star` | Filled stars, bar fills, input selection. |
| `--ss-rating-empty-color` | `--ss-color-text-muted` | Empty star track. |
| `--ss-rating-value` | `100%` | Fill percentage (stars and bars). |
| `--ss-rating-chip-background` / `-color` | success / surface | Chip paint; `data-tone="rating"` switches to the gold token. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The adapter owns review data, aggregate math, histogram filtering and submission. Pair with `badge` (rating tone) for compact flags and keep review text in the product-reviews composition.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1948)

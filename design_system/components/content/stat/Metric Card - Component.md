---
id: stat
title: Metric card
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Metric card

Present a metric with its definition and comparison context.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/stat-reference.html) · [CSS](reference/stat.css) · [Metadata](stat.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** operational dashboards and genuine measured outcomes — revenue, orders, average order value, inventory, fulfillment time.

**Avoid:** invented proof, unlabeled numbers, unlabelled "social proof", or turning a marketing section into fake statistics.

| Need | Variant |
| --- | --- |
| Metric in a dashboard grid with a visible edge | `standard` (default) |
| Supporting metric inside a panel or editorial column | `soft` |
| Row metric in a toolbar, table header or compact summary | `inline` |
| Movement the reader must compare | `data-trend="up|down|flat"` |
| Metric that has not refreshed recently | `data-state="stale"` |
| Metric still being fetched | `data-state="loading"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-stat--*` | `standard` (default), `soft`, `inline`; the variant remaps the underlying card hooks. |
| `data-trend` / `ss-stat-trend` | Optional trend row: `up` uses the success tone, `down` the danger tone, `flat` muted text. |
| `data-state` | `current` (default), `stale` (warning border and note) or `loading` (progress cursor, muted value). |
| `ss-stat-label` | Named measure; use a heading element when the metric is its own section. |
| `ss-stat-value` | Formatted value with tabular numerals, sized by `--ss-stat-size`. |
| `ss-stat-arrow` | Decorative inline SVG arrow; always hidden from assistive technology. |
| `ss-stat-note` | Period, timezone, freshness and the "sample data" label where values are illustrative. |
| `ss-stat-grid` | Auto-fitting grid wrapper for two or more metric cards. |

## Variants, states and behavior

The metric card is a card: it composes `.ss-card` and therefore inherits padding, radius, surface,
border and shadow hooks. `standard` keeps the bordered surface, `soft` remaps the background to the
subtle surface, and `inline` removes padding and chrome and lays label, value and trend out in one
wrapping row. The trend row colors by tone — success for good movement, danger for bad movement —
while the sentence itself always states the change, so an arrow or a hue is never the only signal.
Because "up" is not always good (refunds, returns), the adapter decides which tone each movement
deserves; the reference shows an up arrow with danger tone for rising discounts.

`stale` and `loading` replace any fabricated zero: stale keeps the last value and its timestamp,
loading shows an em dash and an updating note with `aria-busy`. The reference also shows an
unavailable state as plain text. All values on the page are labelled sample data.

## Accessibility

Text explains the trend without relying on arrow shapes or color perception. Trends and tones are
decorative reinforcement of wording that is already present. Interactive elements must not invent a
hover state for the card; the shared focus outline applies to any link inside it. Loading state must
announce through the containing region rather than a per-card live region, and the label must not be
dropped while the value updates.

## Responsive and content rules

Values use tabular numerals so digits line up between cards, and they wrap or use approved compact
units with the full value available. Keep one comparison baseline per metric and state the window
("last 7 days") with the timezone when it matters. The grid wraps to a single column at 320px, and
long labels wrap instead of truncating.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-stat-size` | `--ss-type-h2` | Value size; inline sets `--ss-type-lead`. |
| `--ss-card-background` | `--ss-color-surface` | Inherited card fill; soft remaps it to `--ss-color-surface-subtle`. |

Card hooks (`--ss-card-radius`, `--ss-card-padding`, `--ss-card-gap`, `--ss-card-border-color`,
`--ss-card-shadow`) also apply, because the metric card is a card.

## Dependencies and adoption

`card` supplies the surface, spacing and hooks. No JavaScript. The platform adapter owns
aggregation, currency and locale formatting, the comparison baseline, refresh cadence and the
decision that a metric is stale, loading or genuinely unavailable.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1790)

---
id: stat
title: Metric card
type: component
status: reference
version: 0.5.0
tags: [design-system, content]
---
# Metric card

Present a metric with its definition and comparison context.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/stat-reference.html) · [CSS](reference/stat.css) · [Metadata](stat.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** operational dashboards and genuine measured outcomes — revenue, orders, average order value, inventory, fulfillment time — and order summaries that state what the shopper saved.

**Avoid:** invented proof, unlabeled numbers, unlabelled "social proof", or turning a marketing section into fake statistics.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Metric in a dashboard grid with a visible edge | `standard` (default) | Revenue this week · USD 12,480 |
| Supporting metric inside a panel or editorial column | `soft` | Returning customers · 41% |
| Row metric in a toolbar, table header or order summary | `inline` | Order total · USD 64.00 |
| Dense summary grid on a phone or inside a panel | `compact` | Orders · 128 |
| Movement the reader must compare | `data-trend="up|down|flat"` | 8.2% vs last week |
| Amount the shopper actually saved | `data-tone="sale"` | Total saved · USD 32.00 |
| Metric that has not refreshed recently | `data-state="stale"` | Updated 2 h ago |
| Metric still being fetched | `data-state="loading"` | Updating… |
| Metric the store genuinely cannot compute yet | `data-state="unavailable"` | Not enough data |

Every value in the "typical commerce copy" column is illustrative sample data, not a claim about a real store.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-stat--*` | `standard` (default), `soft`, `inline`, `compact`; the variant remaps the underlying card hooks and the value size. |
| `data-trend` / `ss-stat-trend` | Optional trend row: `up` uses the success tone, `down` the danger tone, `flat` muted text. |
| `data-tone` | Optional value tone the trend cannot express: `sale` (a saved amount) and `success`. |
| `data-state` | `current` (default), `stale` (warning border and note), `loading` (progress cursor, muted value, `aria-busy`) or `unavailable` (quieter value and a note that says why). |
| `ss-stat-label` | Named measure; use a heading element when the metric is its own section. Size and colour are hooks. |
| `ss-stat-value` | Formatted value with tabular numerals, sized by `--ss-stat-size` and coloured by `--ss-stat-value-color` or the tone. |
| `ss-stat-arrow` | Decorative inline SVG arrow drawn by the caller; always hidden from assistive technology. |
| `ss-stat-note` | Period, timezone, freshness and the "sample data" label where values are illustrative. |
| `ss-stat-grid` | Auto-fitting grid wrapper for two or more metric cards; `--ss-stat-grid-min` and `--ss-stat-grid-gap` tune it. |

## Variants, states and behavior

The metric card is a card: it composes `.ss-card` and therefore inherits padding, radius, surface,
border and ring hooks. `standard` keeps the bordered surface, `soft` remaps the background to the
subtle surface, `inline` removes padding and chrome and lays label, value and trend out in one
wrapping row, and `compact` tightens padding, gap and type for dense grids. The trend row colours by
tone — success for good movement, danger for bad movement — while the sentence itself always states
the change, so an arrow or a hue is never the only signal. Because "up" is not always good (refunds,
returns), the adapter decides which tone each movement deserves; the reference shows an up arrow with
the danger tone for rising refunds.

`data-tone="sale"` exists for the one number a shopper actually cares about in an order summary: the
amount saved. It uses the sale token and never replaces the honest statement of which order, code or
promotion produced it. `stale`, `loading` and `unavailable` replace any fabricated zero: stale keeps
the last value and its timestamp, loading shows an em dash and an updating note with `aria-busy`, and
unavailable drops the value to a quieter size and colour and says why the metric is missing. All
values on the page are labelled sample data.

The reference shows all four variants, the three trend tones, the sale tone, the three data states,
an inline order-summary line and a compact dashboard row.

## Accessibility

Text explains the trend without relying on arrow shapes or colour perception. Trends and tones are
decorative reinforcement of wording that is already present, and arrows are inline SVG with
`aria-hidden="true"`. Interactive elements must not invent a hover state for the card; the shared
focus outline applies to any link inside it. Loading must announce through the containing region
rather than a per-card live region, and the label must not be dropped while the value updates. A
metric that cannot be computed yet says so in words instead of showing a zero.

## Responsive and content rules

Values use tabular numerals so digits line up between cards, and they wrap or use approved compact
units with the full value available. Keep one comparison baseline per metric and state the window
("last 7 days") with the timezone when it matters. The grid wraps to a single column at 320px, long
labels wrap instead of truncating, and `compact` is for dense desktop grids or panels — not a way to
shrink the important number on a phone.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-stat-size` | `--ss-type-h2` | Value size; inline and compact set their own. |
| `--ss-stat-inline-size` / `--ss-stat-compact-size` | `--ss-type-lead` / `--ss-type-h3` | Value size behind the inline and compact variants. |
| `--ss-stat-unavailable-size` | `--ss-type-lead` | Value size when the metric is unavailable. |
| `--ss-stat-value-color` | `inherit` | Value ink; tones override it. |
| `--ss-stat-sale-color` | `--ss-color-sale` | Value ink for `data-tone="sale"`. |
| `--ss-stat-label-size` / `--ss-stat-label-color` | `--ss-type-small` / `--ss-color-text-muted` | Label typography and ink. |
| `--ss-stat-note-color` | `--ss-color-text-muted` | Note ink; stale switches it to the warning tone. |
| `--ss-stat-trend-up-color` / `--ss-stat-trend-down-color` | `--ss-color-success` / `--ss-color-danger` | Trend tones; `flat` stays muted. |
| `--ss-stat-stale-border-color` | `--ss-color-warning` | Border of the stale card. |
| `--ss-stat-grid-min` / `--ss-stat-grid-gap` | `14rem` / `--ss-space-4` | Minimum column width and gap of `ss-stat-grid`. |

Card hooks (`--ss-card-radius`, `--ss-card-padding`, `--ss-card-gap`, `--ss-card-border-color`,
`--ss-card-shadow`) also apply, because the metric card is a card.

## Dependencies and adoption

`card` supplies the surface, spacing and hooks. No JavaScript. The platform adapter owns
aggregation, currency and locale formatting, the comparison baseline, refresh cadence and the
decision that a metric is stale, loading or genuinely unavailable; it must never present a sample or
projected number as a measured one.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1790)

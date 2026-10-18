---
id: rating
title: Rating Summary
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Rating summary

Summarize genuine review scores and counts.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/rating-reference.html) · [CSS](reference/rating.css) · [Metadata](rating.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** products with real review data: cards, product headers, reviews sections, and a rating input on a review form.

**Avoid:** invented ratings, undisclosed sample proof, or a score shown without its review count.

| Need | Variant |
| --- | --- |
| Score beside a product title or price | `stars` (default) |
| Dense grid, table cell or compact meta row | `chip` |
| Reviews section summary with histogram | `panel` |
| Written review form (young pattern) | `input` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-rating--*` | `stars`, `chip`, `panel` or `input`; default `stars`. |
| `data-size` / `ss-rating--sm` | `sm` sets `--ss-rating-size` to `--ss-type-small`; default is body text. |
| `data-state` / `ss-rating--*` | `default` or `empty` (“No reviews yet”). |
| `role="img"` + `aria-label` | Required on every read-only wrapper: “Rated 4.6 out of 5 from 28 sample reviews”. |
| `.ss-rating-stars` | Two stacked star strings; the fill layer is clipped to `--ss-rating-value` (92% = 4.6 of 5). |
| `.ss-rating-text`, `.ss-rating-count` | Visible score sentence and review count. |
| `.ss-rating-bars` | Histogram list for `panel`; each row keeps a hidden sentence such as “5 stars: 20 of 28 sample reviews.” |
| `input` variant | `<fieldset>` + `<legend>` + five native radios with `aria-label` “n out of 5 stars”. |

## Variants, states and behavior

`stars` is the inline default. `chip` is the only solid-tone use in the library: `--ss-color-surface` text on `--ss-color-success`, which measures above 4.5:1 in all four brand/mode combinations. `panel` is a plain summary block, not a card, so it can sit inside a `card` or a reviews section.

The `input` variant needs no JavaScript: radios are visually hidden but focusable, the focus ring is drawn on the label with `:has(input:focus-visible)`, and the checked star plus every earlier star fills through a sibling `:has()` rule. `data-state="empty"` shows muted empty stars and the words “No reviews yet” — never a zero score.

## Accessibility

Read-only wrappers use `role="img"` with a full sentence label, so a screen reader hears the score and count once; every star layer is `aria-hidden="true"`. When a linked rating is needed, drop `role="img"` and keep the visible sentence plus a real link, because `role="img"` would hide the link. In `panel`, the visual histogram numbers are hidden and each row exposes one hidden sentence. Input stars carry individual `aria-label`s and work with arrow keys and Space.

## Responsive and content rules

Stars, score and count wrap as a row; the histogram grid keeps a fixed star column and a flexible track, so it survives 320px without horizontal scroll. Localize plural forms and date/count formats in the adapter. Never fabricate a count, a score or review text; prefix demo values with “sample”.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-rating-size` | `--ss-type-body` | Type scale of the whole summary; `data-size="sm"` sets `--ss-type-small`. |
| `--ss-rating-star-color` | `--ss-color-action` | Filled stars and histogram bars. |
| `--ss-rating-empty-color` | `--ss-color-text-muted` | Unfilled star layer, kept at AA text contrast. |
| `--ss-rating-chip-background` | `--ss-color-success` | Solid chip fill. |
| `--ss-rating-chip-color` | `--ss-color-surface` | Solid chip text and star. |
| `--ss-rating-value` | `100%` | Filled percentage of the star string or bar; set inline per real score. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The platform adapter owns the aggregate score, the review count, the histogram totals and the write-a-review submission.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1948)

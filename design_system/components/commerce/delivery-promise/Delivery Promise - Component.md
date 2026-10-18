---
id: delivery-promise
title: Delivery promise
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Delivery promise

Show fulfilment uncertainty honestly beside a buying decision. A location-free promise must not imply serviceability. The sample is the unknown-destination state; location selection is an application action.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/delivery-promise-reference.html) · [CSS](reference/delivery-promise.css) · [Metadata](delivery-promise.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** delivery windows, returns terms, cash-on-delivery limits and made-to-order schedules next to a buying decision.

**Avoid:** countdowns, fake scarcity, or an estimate that is shown before the destination is known.

| Need | Variant |
| --- | --- |
| Full policy block beside purchase actions | `panel` |
| Compact reassurance block above the actions | `soft` |
| One bare row directly under the price | `inline` |
| No destination chosen yet | `data-state="unknown"` |
| Print-on-demand or personalised goods | `panel` with Production and Shipping rows |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-delivery-promise--*` | `panel`, `soft` or `inline`; default frame is `panel`. |
| `data-state` / `ss-delivery-promise--*` | `default` or `unknown` (dashed frame, muted icons, “Enter your pincode…”). |
| `.ss-delivery-promise-title` | Optional heading, for example “Delivery and returns”. |
| `.ss-delivery-promise-row` | One fact per row inside `.ss-delivery-promise-list`. |
| `.ss-delivery-promise-icon`, `-label`, `-value` | Decorative icon, row name and the sentence that carries the facts. |
| `.ss-delivery-promise-action` | Text action such as “Change” or “Check pincode”; the adapter owns the lookup. |
| `.ss-delivery-promise-note` | Small muted line for sample wording and policy caveats. |

## Variants, states and behavior

The three frames share one row contract, so content can move between a product panel, a cart summary and an inline position without re-authoring. Made-to-order goods show production and shipping as separate rows: the reference states “Made for you in 3–5 business days” and “Dispatches after production · 2–4 business days in transit”, with a final-sale returns note.

Copy stays honest: no “order within 4 h” pressure, no promise of a same-day date the fulfilment setup cannot keep, and no estimate at all in the unknown state. The reference is illustrative and read-only; the reference page's note repeats that application data belongs to the platform adapter.

## Accessibility

Rows are a list, so assistive technology hears the label before its value. Icons are decorative and hidden. The action is a real `<button type="button">` styled locally, so it keeps the shared focus ring. If the application updates the window after a lookup, announce the change politely (`role="status"`) without moving focus.

## Responsive and content rules

Rows wrap: icon, label, then a flexible value, with the action pushed to the end and wrapping on narrow screens. Long dates, currency and localised phrases wrap instead of truncating. One column at 320px; never rely on colour alone to distinguish the unknown state, which also changes the border style and wording.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-delivery-promise-padding` | `--ss-component-delivery-promise-padding` | Panel and soft inner spacing; soft falls back to `--ss-space-4`. |
| `--ss-delivery-promise-radius` | `--ss-component-delivery-promise-border-radius` | Panel and soft corner radius. |
| `--ss-delivery-promise-background` | `--ss-color-surface` | Panel fill; soft uses `--ss-component-delivery-promise-background`. |
| `--ss-delivery-promise-border-color` | `transparent` | Frame border; `panel` uses `--ss-color-border`, `unknown` dashes it. |
| `--ss-delivery-promise-icon-color` | `--ss-color-action` | Leading row icons; the unknown state mutes them. |
| `--ss-delivery-promise-gap` | `--ss-space-3` | Gap between title, rows and note. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The platform adapter owns serviceability lookups, carrier dates, fees, COD limits and the authoritative return policy.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2162)

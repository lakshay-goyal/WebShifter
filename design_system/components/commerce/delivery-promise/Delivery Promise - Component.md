---
id: delivery-promise
title: Delivery promise
type: component
status: reference
version: 0.4.0
tags: [design-system, commerce]
---
# Delivery promise

Show fulfilment uncertainty honestly beside a buying decision. A location-free promise must not imply serviceability. Location selection is an application action; the reference is a static, illustrative gallery.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/delivery-promise-reference.html) · [CSS](reference/delivery-promise.css) · [Metadata](delivery-promise.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** delivery windows, returns terms, cash-on-delivery limits, made-to-order schedules and postcode checks next to a buying decision.

**Avoid:** countdowns that fabricate pressure, fake scarcity, or an estimate shown before the destination is known.

| Need | Variant | Copy pattern |
| --- | --- | --- |
| Full policy block beside purchase actions | `panel` (default) | Free over USD 50 · Arrives in 3–5 business days |
| Compact reassurance block above the actions | `soft` | Free delivery Tue, 27 Oct |
| One bare row directly under the price | `inline` | Free delivery in 3–5 business days |
| Single meta line for product cards | `compact` | Free delivery over USD 50 |
| Postcode check with its own frame | `pincode` | Enter a PIN code |
| No destination chosen yet | `data-state="unknown"` | Enter a PIN code to see delivery options |
| Threshold already met | `data-state="free-shipping"` | Free delivery over USD 50 |
| Print-on-demand or personalised goods | `data-state="made-to-order"` | Made to order — ships in 5 days |
| Address the courier does not serve | `data-state="unavailable"` | We can’t deliver to PIN 560001 yet |
| Lookup in flight | `aria-busy="true"` | Checking PIN 110001… |

Dispatch cut-offs such as “Order within 2 h 14 m” are allowed only when the platform computes them from real fulfilment hours; the adapter hides them once they pass.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-delivery-promise--*` | `panel`, `soft`, `inline`, `compact` or `pincode`; default frame is `panel`. |
| `data-state` / `ss-delivery-promise--*` | `default`, `unknown`, `free-shipping`, `made-to-order` or `unavailable`; the unknown state dashes the frame. |
| `.ss-delivery-promise-title` | Optional heading, for example “Delivery and returns”. |
| `.ss-delivery-promise-row` | One fact per row inside `.ss-delivery-promise-list`. |
| `.ss-delivery-promise-icon`, `-label`, `-value` | Decorative icon, row name and the sentence that carries the facts. |
| `.ss-delivery-promise-emphasis` | Optional `<strong>` or span inside a value; takes the state accent. |
| `.ss-delivery-promise-action` | Text action such as “Change” or “Check pincode”; the adapter owns the lookup. |
| `.ss-delivery-promise-form`, `-field`, `-input` | Labelled postcode check: `<label for>` plus a ≥44px input; input mode and autocomplete belong to the platform. |
| `.ss-delivery-promise-submit` | Real submit button for the postcode lookup. |
| `.ss-delivery-promise-result` | Result line (`role="status"`) the adapter fills after the lookup. |
| `.ss-delivery-promise-note` | Small muted line for sample wording and policy caveats. |

## Variants, states and behavior

The frames share one row contract, so content can move between a product panel, a cart summary, an inline position and a product-card meta line without re-authoring. `compact` collapses to a single flex line with a 1rem icon — one short clause, no invented dates. `pincode` pairs the rows with a real form: visible `<label for>`, numeric `inputmode`, `autocomplete="postal-code"`, a submit button and a `role="status"` result line. The reference markup is wired for the adapter's serviceability route; it does not perform a lookup itself.

Made-to-order goods show production and shipping as separate rows: “Made to order — ships in 5 days” and “Dispatches after production · 2–4 business days in transit”, with the final-sale returns note. States change the accent, not the layout: `free-shipping` paints icons and emphasis with the success tone, `made-to-order` uses the warning tone for the production clock, `unavailable` borders the panel and accents with the danger tone, and `aria-busy="true"` keeps the last confirmed facts visible while the adapter runs the lookup. `unknown` stays the only state that promises nothing.

Copy stays honest: no fabricated countdown, no same-day date the fulfilment setup cannot keep, and no estimate at all before the destination is known. The reference page's note repeats that application data belongs to the platform adapter, and every date, PIN code and amount on it is a labelled sample.

## Accessibility

Rows are a list, so assistive technology hears the label before its value. Icons are decorative and hidden. Actions are real `<button type="button">` elements styled locally, and the postcode form uses a real `<label for>`, a real submit button and a status region, so it works with and without a pointer. If the application updates the window after a lookup, announce the change through the `role="status"` result line without moving focus. Accent tones never carry meaning alone: free shipping, made-to-order and unavailable each change the wording as well.

## Responsive and content rules

Rows wrap: icon, label, then a flexible value, with the action pushed to the end and wrapping on narrow screens; the form stacks the field and submit when the panel narrows. Long dates, currency and localised phrases wrap instead of truncating. One column at 320px; never rely on colour alone to distinguish a state, which always also changes the wording or the border style. PIN-code inputs stay at least 44px tall and 16px text on mobile so iOS does not zoom — the shared control height already covers both.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-delivery-promise-padding` | `--ss-component-delivery-promise-padding` | Panel and soft inner spacing; soft falls back to `--ss-space-4`. |
| `--ss-delivery-promise-radius` | `--ss-component-delivery-promise-border-radius` | Panel and soft corner radius. |
| `--ss-delivery-promise-background` | `--ss-color-surface` | Panel fill; soft uses `--ss-component-delivery-promise-background`. |
| `--ss-delivery-promise-border-color` | `transparent` | Frame border; `panel` uses `--ss-color-border`, `unknown` dashes it and `unavailable` paints it danger. |
| `--ss-delivery-promise-icon-color` | `--ss-color-action` | Leading row icons; `compact` uses `currentColor` and states replace the tone. |
| `--ss-delivery-promise-accent-color` | `--ss-color-text` | Emphasis inside a value; `free-shipping` sets success and `unavailable` danger. |
| `--ss-delivery-promise-note-color` | `--ss-color-text-muted` | Small caveat line under the rows. |
| `--ss-delivery-promise-result-color` | `--ss-color-text-muted` | Postcode result line; `unavailable` sets the danger tone. |
| `--ss-delivery-promise-title-size` | `--ss-type-lead` | Optional heading size. |
| `--ss-delivery-promise-gap` | `--ss-space-3` | Gap between title, rows, form and note. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependency on the button or field components. The platform adapter owns serviceability lookups, carrier dates, fees, COD limits, dispatch cut-offs and the authoritative return policy. Sample dates, amounts and PIN codes are illustrative.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2162)

# Ecommerce UX rules

[Home](../Design%20System%20-%20Home.md) · [Research](../references/Ecommerce%20UX%20-%20Research.md)

These are agency defaults to test with real customers, not promises of higher retention. Preserve familiar task order; adapt composition to category, device, locale and platform.

## Information and actions

| Surface | Show first | Reveal when needed | Primary action |
| --- | --- | --- | --- |
| Browse/search | Location if service dependent; search; categories; active filters; result count | Filter choices and secondary sorting | Open product; quick add only for a fully specified SKU |
| Product card | Image, complete title, pack/unit or selected variant, actual price | One useful availability/delivery cue; rating with review count if real | One clear product link; separate named add button |
| Product detail | Media, title, price/unit, required options, stock, delivery/return essentials | Specifications, detailed policies, reviews | Add to cart follows options and quantity in reading order |
| Cart | Items/options, editable quantity, subtotal, fees, discounts and total state | Coupon entry, policy detail | Checkout beside summary on desktop; after summary on narrow views |
| Checkout | Address, fulfilment, payment, full payable amount, final consent | Supporting policy detail | Accurate final action such as Pay ₹…; use platform checkout |
| Order | Order identity, confirmed state, ETA/window and last update, next step | Full timeline, invoice and help | Track, contact support or reorder when actually supported |

Use no more than one strongest action per task region. Keep navigation and action labels stable. Do not bury required information in accordions or depend on hover. Secondary content can expand in place; preserve selections, scroll and focus when returning from detail to results.

## Placement and comfortable density

Desktop product detail: gallery and purchase panel in a two-column composition when content fits. Narrow view: one column, required options before add. A sticky purchase region is optional: avoid covering focused controls, browser UI or content; account for safe areas and keep the same form action. A universal bottom-right button position is not a contract.

Use shared spacing and typography tokens, clear headings and whitespace between decision groups. Keep full product names and variant distinctions available. Avoid carousels that hide essential choices, stacked promotional badges, auto-opening popups and multiple competing sticky layers. Target 44px controls as the agency default; compact styling must keep touch and keyboard access usable. Test 320px, zoom, large text, RTL and long localized prices.

## Trust and recovery

Price, unit price, discount basis, stock, reviews, seller, fees and ETA come from authoritative sources with currency, location and freshness context. Unknown is not zero or free. Do not fabricate counters, scarcity, ratings, countdowns or delivery promises. If totals are incomplete, label an estimate and say what is pending; do not call it a final total.

Announce add/update results only after the server responds. Handle pending, duplicate submission, out-of-stock, changed price, network failure and retry. Preserve selections and show a useful inline error. Never show success on a timeout. Confirm authoritative cart state after reconnect and ambiguous responses. Keep support and cancellation/refund eligibility easy to find.

## Retention without pressure

Preserve carts and filters within the authorized tenant/account, provide transparent fulfilment updates, and make repeat orders easy after rechecking prices and stock. Ask consent for notifications and make preferences reversible. Guest checkout should remain available where the platform permits it.

Evaluate task completion, time to find a suitable item, add failures, abandonment after fees, support contacts, returns and repeat purchase over a declared cohort/window. Retention lift requires actual analytics or a controlled study; competitor patterns alone prove no uplift. Record evidence and revise the contract when a category needs a different flow.

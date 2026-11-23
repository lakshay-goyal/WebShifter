# Interaction and data states

[Foundations](Foundations%20-%20Overview.md) · [Ecommerce UX rules](../guides/Ecommerce%20UX%20-%20Core%20Rules.md) · [Commerce journeys](../guides/Commerce%20Journeys%20-%20Guide.md)

Components own how a single state paints and behaves. This page owns the cross-cutting matrix: which states every commerce surface must consider, what triggers them and what the application must prove. It is a checklist, not a claim that the static references cover every condition.

## State vocabulary

| State | Applies to | Trigger and owner | Required behaviour | Verify |
| --- | --- | --- | --- | --- |
| Default | Every surface | Authoritative data loaded | Show real values; never invent stock, ratings or delivery promises | Data matches the platform response |
| Hover | Pointer surfaces | Pointer over an interactive target | Paint-only change; layout and labels stay stable | No reflow, no hidden essential content |
| Focus | All interactive targets | Keyboard or assistive focus | Visible focus ring; focus order follows reading order | Tab through the whole task |
| Active / selected | Tabs, filters, swatches, steps, toggles | Shopper choice | State exposed with `aria-pressed`, `aria-selected`, `aria-current` or native checked state | Screen reader reports the choice |
| Disabled | Unavailable action or option | Business rule or missing precondition | Removed from tab order for native controls; reason available nearby | Reason is discoverable without hover |
| Loading | Cart, search, forms, recommendations | Request in flight | Preserve layout and context; prevent duplicate submission; keep the label | No fake success before the response |
| Skeleton | Product grids, galleries, order lists | First load or paginated fetch | Approximate final geometry; mark decorative placeholders hidden from assistive technology | Content does not jump on arrival |
| Empty | Cart, wishlist, account lists, search history | Confirmed zero items | Explain the state and offer one useful next step | Empty is not styled as an error |
| No results | Search, filtered collection | Confirmed zero matches | Keep the query visible; offer clear filters or a broader term | Recovery is one action away |
| Error | Any request or mutation | Failed request, rejected coupon, invalid payment | Say what failed, keep entered data, offer retry | Retry does not duplicate a mutation |
| Success | Add to cart, save, apply, submit | Authoritative confirmation | Announce after the server responds; keep the next step obvious | Announcement is not duplicated |
| Partial success | Recommendations, multi-item updates, imports | Some results failed | Show what succeeded, isolate what failed and offer retry | No silent loss of items |
| Offline | Storefront shell, cart, checkout | Network unavailable | Explain the condition; retain unsent input; reconcile on reconnect | Reconnect does not replay a paid order |
| Validation | Forms and checkout | Missing or malformed input | Inline message linked to the field; summary for long forms | Focus moves to the first invalid field |
| Permission restricted | Account, admin, tenant actions | Unauthenticated or insufficient role | Explain the requirement and provide a safe route to sign in | No data from another tenant |
| Expired | Checkout, session, reset links | Timeout or stale token | Explain expiry and restore the task where safe | No charge or order from an expired session |
| Inventory changed | Product and cart | Stock or price changed before purchase | Recheck before payment; show the change; require confirmation | Totals and availability are authoritative |
| Unavailable variant | Product | Combination not sold or out of stock | Disable the combination with a reason; keep other choices usable | Keyboard users can recover |

## Ownership by layer

| Layer | Owns |
| --- | --- |
| Component contract | Visual states, keyboard behaviour, announcements and customization hooks for one control |
| Pattern contract | State composition inside a task, such as filters, gallery, purchase panel or cart summary |
| Page recipe | Empty, error and recovery placement at page level |
| Platform adapter | Real requests, authentication, inventory, payment, persistence and retry semantics |
| Client project | Acceptance evidence for the actual theme, content and platform surface |

Do not duplicate state visual definitions per client. Theme the state tokens instead. Do not let a client theme remove focus visibility, target size, error text or authoritative confirmation.

## Page-level scenarios worth designing

- Empty cart and empty wishlist, including the route back to discovery.
- Search with no results and a failed search request.
- Product with an unavailable variant, changed price or low stock.
- Cart with a removed item, rejected discount or failed quantity update.
- Checkout handoff failure, expired session and payment rejection owned by the platform.
- Order confirmation pending, confirmed and delayed.
- Account with no orders, an expired session and a restricted action.
- Offline browsing and reconnect during checkout.

## References

- [Skeleton](../components/feedback/skeleton/Skeleton%20-%20Component.md)
- [Empty state](../components/feedback/empty-state/Empty%20State%20-%20Component.md)
- [Alert](../components/feedback/alert/Alert%20-%20Component.md)
- [Toast](../components/feedback/toast/Toast%20-%20Component.md)
- [Progress indicator](../components/feedback/progress/Progress%20Indicator%20-%20Component.md)
- [Form validation](../patterns/forms/form-validation/Form%20Validation%20-%20Pattern.md)
- [Order status](../patterns/commerce/order-status/Order%20Status%20-%20Pattern.md)

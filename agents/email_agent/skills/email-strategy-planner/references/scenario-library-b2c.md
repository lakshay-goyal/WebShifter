# Scenario library — B2C and shared scenarios

Read when the business model is `b2c` or `both` (procedure step 3). Read
`scenario-library.md` first: it explains the columns and the evidence tags.

Library version: 1.0.0. Source: PRD §11.3. Timings marked with a source are vendor
recommendations [V]; timings marked [A] are the PRD's assumptions and must be confirmed
by the operator when used. Every row is a default that you may adjust and must justify.

| Scenario ID | Trigger event | Default sequence | Exit condition | Legal class | Prerequisites | Skeletons |
|---|---|---|---|---|---|---|
| `email_verification` | `customer.verification_requested` | 1 email, immediate | Verified | Transactional | Platform sends or exposes the token | `email_verification` |
| `password_reset` | `customer.password_reset_requested` | 1 email, immediate | — | Transactional | Platform sends or exposes the token | `password_reset` |
| `security_alert` | `customer.security_event` | 1 email, immediate | — | Transactional | Event exists | `security_alert` |
| `account_created` | `customer.created` | 1 email, immediate | — | Transactional | Accounts enabled | `account_created` |
| `welcome_series` | `customer.subscribed` | Immediate, +3 days, +4 days [V][KL-10] | Unsubscribed; optionally first order | Commercial | Marketing consent captured | `welcome_series` |
| `order_confirmation` | `order.placed` | 1 email, immediate | — | Transactional | — | `order_confirmation` |
| `payment_failed` | `payment.failed` | 1 email, immediate; optional reminder +1 day [A] | Payment succeeded | Transactional | Event exists | `payment_failed` |
| `shipping_updates` | `fulfillment.shipped`, `fulfillment.out_for_delivery`, `fulfillment.delivered` | 1 email each | — | Transactional | Carrier events available | `shipping_updates_shipped`, `shipping_updates_out_for_delivery`, `shipping_updates_delivered` |
| `refund_confirmation` | `refund.created` | 1 email, immediate | — | Transactional | — | `refund_confirmation` |
| `order_cancelled` | `order.cancelled` | 1 email, immediate | — | Transactional | — | `order_cancelled` |
| `abandoned_checkout` | `checkout.abandoned` | +1 to 4 hours, then +20 to 48 hours; 2 to 3 emails [V][KL-2][BR-6] | Order placed; checkout items unavailable | Commercial | Email captured at checkout; consent basis valid for market | `abandoned_checkout` |
| `abandoned_cart` | `cart.abandoned` | As abandoned_checkout: +1 to 4 hours, then +20 to 48 hours; 2 to 3 emails [V][KL-2][BR-6] | Order placed | Commercial | Identified visitor; cart events available | `abandoned_cart` |
| `browse_abandonment` | `product.viewed` (with no cart within window) | 1 to 2 emails, first after at least 1 hour [V][KL-11] | Cart created; order placed | Commercial | Identified visitor tracking; marketing consent | `browse_abandonment` |
| `post_purchase_thanks` | `order.placed` (first order) | +1 day [V][SH-15] | — | Commercial unless it only confirms and informs | — | `post_purchase_thanks` |
| `review_request` | `fulfillment.delivered` | +7 to 14 days after delivery [A] | Review submitted; order refunded | Commercial in most regimes [U]; see PRD §12.2 | Delivery event or estimated delay | `review_request` |
| `cross_sell` | `order.placed` | +14 days [A] | Order placed for recommended item | Commercial | Recommendation data source defined | `cross_sell` |
| `replenishment` | `order.placed` (for consumable SKU) | A few days before expected run-out, e.g. day 25 of a 30-day supply [V][KL-13] | Reorder placed | Commercial | Consumption period supplied by business | `replenishment` |
| `winback` | `customer.inactive` (derived) | First email slightly after the average repurchase cycle; 3 emails [V][KL-12] | Order placed | Commercial | Order history available | `winback` |
| `back_in_stock` | `inventory.back_in_stock` | 1 email, immediate | Item purchased | Commercial (requested notification) | Sign-up capture exists | `back_in_stock` |
| `price_drop` | `price.dropped` | 1 email, immediate | Item purchased | Commercial | Platform trigger or price feed | `price_drop` |
| `loyalty_referral` | `loyalty.tier_changed`, `referral.completed` | 1 email each | — | Commercial | Programme rules `user_provided` | `loyalty_referral_tier_changed`, `loyalty_referral_completed` |
| `birthday` | `customer.birthday` (date-based) | 1 email on the date | — | Commercial | Date collected with consent | `birthday` |
| `sunset` | `customer.unengaged` (derived) | 1 to 2 emails, then suppress [A] | Engagement | Commercial | Engagement data available | `sunset` |

## Notes on rows

- **Derived events.** `checkout.abandoned`, `cart.abandoned`, `customer.inactive` and `customer.unengaged` are computed from other events plus a timer; `product.viewed` "with no cart within window" is too. Their availability is `derivable` unless the platform emits them natively (see the catalogue).
- **`abandoned_checkout` and markets.** For Germany or Canada the workflow is planned with `express_opt_in` and `review_required: true` (PRD §12.2; see `compliance-matrix.md`).
- **`abandoned_checkout`, `abandoned_cart`, `browse_abandonment`, `winback`, `cross_sell`, `review_request`** are classed commercial. The FTC guide does not name them individually, so this is a conservative reading [U].
- **`review_request`.** "Commercial in most regimes" is unverified [U]; plan it as commercial and flag it for review where a market is outside the launch matrix.
- **`post_purchase_thanks`.** Commercial unless the email only confirms and informs; apply the decision procedure to the actual purpose and record the test.
- **`back_in_stock`.** The recipient asked for the notification, and the email is still commercial: it needs a consent basis and the commercial footer.
- **Ranges.** Where the default is a range ("+1 to 4 hours", "2 to 3 emails", "+7 to 14 days"), the skeletons use the lower bound and the smaller number of emails. Choosing another value inside the range needs no further evidence; a value outside it is an operator timing (`basis: "operator"`).
- **Shared with B2B.** The transactional scenarios in this table (verification, password reset, security alert, account created, order confirmation, payment failed, shipping updates, refund, cancellation) apply to B2B stores as well.

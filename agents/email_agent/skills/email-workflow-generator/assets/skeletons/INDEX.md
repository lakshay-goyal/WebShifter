# Workflow skeletons

Read in procedure step 2. One skeleton per workflow of the scenario library (PRD §11.3):
a scenario with several trigger events or mixed legal classes has one skeleton per
workflow. The skeleton for a plan workflow is the file named after the workflow ID
without `wf_`: plan workflow `wf_shipping_updates_shipped` → `shipping_updates_shipped.workflow.json`.

Every skeleton is a schema-valid workflow file as it stands. It contains structure and
catalogue event names only:

- `consent.by_market` is empty — fill it from the plan, one entry per profile market.
- `trigger.availability` is `unknown` — set it from the catalogue for the profile's platform.
- There is no `send_window`; commercial skeletons carry `frequency.respect_global_cap` only.
- Variables are the usual ones for the trigger, with synthetic examples at `example-store.test`. Remove what the store cannot supply; add only what the event, the customer profile or the store settings can.
- Names, objectives and outcomes are generic sentences.
- Email IDs follow `em_<scenario>_<n>`; replace them with the plan's `email_ids` if they differ, and add or remove send steps to match the plan.

Timings in the skeletons are the library defaults with their evidence: a vendor
recommendation [V] carries its source ID; an assumption [A] is `confirmed: false`; a
wait marked "placeholder" has no library value at all and exists only so that the file
is valid. Replace every wait duration with the plan's timing of the same ID and set
`timing_source` as the plan records it. Where the library gives a range, the skeleton
uses the lower bound and the smaller number of emails.

| Skeleton | Scenario | Trigger event | Legal class | Emails | Waits | Exit conditions |
|---|---|---|---|---|---|---|
| `email_verification` | `email_verification` | `customer.verification_requested` | transactional | `em_email_verification_1` | none (immediate) | verified |
| `password_reset` | `password_reset` | `customer.password_reset_requested` | transactional | `em_password_reset_1` | none (immediate) | — |
| `security_alert` | `security_alert` | `customer.security_event` | transactional | `em_security_alert_1` | none (immediate) | — |
| `account_created` | `account_created` | `customer.created` | transactional | `em_account_created_1` | none (immediate) | — |
| `welcome_series` | `welcome_series` | `customer.subscribed` | commercial | `em_welcome_series_1`, `em_welcome_series_2`, `em_welcome_series_3` | `P3D` [V][KL-10]; `P1D` [V][KL-10] | unsubscribed |
| `order_confirmation` | `order_confirmation` | `order.placed` | transactional | `em_order_confirmation_1` | none (immediate) | — |
| `payment_failed` | `payment_failed` | `payment.failed` | transactional | `em_payment_failed_1`, `em_payment_failed_2` | `P1D` [A], unconfirmed | payment_succeeded |
| `shipping_updates_shipped` | `shipping_updates` | `fulfillment.shipped` | transactional | `em_shipping_updates_1` | none (immediate) | — |
| `shipping_updates_out_for_delivery` | `shipping_updates` | `fulfillment.out_for_delivery` | transactional | `em_shipping_updates_2` | none (immediate) | — |
| `shipping_updates_delivered` | `shipping_updates` | `fulfillment.delivered` | transactional | `em_shipping_updates_3` | none (immediate) | — |
| `refund_confirmation` | `refund_confirmation` | `refund.created` | transactional | `em_refund_confirmation_1` | none (immediate) | — |
| `order_cancelled` | `order_cancelled` | `order.cancelled` | transactional | `em_order_cancelled_1` | none (immediate) | — |
| `abandoned_checkout` | `abandoned_checkout` | `checkout.abandoned` | commercial | `em_abandoned_checkout_1`, `em_abandoned_checkout_2` | `PT1H` [V][KL-2]; `P1D` [V][KL-2] | order_placed, items_unavailable |
| `abandoned_cart` | `abandoned_cart` | `cart.abandoned` | commercial | `em_abandoned_cart_1`, `em_abandoned_cart_2` | `PT1H` [V][KL-2]; `P1D` [V][KL-2] | order_placed |
| `browse_abandonment` | `browse_abandonment` | `product.viewed` | commercial | `em_browse_abandonment_1` | `PT1H` [V][KL-11] | cart_created, order_placed |
| `post_purchase_thanks` | `post_purchase_thanks` | `order.placed` | commercial | `em_post_purchase_thanks_1` | `P1D` [V][SH-15] | — |
| `review_request` | `review_request` | `fulfillment.delivered` | commercial | `em_review_request_1` | `P7D` [A], unconfirmed | review_submitted, order_refunded |
| `cross_sell` | `cross_sell` | `order.placed` | commercial | `em_cross_sell_1` | `P14D` [A], unconfirmed | order_placed |
| `replenishment` | `replenishment` | `order.placed` | commercial | `em_replenishment_1` | `P25D` [A], unconfirmed | reorder_placed |
| `winback` | `winback` | `customer.inactive` | commercial | `em_winback_1`, `em_winback_2`, `em_winback_3` | `P1D` placeholder — operator must supply; `P1D` placeholder — operator must supply | order_placed |
| `back_in_stock` | `back_in_stock` | `inventory.back_in_stock` | commercial | `em_back_in_stock_1` | none (immediate) | item_purchased |
| `price_drop` | `price_drop` | `price.dropped` | commercial | `em_price_drop_1` | none (immediate) | item_purchased |
| `loyalty_referral_tier_changed` | `loyalty_referral` | `loyalty.tier_changed` | commercial | `em_loyalty_referral_1` | none (immediate) | — |
| `loyalty_referral_completed` | `loyalty_referral` | `referral.completed` | commercial | `em_loyalty_referral_2` | none (immediate) | — |
| `birthday` | `birthday` | `customer.birthday` | commercial | `em_birthday_1` | none (immediate) | — |
| `sunset` | `sunset` | `customer.unengaged` | commercial | `em_sunset_1` | none (immediate) | engaged |
| `b2b_account_request_received` | `b2b_account_request_received` | `b2b.account_requested` | transactional | `em_b2b_account_request_received_1` | none (immediate) | — |
| `b2b_account_approved` | `b2b_account_approved` | `b2b.account_approved` | transactional | `em_b2b_account_approved_1` | none (immediate) | — |
| `b2b_account_approved_onboarding` | `b2b_account_approved` | `b2b.account_approved` | commercial | `em_b2b_account_approved_2` | `P2D` [A], unconfirmed | — |
| `b2b_quote_followup` | `b2b_quote_followup` | `b2b.quote_sent` | commercial | `em_b2b_quote_followup_1`, `em_b2b_quote_followup_2` | `P2D` business days [A], unconfirmed; `P3D` business days [A], unconfirmed | quote_accepted, quote_declined, quote_expired |
| `b2b_wholesale_inquiry_received` | `b2b_wholesale_inquiry` | `b2b.inquiry_received` | transactional | `em_b2b_wholesale_inquiry_1` | none (immediate) | — |
| `b2b_wholesale_inquiry_followup` | `b2b_wholesale_inquiry` | `b2b.inquiry_received` | commercial | `em_b2b_wholesale_inquiry_2` | `P3D` business days [A], unconfirmed | reply_received, account_created |
| `b2b_payment_reminder_due_soon` | `b2b_payment_reminder` | `invoice.due_soon` | transactional | `em_b2b_payment_reminder_1` | trigger offset `-P3D` [A] | invoice_paid |
| `b2b_payment_reminder_due` | `b2b_payment_reminder` | `invoice.due` | transactional | `em_b2b_payment_reminder_2` | none (immediate) | invoice_paid |
| `b2b_payment_reminder_overdue` | `b2b_payment_reminder` | `invoice.overdue` | transactional | `em_b2b_payment_reminder_3` | trigger offset `P7D` [A] | invoice_paid |
| `b2b_reorder_reminder` | `b2b_reorder_reminder` | `order.placed` | commercial | `em_b2b_reorder_reminder_1` | `P1D` placeholder — operator must supply | order_placed |
| `b2b_lead_nurture` | `b2b_lead_nurture` | `lead.captured` | commercial | `em_b2b_lead_nurture_1`, `em_b2b_lead_nurture_2`, `em_b2b_lead_nurture_3` | `P7D` [A], unconfirmed; `P7D` [A], unconfirmed | account_requested, unsubscribed |

## Notes

- **Shared triggers.** Skeletons on the same trigger event carry a `priority` so that rule WF-08 is settled: `order.placed` (order_confirmation 100, post_purchase_thanks 40, replenishment 30, cross_sell 20, b2b_reorder_reminder 10), `fulfillment.delivered` (shipping_updates_delivered 100, review_request 20), `b2b.account_approved` and `b2b.inquiry_received` (transactional 100, commercial 20). Keep the values distinct if you change them.
- **Welcome series and quote follow-up.** The library gives offsets ("+3 days, +4 days"; "+2 business days, +5 business days") without saying what they are counted from. The skeletons read them as counted from the trigger, so the second wait is the difference. The wait's note says so; the plan timing the operator confirmed decides.
- **Payment failed.** The second email is the library's optional reminder [A]; remove `wait_1` and `send_2` if the plan has one email.
- **Browse abandonment, sunset.** The library allows one or two emails; the skeletons have one.
- **Replenishment.** `P25D` is the library's example ("day 25 of a 30-day supply" [V][KL-13]), not a default: the delay depends on the consumption period the business supplies, so the wait is an unconfirmed assumption.
- **Win-back, B2B reorder reminder.** The waits are placeholders; the library gives no value. Use the operator's.
- **B2B payment reminders.** The −3 days and +7 days [A] sit in `trigger.offset`. A plan that adds further reminders with business-day delays adds `wait` steps with `calendar: "business_days"`.
- **Security skeletons.** `customer.verification_url` and `customer.reset_url` are `pii: "sensitive"`: they may never appear in a subject or preview text, and their emails are T1.
- **Cross-sell.** The library's exit is an order for the recommended item; the skeleton exits on any new order by the customer, because narrowing it needs the recommendation data source. Say so in `workflows/README.md`.

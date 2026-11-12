<!-- emailkit:generated sha256=c01674edae72cfd1cb71ec471e870477249d9896e6c465ec925769fa875fb2a8 -->
# Capability gaps — shopify

Each gap is a canonical feature the target is not shown to express. The canonical workflow is never altered to fit the target.

## wf_abandoned_checkout

### wf_abandoned_checkout:01 — exit_condition

- Detail: Exit condition order_placed ({"event_occurred":{"event":"order.placed","since":"trigger_time","match":{"customer.email":"$checkout.email"}}} → converted) must be expressed on the target; the adapter does not configure it.
- Workaround: Stop on purchase is built into recovery automations (PRD §11.6): build `wf_abandoned_checkout` on the nearest built-in recovery automation so the `order_placed` exit is covered; whether its match on `customer.email` = `$checkout.email` and `since: trigger_time` equal the built-in behaviour is not recorded — integrator to confirm.

### wf_abandoned_checkout:02 — exit_condition

- Detail: Exit condition items_unavailable ({"fact":"checkout.all_items_unavailable","op":"eq","value":true} → cancelled) must be expressed on the target; the adapter does not configure it.
- Status: unresolved

## wf_order_confirmation

No gap found.

## wf_welcome_series

### wf_welcome_series:01 — exit_condition

- Detail: Exit condition unsubscribed ({"event_occurred":{"event":"customer.unsubscribed","since":"run_start","match":{"customer.id":"$customer.id"}}} → unsubscribed) must be expressed on the target; the adapter does not configure it.
- Status: unresolved

### wf_welcome_series:02 — event_availability

- Detail: Event customer.unsubscribed (exit:unsubscribed, required): the event catalogue records it as unknown on shopify.
- Status: unresolved

## Excluded artifacts

- none

Review against the shopify reference (exit conditions get a workaround only where recovery automations cover them, PRD §11.6; otherwise unresolved):

- wf_abandoned_checkout:01 — resolved: stop on purchase is built into recovery automations (PRD §11.6).
- wf_abandoned_checkout:02 — unresolved: the `items_unavailable` exit is not stop on purchase and the reference records no Shopify setting for it; conditions exist in Flow (PRD §11.6) but how this one is set is not recorded — integrator to confirm.
- wf_welcome_series:01 — unresolved: the `unsubscribed` exit is not covered by recovery automations. The reference records that Messaging sends only to subscribed customers [V][SH-3][SH-5], which the integrator may weigh, but it documents no exit-condition setting — integrator to confirm.
- wf_welcome_series:02 — unresolved: the event catalogue records `customer.unsubscribed` as unknown on Shopify and the reference offers no workaround; the source of the event is for the integrator to supply.
- No wait in this package exceeds the Flow maximum delay P90D [V][SH-8]. The canonical workflows are unchanged.

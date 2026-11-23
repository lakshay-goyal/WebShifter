<!-- emailkit:generated sha256=cdfa0377ee6e2c165217ec755717f434d0d53e490377f1373f3ceec210ab5f65 -->
# Capability gaps — klaviyo

Each gap is a canonical feature the target is not shown to express. The canonical workflow is never altered to fit the target.

## wf_abandoned_checkout

### wf_abandoned_checkout:01 — exit_condition

- Detail: Exit condition order_placed ({"event_occurred":{"event":"order.placed","since":"trigger_time","match":{"customer.email":"$checkout.email"}}} → converted) must be expressed on the target; the adapter does not configure it.
- Workaround: Express it as a flow filter or exit condition (PRD §11.6: "filter or exit condition"); the exact setting is not recorded [U].

### wf_abandoned_checkout:02 — exit_condition

- Detail: Exit condition items_unavailable ({"fact":"checkout.all_items_unavailable","op":"eq","value":true} → cancelled) must be expressed on the target; the adapter does not configure it.
- Workaround: Express it as a flow filter or exit condition (PRD §11.6: "filter or exit condition"); the exact setting is not recorded [U].

## wf_order_confirmation

No gap found.

## wf_welcome_series

### wf_welcome_series:01 — exit_condition

- Detail: Exit condition unsubscribed ({"event_occurred":{"event":"customer.unsubscribed","since":"run_start","match":{"customer.id":"$customer.id"}}} → unsubscribed) must be expressed on the target; the adapter does not configure it.
- Workaround: Express it as a flow filter or exit condition (PRD §11.6: "filter or exit condition"); the exact setting is not recorded [U].

## Excluded artifacts

- none

Review: all three gaps are exit conditions; each is confirmed against the klaviyo reference (Stop on purchase: "Filter or exit condition", PRD §11.6) and keeps exactly one workaround line. The exact Klaviyo filter or exit-condition setting for each is not recorded — integrator to confirm [U]. No wait gap was found, and no maximum delay is recorded for Klaviyo (not recorded — integrator to confirm). No gap is left unresolved.

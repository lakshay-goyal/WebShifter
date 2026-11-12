<!-- emailkit:generated sha256=cc7dfcf0f5a83edbb585b7c300f93ac7377c51229ea0247c7f1283349335116b -->
# Build guide — klaviyo

Values in code spans are copied from the canonical files and must be used exactly. Conditions are canonical JSON.

## wf_abandoned_checkout — Abandoned checkout recovery

- Canonical file: `workflows/wf_abandoned_checkout.workflow.json` (revision 2)
- Legal class: commercial
- Trigger event: `checkout.abandoned` — A checkout is abandoned; declared availability native; on klaviyo: native (through the shopify integration [V][KL-9]); name on klaviyo: unmapped — integrator to supply
- Trigger derivation: `{"from":"checkout.started","absent":"order.placed"}`
- Entry filter: `{"all":[{"fact":"checkout.line_items_count","op":"gt","value":0}]}`
- Dedupe key: `checkout.id`
- Re-entry: `{"policy":"once_per_subject","scope":"subject"}`
- Guard (checked before every send): `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`
- Consent: unsubscribe required; footer requirements `["sender_identity","postal_address","unsubscribe_link","preferences_link"]`
  - Market US: basis `opt_out_regime` (LG-1)
- Exit conditions:
  - `order_placed` → converted: `{"event_occurred":{"event":"order.placed","since":"trigger_time","match":{"customer.email":"$checkout.email"}}}` — The shopper completed an order.
  - `items_unavailable` → cancelled: `{"fact":"checkout.all_items_unavailable","op":"eq","value":true}` — All items in the checkout are out of stock.
- suppression: `{"states":["unsubscribed","bounced","complained"]}`
- frequency: `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}`
- send_window: `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}`
- error_handling: `{"missing_required_variable":"skip_send_and_exit","send_failure":{"retry":{"max_attempts":3,"backoff":"exponential","initial":"PT1M"},"then":"exit"},"late_wake":{"max_lateness":"PT6H","then":"skip_send"},"idempotency_key":"{workflow_id}:{step_id}:{checkout.id}"}`
- Steps (start at `wait_1`):
  1. `wait_1` wait `PT1H`, calendar elapsed → `send_1`
  2. `send_1` send `em_abandoned_checkout_1` → `wait_2`
     - en: template `templates/em_abandoned_checkout_1/en/email.html`, plain text `templates/em_abandoned_checkout_1/en/email.txt`
       - Subject: `Your coffee is still in the basket`
       - Preview text: `Pick up where you left off. Your items are saved.`
  3. `wait_2` wait `P1D`, calendar elapsed → `send_2`
  4. `send_2` send `em_abandoned_checkout_2` → `end`
     - en: template `templates/em_abandoned_checkout_2/en/email.html`, plain text `templates/em_abandoned_checkout_2/en/email.txt`
       - Subject: `Your basket is waiting`
       - Preview text: `Your items are still saved, with our returns policy below.`
  5. `end` exit, outcome `completed`
- Adapter notes:
  - Draft payload: payloads/flows/wf_abandoned_checkout.json for POST /api/flows [V][KL-5]. Its body shape is unverified [U]; use it as data for the build, or map it to the API reference before an operator-approved push.
  - Template payloads for POST /api/templates [V][KL-7]: payloads/templates/em_abandoned_checkout_1.en.json, payloads/templates/em_abandoned_checkout_2.en.json.
  - Events reach Klaviyo through its native Shopify/WooCommerce integrations, or POST /api/events for a custom storefront [V][KL-9]; the metric names are not recorded and are listed as unmapped in event-mapping.json.
- Capability gaps: wf_abandoned_checkout:01, wf_abandoned_checkout:02 (capability-gaps.md)

Configuration steps for wf_abandoned_checkout on Klaviyo (a Klaviyo flow):

1. Manual — Confirm the trigger metric for `checkout.abandoned` arrives through the store's Shopify integration [V][KL-9]. Metric name: unmapped — integrator to supply. The trigger derivation `{"from":"checkout.started","absent":"order.placed"}` must be what that metric represents; how Klaviyo derives it is not recorded — integrator to confirm.
2. Manual, or automated only by an integrator outside this toolkit — Create the flow as a draft, by hand or from `payloads/flows/wf_abandoned_checkout.json` (`POST /api/flows`, creates a draft, 100 per day [V][KL-5]) after mapping `body` to the real request shape [U].
3. Manual — Apply the entry filter `{"all":[{"fact":"checkout.line_items_count","op":"gt","value":0}]}`, dedupe on `checkout.id` and re-entry `{"policy":"once_per_subject","scope":"subject"}`. The Klaviyo filter and re-entry setting names are not recorded — integrator to confirm.
4. Manual — Add `wait_1`: wait `PT1H`, calendar elapsed. No maximum delay is recorded for Klaviyo (not recorded — integrator to confirm).
5. Manual — Add the exit conditions as flow filters or exit conditions (PRD §11.6: "filter or exit condition"; exact setting not recorded [U]): `order_placed` → converted `{"event_occurred":{"event":"order.placed","since":"trigger_time","match":{"customer.email":"$checkout.email"}}}` — gap wf_abandoned_checkout:01; `items_unavailable` → cancelled `{"fact":"checkout.all_items_unavailable","op":"eq","value":true}` — gap wf_abandoned_checkout:02.
6. Manual, or automated only by an integrator outside this toolkit — `send_1`: upload `templates/em_abandoned_checkout_1/en/email.html` (or `payloads/templates/em_abandoned_checkout_1.en.json` for `POST /api/templates` [V][KL-7]) with plain text `templates/em_abandoned_checkout_1/en/email.txt`; subject `Your coffee is still in the basket`; preview text `Pick up where you left off. Your items are saved.`
7. Manual — Add `wait_2`: wait `P1D`, calendar elapsed.
8. Manual, or automated only by an integrator outside this toolkit — `send_2`: upload `templates/em_abandoned_checkout_2/en/email.html` (or `payloads/templates/em_abandoned_checkout_2.en.json` [V][KL-7]) with plain text `templates/em_abandoned_checkout_2/en/email.txt`; subject `Your basket is waiting`; preview text `Your items are still saved, with our returns policy below.` Then `end`, outcome `completed`.
9. Manual — Apply the marketing-consent guard before every send (commercial; Klaviyo supports marketing consent state and suppression, PRD §11.6): `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`; suppression `{"states":["unsubscribed","bounced","complained"]}`; Market US basis `opt_out_regime` (LG-1); footer `["sender_identity","postal_address","unsubscribe_link","preferences_link"]`. Setting names: not recorded — integrator to confirm.
10. Manual — Apply send window `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}`, frequency `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}` and error handling as listed above. Whether and where Klaviyo expresses each: not recorded — integrator to confirm.
11. Manual — Leave the flow in draft; activation is by a named person.

Note: `payloads/flows/wf_abandoned_checkout.json` uses this toolkit's own envelope (`emailkit/klaviyo-flow-draft/1`); its `body` is the canonical data, not a Klaviyo request — the body shape is unverified [U] and the request body is not recorded — integrator to confirm. Variables other than `first_name` (PRD §14.4) are unmapped — integrator to supply (see `variable-mapping.json`); no variable must be escaped by the sending code (`sending_code_must_escape` is empty; the Django-style engine escapes by default [V][SEC-2], whether Klaviyo keeps that default is undocumented [U] — see the adversarial-data test send in `go-live-checklist.md`).

## wf_order_confirmation — Order confirmation

- Canonical file: `workflows/wf_order_confirmation.workflow.json` (revision 2)
- Legal class: transactional
- Trigger event: `order.placed` — An order is placed; declared availability native; on klaviyo: native (through the shopify integration [V][KL-9]); name on klaviyo: unmapped — integrator to supply
- Entry filter: none
- Dedupe key: `order.id`
- Re-entry: `{"policy":"always","scope":"subject"}`
- Guard (checked before every send): `{"all":[{"fact":"recipient.suppressed","op":"eq","value":false}]}`
- Consent: unsubscribe not_required; footer requirements `[]`
  - Market US: basis `not_required` (LG-1)
- Exit conditions:
  - none
- suppression: `{"states":["bounced"],"note":"Transactional: marketing unsubscribes do not suppress this email."}`
- priority: `100`
- error_handling: `{"missing_required_variable":"skip_send_and_exit","send_failure":{"retry":{"max_attempts":3,"backoff":"exponential","initial":"PT1M"},"then":"exit"},"late_wake":{"max_lateness":"PT6H","then":"skip_send"},"idempotency_key":"{workflow_id}:{step_id}:{order.id}"}`
- Steps (start at `send_1`):
  1. `send_1` send `em_order_confirmation_1` → `end`
     - en: template `templates/em_order_confirmation_1/en/email.html`, plain text `templates/em_order_confirmation_1/en/email.txt`
       - Subject: `Order {{ order.number }} confirmed`
       - Preview text: `A summary of what you ordered and a link to its status.`
  2. `end` exit, outcome `completed`
- Adapter notes:
  - Draft payload: payloads/flows/wf_order_confirmation.json for POST /api/flows [V][KL-5]. Its body shape is unverified [U]; use it as data for the build, or map it to the API reference before an operator-approved push.
  - Template payloads for POST /api/templates [V][KL-7]: payloads/templates/em_order_confirmation_1.en.json.
  - Events reach Klaviyo through its native Shopify/WooCommerce integrations, or POST /api/events for a custom storefront [V][KL-9]; the metric names are not recorded and are listed as unmapped in event-mapping.json.
- Capability gaps: none

Configuration steps for wf_order_confirmation on Klaviyo (a Klaviyo flow):

1. Manual — Confirm the trigger metric for `order.placed` arrives through the store's Shopify integration [V][KL-9]. Metric name: unmapped — integrator to supply.
2. Manual, or automated only by an integrator outside this toolkit — Create the flow as a draft, by hand or from `payloads/flows/wf_order_confirmation.json` (`POST /api/flows` [V][KL-5]) after mapping `body` to the real request shape [U].
3. Manual — No entry filter; dedupe on `order.id`; re-entry `{"policy":"always","scope":"subject"}`; priority `100`. Klaviyo setting names: not recorded — integrator to confirm.
4. Manual, or automated only by an integrator outside this toolkit — `send_1`: upload `templates/em_order_confirmation_1/en/email.html` (or `payloads/templates/em_order_confirmation_1.en.json` for `POST /api/templates` [V][KL-7]) with plain text `templates/em_order_confirmation_1/en/email.txt`; subject `Order {{ order.number }} confirmed` (`order.number`: unmapped — integrator to supply); preview text `A summary of what you ordered and a link to its status.` Then `end`, outcome `completed`.
5. Manual — Guard before the send: `{"all":[{"fact":"recipient.suppressed","op":"eq","value":false}]}`. Transactional: no marketing-consent guard; Market US basis `not_required` (LG-1); suppression `{"states":["bounced"]}` — marketing unsubscribes do not suppress this email. How Klaviyo sends a flow message to marketing-unsubscribed recipients is not recorded — integrator to confirm.
6. Manual — Apply error handling as listed above; whether Klaviyo expresses it: not recorded — integrator to confirm.
7. Manual — Leave the flow in draft; activation is by a named person.

No capability gap for this workflow. Note: `payloads/flows/wf_order_confirmation.json` uses this toolkit's own envelope (`emailkit/klaviyo-flow-draft/1`); its `body` is the canonical data, not a Klaviyo request — the body shape is unverified [U] and the request body is not recorded — integrator to confirm. Variables other than `first_name` (PRD §14.4) are unmapped — integrator to supply (see `variable-mapping.json`); no variable must be escaped by the sending code (`sending_code_must_escape` is empty; the Django-style engine escapes by default [V][SEC-2], whether Klaviyo keeps that default is undocumented [U] — see the adversarial-data test send in `go-live-checklist.md`).

## wf_welcome_series — Welcome series

- Canonical file: `workflows/wf_welcome_series.workflow.json` (revision 2)
- Legal class: commercial
- Trigger event: `customer.subscribed` — A customer subscribes to marketing email; declared availability native; on klaviyo: native (through the shopify integration [V][KL-9]); name on klaviyo: unmapped — integrator to supply
- Entry filter: none
- Dedupe key: `customer.id`
- Re-entry: `{"policy":"once_per_subject","scope":"customer"}`
- Guard (checked before every send): `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`
- Consent: unsubscribe required; footer requirements `["sender_identity","postal_address","unsubscribe_link","preferences_link"]`
  - Market US: basis `opt_out_regime` (LG-1)
- Exit conditions:
  - `unsubscribed` → unsubscribed: `{"event_occurred":{"event":"customer.unsubscribed","since":"run_start","match":{"customer.id":"$customer.id"}}}` — The subscriber unsubscribed.
- suppression: `{"states":["unsubscribed","bounced","complained"]}`
- frequency: `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}`
- send_window: `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}`
- error_handling: `{"missing_required_variable":"skip_send_and_exit","send_failure":{"retry":{"max_attempts":3,"backoff":"exponential","initial":"PT1M"},"then":"exit"},"late_wake":{"max_lateness":"PT6H","then":"skip_send"},"idempotency_key":"{workflow_id}:{step_id}:{customer.id}"}`
- Steps (start at `send_1`):
  1. `send_1` send `em_welcome_series_1` → `wait_1`
     - en: template `templates/em_welcome_series_1/en/email.html`, plain text `templates/em_welcome_series_1/en/email.txt`
       - Subject: `Welcome to {{ store.name }}`
       - Preview text: `Thanks for signing up. Here is what to expect from our emails.`
  2. `wait_1` wait `P3D`, calendar elapsed → `send_2`
  3. `send_2` send `em_welcome_series_2` → `wait_2`
     - en: template `templates/em_welcome_series_2/en/email.html`, plain text `templates/em_welcome_series_2/en/email.txt`
       - Subject: `How your order reaches you`
       - Preview text: `When we roast, when we ship, and how long delivery takes.`
  4. `wait_2` wait `P1D`, calendar elapsed → `send_3`
  5. `send_3` send `em_welcome_series_3` → `end`
     - en: template `templates/em_welcome_series_3/en/email.html`, plain text `templates/em_welcome_series_3/en/email.txt`
       - Subject: `If something is not right`
       - Preview text: `Our returns policy in plain words, and how to reach us.`
  6. `end` exit, outcome `completed`
- Adapter notes:
  - Draft payload: payloads/flows/wf_welcome_series.json for POST /api/flows [V][KL-5]. Its body shape is unverified [U]; use it as data for the build, or map it to the API reference before an operator-approved push.
  - Template payloads for POST /api/templates [V][KL-7]: payloads/templates/em_welcome_series_1.en.json, payloads/templates/em_welcome_series_2.en.json, payloads/templates/em_welcome_series_3.en.json.
  - Events reach Klaviyo through its native Shopify/WooCommerce integrations, or POST /api/events for a custom storefront [V][KL-9]; the metric names are not recorded and are listed as unmapped in event-mapping.json.
- Capability gaps: wf_welcome_series:01 (capability-gaps.md)

Configuration steps for wf_welcome_series on Klaviyo (a Klaviyo flow):

1. Manual — Confirm the trigger metric for `customer.subscribed` arrives through the store's Shopify integration [V][KL-9]. Metric name: unmapped — integrator to supply.
2. Manual, or automated only by an integrator outside this toolkit — Create the flow as a draft, by hand or from `payloads/flows/wf_welcome_series.json` (`POST /api/flows` [V][KL-5]) after mapping `body` to the real request shape [U].
3. Manual — No entry filter; dedupe on `customer.id`; re-entry `{"policy":"once_per_subject","scope":"customer"}`. Klaviyo setting names: not recorded — integrator to confirm.
4. Manual — Add the exit condition as a flow filter or exit condition (PRD §11.6: "filter or exit condition"; exact setting not recorded [U]): `unsubscribed` → unsubscribed `{"event_occurred":{"event":"customer.unsubscribed","since":"run_start","match":{"customer.id":"$customer.id"}}}` — gap wf_welcome_series:01.
5. Manual, or automated only by an integrator outside this toolkit — `send_1`: upload `templates/em_welcome_series_1/en/email.html` (or `payloads/templates/em_welcome_series_1.en.json` for `POST /api/templates` [V][KL-7]) with plain text `templates/em_welcome_series_1/en/email.txt`; subject `Welcome to {{ store.name }}` (`store.name`: unmapped — integrator to supply); preview text `Thanks for signing up. Here is what to expect from our emails.`
6. Manual — Add `wait_1`: wait `P3D`, calendar elapsed. No maximum delay is recorded for Klaviyo (not recorded — integrator to confirm).
7. Manual, or automated only by an integrator outside this toolkit — `send_2`: upload `templates/em_welcome_series_2/en/email.html` (or `payloads/templates/em_welcome_series_2.en.json` [V][KL-7]) with plain text `templates/em_welcome_series_2/en/email.txt`; subject `How your order reaches you`; preview text `When we roast, when we ship, and how long delivery takes.`
8. Manual — Add `wait_2`: wait `P1D`, calendar elapsed.
9. Manual, or automated only by an integrator outside this toolkit — `send_3`: upload `templates/em_welcome_series_3/en/email.html` (or `payloads/templates/em_welcome_series_3.en.json` [V][KL-7]) with plain text `templates/em_welcome_series_3/en/email.txt`; subject `If something is not right`; preview text `Our returns policy in plain words, and how to reach us.` Then `end`, outcome `completed`.
10. Manual — Apply the marketing-consent guard before every send (commercial; PRD §11.6): `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`; suppression `{"states":["unsubscribed","bounced","complained"]}`; Market US basis `opt_out_regime` (LG-1); footer `["sender_identity","postal_address","unsubscribe_link","preferences_link"]`. Setting names: not recorded — integrator to confirm.
11. Manual — Apply send window `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}`, frequency `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}` and error handling as listed above. Whether and where Klaviyo expresses each: not recorded — integrator to confirm.
12. Manual — Leave the flow in draft; activation is by a named person.

Note: `payloads/flows/wf_welcome_series.json` uses this toolkit's own envelope (`emailkit/klaviyo-flow-draft/1`); its `body` is the canonical data, not a Klaviyo request — the body shape is unverified [U] and the request body is not recorded — integrator to confirm. Variables other than `first_name` (PRD §14.4) are unmapped — integrator to supply (see `variable-mapping.json`); no variable must be escaped by the sending code (`sending_code_must_escape` is empty; the Django-style engine escapes by default [V][SEC-2], whether Klaviyo keeps that default is undocumented [U] — see the adversarial-data test send in `go-live-checklist.md`).

## Excluded

- none

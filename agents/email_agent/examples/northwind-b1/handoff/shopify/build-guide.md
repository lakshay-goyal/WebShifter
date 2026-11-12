<!-- emailkit:generated sha256=0ef76e389a4ad2c31766f1da6da4f2d5fa41f98de7f587de4021a0593719f56f -->
# Build guide — shopify

Values in code spans are copied from the canonical files and must be used exactly. Conditions are canonical JSON.

## wf_abandoned_checkout — Abandoned checkout recovery

- Canonical file: `workflows/wf_abandoned_checkout.workflow.json` (revision 2)
- Legal class: commercial
- Trigger event: `checkout.abandoned` — A checkout is abandoned; declared availability native; on shopify: native; name on shopify: Flow "Customer abandons checkout" (10 minutes after email capture)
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
     - en: template `templates/em_abandoned_checkout_1/en/email.liquid`, plain text `templates/em_abandoned_checkout_1/en/email.txt`
       - Subject: `Your coffee is still in the basket`
       - Preview text: `Pick up where you left off. Your items are saved.`
  3. `wait_2` wait `P1D`, calendar elapsed → `send_2`
  4. `send_2` send `em_abandoned_checkout_2` → `end`
     - en: template `templates/em_abandoned_checkout_2/en/email.liquid`, plain text `templates/em_abandoned_checkout_2/en/email.txt`
       - Subject: `Your basket is waiting`
       - Preview text: `Your items are still saved, with our returns policy below.`
  5. `end` exit, outcome `completed`
- Adapter notes:
  - Build surface: Shopify Messaging / Shopify Email, starting from a built-in automation template [V][SH-6]. Workflow creation is admin-only: a `.flow` file is imported through the admin and must not be hand-edited, and no workflow API was found [V][SH-9][SH-10]. This section is a build sheet, not an import file.
  - Nearest built-in automation for trigger `checkout.abandoned` (kit/catalogue/events.json, shopify column): Flow "Customer abandons checkout" (10 minutes after email capture) [V][SH-6][SH-11].
  - Templates for the Shopify Email editor (PRD §21.2); how HTML is brought into the editor is not recorded [U]. Shopify Liquid, with `escape` on every HTML output (PRD §14.4):
    - em_abandoned_checkout_1/en: HTML `templates/em_abandoned_checkout_1/en/email.liquid`, plain text `templates/em_abandoned_checkout_1/en/email.txt`, subject `Your coffee is still in the basket`
    - em_abandoned_checkout_2/en: HTML `templates/em_abandoned_checkout_2/en/email.liquid`, plain text `templates/em_abandoned_checkout_2/en/email.txt`, subject `Your basket is waiting`
  - Variable names: the PRD records one Shopify Liquid name (`customer.first_name`, §14.4). These keep their canonical path and are unmapped — integrator to supply: checkout.id, checkout.email, checkout.recovery_url, checkout.line_items, checkout.line_items[].title, checkout.line_items[].image_url, checkout.line_items[].price, checkout.line_items[].quantity, checkout.line_items_count, checkout.total_price, checkout.all_items_unavailable, customer.email, store.name, store.postal_address, unsubscribe_url, preferences_url. Supply the Shopify Liquid object names through `variables[].platform_map.shopify` in the canonical workflow and rebuild; the templates are never edited by hand.
  - Deviations between the canonical workflow and the built-in automation (the canonical file is not altered; each line is for the integrator to configure or to accept):
    - Trigger timing: the canonical trigger has no derivation window; timing of the built-in trigger: "10 minutes after email capture" [V][SH-6][SH-11].
    - Waits: canonical has 2 wait(s) — wait_1 PT1H, wait_2 P1D — and 2 send(s); longest path of waits P1DT1H. The number of waits and emails in the built-in automation template is not recorded [U]: add or remove steps to match. Flow waits are capped at P90D [V][SH-8]: no canonical wait exceeds the cap.
    - Exit condition `order_placed` (`{"event_occurred":{"event":"order.placed","since":"trigger_time","match":{"customer.email":"$checkout.email"}}}` → converted): stop on purchase is built into the recovery automations (PRD §11.6); confirm that the chosen automation is one of them (capability gap).
    - Exit condition `items_unavailable` (`{"fact":"checkout.all_items_unavailable","op":"eq","value":true}` → cancelled): no equivalent is recorded [U] (capability gap).
    - Send window: canonical `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}`; no setting is recorded for Shopify [U] — integrator to confirm.
    - Frequency cap: canonical `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}`; no setting is recorded for Shopify [U] — integrator to confirm.
    - Consent guard: canonical `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`. Shopify Messaging automations send only to subscribed customers, except the abandoned-checkout email, which can be switched to all customers [V][SH-3][SH-5]. The canonical guard requires `consent.marketing_email` = true: keep the automation on subscribed customers only; switching the abandoned-checkout email to all customers would deviate from it. Consent basis per market: US opt_out_regime. Suppression, bounces and complaints are handled by the platform (PRD §11.6: yes).
    - Entry filter `{"all":[{"fact":"checkout.line_items_count","op":"gt","value":0}]}`, dedupe key `checkout.id`, re-entry `{"policy":"once_per_subject","scope":"subject"}`: no setting is recorded for Shopify [U] — integrator to confirm.
    - One-click unsubscribe headers: yes for marketing email [U] (PRD §11.6); see headers.md.
- Capability gaps: wf_abandoned_checkout:01, wf_abandoned_checkout:02 (capability-gaps.md)

Configuration steps for wf_abandoned_checkout on Shopify (Messaging / Shopify Email automation, built in the admin). Every step is manual: workflow creation is admin-only, `.flow` files are imported through the UI and must not be hand-edited, and no workflow API was found [V][SH-9][SH-10].

1. Manual — In the Shopify admin, start from the nearest built-in automation template: Flow "Customer abandons checkout" (10 minutes after email capture) [V][SH-6][SH-11], trigger `checkout.abandoned`. A checkout counts as abandoned after ten minutes [V][SH-3][SH-5]. The canonical derivation `{"from":"checkout.started","absent":"order.placed"}` declares no window, so there is no canonical abandonment window to compare with the built-in ten minutes; no setting that changes the built-in timing is recorded [U] — integrator to confirm.
2. Manual — Entry filter `{"all":[{"fact":"checkout.line_items_count","op":"gt","value":0}]}`, dedupe key `checkout.id`, re-entry `{"policy":"once_per_subject","scope":"subject"}`: no Shopify setting is recorded [U] — integrator to confirm.
3. Manual — Wait `wait_1`: `PT1H`, calendar elapsed (Flow delays, max P90D [V][SH-8]; within the cap). Whether this wait runs from the built-in trigger is not recorded — the integrator decides whether to lengthen it. The number of waits and emails in the built-in template is not recorded [U]: add or remove steps to match.
4. Manual — Send `send_1` / `em_abandoned_checkout_1`: in the Shopify Email editor use `templates/em_abandoned_checkout_1/en/email.liquid` with plain text `templates/em_abandoned_checkout_1/en/email.txt` (how HTML is brought into the editor is not recorded [U]); subject `Your coffee is still in the basket`; preview text `Pick up where you left off. Your items are saved.` (preview-text setting: not recorded — integrator to confirm).
5. Manual — Wait `wait_2`: `P1D`, calendar elapsed (within P90D [V][SH-8]).
6. Manual — Send `send_2` / `em_abandoned_checkout_2`: `templates/em_abandoned_checkout_2/en/email.liquid`, plain text `templates/em_abandoned_checkout_2/en/email.txt`; subject `Your basket is waiting`; preview text `Your items are still saved, with our returns policy below.` Then `end`, outcome `completed`.
7. Manual — Exit `order_placed` → converted (`{"event_occurred":{"event":"order.placed","since":"trigger_time","match":{"customer.email":"$checkout.email"}}}`): stop on purchase is built into recovery automations (PRD §11.6); confirm the chosen automation is one — gap wf_abandoned_checkout:01.
8. Manual — Exit `items_unavailable` → cancelled (`{"fact":"checkout.all_items_unavailable","op":"eq","value":true}`): no equivalent is recorded [U]; unresolved — gap wf_abandoned_checkout:02.
9. Manual — Consent guard `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`: keep the automation on subscribed customers only — Messaging sends only to subscribed customers, except the abandoned-checkout email, which can be switched to all customers [V][SH-3][SH-5]; do not switch it. Market US basis `opt_out_regime` (LG-1); footer `["sender_identity","postal_address","unsubscribe_link","preferences_link"]`. Suppression `{"states":["unsubscribed","bounced","complained"]}`: handled by the platform (PRD §11.6).
10. Manual — Send window `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}` and frequency `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}`: no Shopify setting is recorded [U] — integrator to confirm. Error handling as listed above: not recorded — integrator to confirm.
11. Manual — Variables other than `customer.first_name` (PRD §14.4) are unmapped — integrator to supply (list above). Escaping: the templates escape for themselves (`escape` filter on every HTML output, PRD §14.4); `sending_code_must_escape` in `variable-mapping.json` is empty, so no value must be escaped by sending code.
12. Manual — Leave the automation inactive until activated by a named person.

## wf_order_confirmation — Order confirmation

- Canonical file: `workflows/wf_order_confirmation.workflow.json` (revision 2)
- Legal class: transactional
- Trigger event: `order.placed` — An order is placed; declared availability native; on shopify: native; name on shopify: webhook orders/create; Flow "Order created"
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
     - en: template `templates/em_order_confirmation_1/en/email.liquid`, plain text `templates/em_order_confirmation_1/en/email.txt`
       - Subject: `Order {{ order.number }} confirmed`
       - Preview text: `A summary of what you ordered and a link to its status.`
  2. `end` exit, outcome `completed`
- Adapter notes:
  - Build surface: a Shopify notification. PRD §21.2 records a fixed set of notification types whose template is pasted in the admin; no API for notification templates was found [U].
  - Notification type: neither the PRD nor the event catalogue records a notification type for `order.placed` — integrator to choose the notification type. Shopify source recorded for the event: webhook orders/create; Flow "Order created" [V][SH-6][SH-11].
  - Paste-ready templates (Shopify Liquid; the transpiler added `escape` to every HTML output, PRD §14.4). Whether the chosen notification type takes a plain-text part is not recorded [U]:
    - em_order_confirmation_1/en: HTML `templates/em_order_confirmation_1/en/email.liquid`, plain text `templates/em_order_confirmation_1/en/email.txt`, subject `Order {{ order.number }} confirmed`
  - Variable names: the PRD records one Shopify Liquid name (`customer.first_name`, §14.4). These keep their canonical path and are unmapped — integrator to supply: order.id, order.number, order.status_url, order.line_items, order.line_items[].title, order.line_items[].image_url, order.line_items[].price, order.line_items[].quantity, order.total_price, store.name. Supply the Shopify Liquid object names through `variables[].platform_map.shopify` in the canonical workflow and rebuild; the templates are never edited by hand.
  - Deviations between the canonical workflow and a notification (the canonical file is not altered):
    - Steps: canonical has 1 send(s), 0 wait(s) and 0 branch(es). A notification is sent by the platform for its type; no delay or branch is recorded for notifications.
    - Guard `{"all":[{"fact":"recipient.suppressed","op":"eq","value":false}]}`, dedupe key `order.id`, re-entry `{"policy":"always","scope":"subject"}`: no setting is recorded for Shopify [U] — integrator to confirm.
    - Suppression, bounces and complaints: handled by the platform (PRD §11.6: yes).
- Capability gaps: none

Configuration steps for wf_order_confirmation on Shopify (a notification). All steps manual: admin paste; no API found [U].

1. Manual — Open the matching notification in the Shopify admin. Notification type: not recorded — integrator to confirm which one. Shopify source recorded for `order.placed`: webhook orders/create; Flow "Order created" [V][SH-6][SH-11].
2. Manual — Paste `templates/em_order_confirmation_1/en/email.liquid` and set the subject `Order {{ order.number }} confirmed` (`order.number`: unmapped — integrator to supply). Preview text `A summary of what you ordered and a link to its status.`: preview-text setting not recorded — integrator to confirm. Whether the notification takes the plain-text part `templates/em_order_confirmation_1/en/email.txt` is not recorded [U].
3. Manual — Guard `{"all":[{"fact":"recipient.suppressed","op":"eq","value":false}]}`, dedupe key `order.id`, re-entry `{"policy":"always","scope":"subject"}`, priority `100`: no Shopify setting is recorded [U] — integrator to confirm. Transactional: Market US basis `not_required` (LG-1); no marketing-consent guard. Suppression `{"states":["bounced"]}` — marketing unsubscribes do not suppress this email; bounces handled by the platform (PRD §11.6).
4. Manual — Send a test of the notification after paste.

No capability gap for this workflow. Variables other than `customer.first_name` (PRD §14.4) are unmapped — integrator to supply (list above). Escaping: the templates escape for themselves (`escape` filter on every HTML output, PRD §14.4); `sending_code_must_escape` in `variable-mapping.json` is empty, so no value must be escaped by sending code.

## wf_welcome_series — Welcome series

- Canonical file: `workflows/wf_welcome_series.workflow.json` (revision 2)
- Legal class: commercial
- Trigger event: `customer.subscribed` — A customer subscribes to marketing email; declared availability native; on shopify: native; name on shopify: webhook customers_email_marketing_consent/update; Flow "Customer subscribed to email marketing"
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
     - en: template `templates/em_welcome_series_1/en/email.liquid`, plain text `templates/em_welcome_series_1/en/email.txt`
       - Subject: `Welcome to {{ store.name }}`
       - Preview text: `Thanks for signing up. Here is what to expect from our emails.`
  2. `wait_1` wait `P3D`, calendar elapsed → `send_2`
  3. `send_2` send `em_welcome_series_2` → `wait_2`
     - en: template `templates/em_welcome_series_2/en/email.liquid`, plain text `templates/em_welcome_series_2/en/email.txt`
       - Subject: `How your order reaches you`
       - Preview text: `When we roast, when we ship, and how long delivery takes.`
  4. `wait_2` wait `P1D`, calendar elapsed → `send_3`
  5. `send_3` send `em_welcome_series_3` → `end`
     - en: template `templates/em_welcome_series_3/en/email.liquid`, plain text `templates/em_welcome_series_3/en/email.txt`
       - Subject: `If something is not right`
       - Preview text: `Our returns policy in plain words, and how to reach us.`
  6. `end` exit, outcome `completed`
- Adapter notes:
  - Build surface: Shopify Messaging / Shopify Email, starting from a built-in automation template [V][SH-6]. Workflow creation is admin-only: a `.flow` file is imported through the admin and must not be hand-edited, and no workflow API was found [V][SH-9][SH-10]. This section is a build sheet, not an import file.
  - Nearest built-in automation for trigger `customer.subscribed` (kit/catalogue/events.json, shopify column): webhook customers_email_marketing_consent/update; Flow "Customer subscribed to email marketing" [V][SH-6][SH-11].
  - Templates for the Shopify Email editor (PRD §21.2); how HTML is brought into the editor is not recorded [U]. Shopify Liquid, with `escape` on every HTML output (PRD §14.4):
    - em_welcome_series_1/en: HTML `templates/em_welcome_series_1/en/email.liquid`, plain text `templates/em_welcome_series_1/en/email.txt`, subject `Welcome to {{ store.name }}`
    - em_welcome_series_2/en: HTML `templates/em_welcome_series_2/en/email.liquid`, plain text `templates/em_welcome_series_2/en/email.txt`, subject `How your order reaches you`
    - em_welcome_series_3/en: HTML `templates/em_welcome_series_3/en/email.liquid`, plain text `templates/em_welcome_series_3/en/email.txt`, subject `If something is not right`
  - Variable names: the PRD records one Shopify Liquid name (`customer.first_name`, §14.4). These keep their canonical path and are unmapped — integrator to supply: customer.id, store.url, store.name, store.postal_address, unsubscribe_url, preferences_url. Supply the Shopify Liquid object names through `variables[].platform_map.shopify` in the canonical workflow and rebuild; the templates are never edited by hand.
  - Deviations between the canonical workflow and the built-in automation (the canonical file is not altered; each line is for the integrator to configure or to accept):
    - Trigger timing: the canonical trigger has no derivation window; timing of the built-in trigger: not recorded [U].
    - Waits: canonical has 2 wait(s) — wait_1 P3D, wait_2 P1D — and 3 send(s); longest path of waits P4D. The number of waits and emails in the built-in automation template is not recorded [U]: add or remove steps to match. Flow waits are capped at P90D [V][SH-8]: no canonical wait exceeds the cap.
    - Exit condition `unsubscribed` (`{"event_occurred":{"event":"customer.unsubscribed","since":"run_start","match":{"customer.id":"$customer.id"}}}` → unsubscribed): no equivalent is recorded [U] (capability gap).
    - Send window: canonical `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}`; no setting is recorded for Shopify [U] — integrator to confirm.
    - Frequency cap: canonical `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}`; no setting is recorded for Shopify [U] — integrator to confirm.
    - Consent guard: canonical `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`. Shopify Messaging automations send only to subscribed customers, except the abandoned-checkout email, which can be switched to all customers [V][SH-3][SH-5]. The canonical guard requires `consent.marketing_email` = true: keep the automation on subscribed customers only; switching the abandoned-checkout email to all customers would deviate from it. Consent basis per market: US opt_out_regime. Suppression, bounces and complaints are handled by the platform (PRD §11.6: yes).
    - Entry filter `null`, dedupe key `customer.id`, re-entry `{"policy":"once_per_subject","scope":"customer"}`: no setting is recorded for Shopify [U] — integrator to confirm.
    - One-click unsubscribe headers: yes for marketing email [U] (PRD §11.6); see headers.md.
- Capability gaps: wf_welcome_series:01, wf_welcome_series:02 (capability-gaps.md)

Configuration steps for wf_welcome_series on Shopify (Messaging / Shopify Email automation, built in the admin). Every step is manual: admin only, `.flow` files must not be hand-edited, no workflow API found [V][SH-9][SH-10].

1. Manual — Start from the nearest built-in automation: trigger `customer.subscribed` — Flow "Customer subscribed to email marketing"; webhook customers_email_marketing_consent/update [V][SH-6][SH-11]. Timing of the built-in trigger: not recorded [U].
2. Manual — No entry filter; dedupe key `customer.id`; re-entry `{"policy":"once_per_subject","scope":"customer"}`: no Shopify setting is recorded [U] — integrator to confirm.
3. Manual — Send `send_1` / `em_welcome_series_1`: `templates/em_welcome_series_1/en/email.liquid`, plain text `templates/em_welcome_series_1/en/email.txt` (how HTML is brought into the editor is not recorded [U]); subject `Welcome to {{ store.name }}` (`store.name`: unmapped — integrator to supply); preview text `Thanks for signing up. Here is what to expect from our emails.` (preview-text setting: not recorded — integrator to confirm).
4. Manual — Wait `wait_1`: `P3D`, calendar elapsed (within P90D [V][SH-8]). The number of waits and emails in the built-in template is not recorded [U]: add or remove steps to match.
5. Manual — Send `send_2` / `em_welcome_series_2`: `templates/em_welcome_series_2/en/email.liquid`, plain text `templates/em_welcome_series_2/en/email.txt`; subject `How your order reaches you`; preview text `When we roast, when we ship, and how long delivery takes.`
6. Manual — Wait `wait_2`: `P1D`, calendar elapsed (within P90D [V][SH-8]).
7. Manual — Send `send_3` / `em_welcome_series_3`: `templates/em_welcome_series_3/en/email.liquid`, plain text `templates/em_welcome_series_3/en/email.txt`; subject `If something is not right`; preview text `Our returns policy in plain words, and how to reach us.` Then `end`, outcome `completed`.
8. Manual — Exit `unsubscribed` → unsubscribed (`{"event_occurred":{"event":"customer.unsubscribed","since":"run_start","match":{"customer.id":"$customer.id"}}}`): no equivalent is recorded [U]; unresolved — gap wf_welcome_series:01. The event `customer.unsubscribed` is recorded as unknown on Shopify; its source is for the integrator to supply — gap wf_welcome_series:02.
9. Manual — Consent guard `{"all":[{"fact":"consent.marketing_email","op":"eq","value":true},{"fact":"recipient.suppressed","op":"eq","value":false}]}`: Messaging sends only to subscribed customers [V][SH-3][SH-5]. Market US basis `opt_out_regime` (LG-1); footer `["sender_identity","postal_address","unsubscribe_link","preferences_link"]`. Suppression `{"states":["unsubscribed","bounced","complained"]}`: handled by the platform (PRD §11.6).
10. Manual — Send window `{"timezone":"recipient","fallback_timezone":"America/Los_Angeles","allowed":[{"days":["mon","tue","wed","thu","fri","sat","sun"],"from":"08:00","to":"21:00"}]}` and frequency `{"respect_global_cap":true,"min_gap_between_marketing_emails":"PT16H"}`: no Shopify setting is recorded [U] — integrator to confirm. Error handling as listed above: not recorded — integrator to confirm.
11. Manual — Variables other than `customer.first_name` (PRD §14.4) are unmapped — integrator to supply (list above). Escaping: the templates escape for themselves (`escape` filter on every HTML output, PRD §14.4); `sending_code_must_escape` in `variable-mapping.json` is empty, so no value must be escaped by sending code.
12. Manual — Leave the automation inactive until activated by a named person.

## Excluded

- none

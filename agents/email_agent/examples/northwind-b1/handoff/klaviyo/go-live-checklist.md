<!-- emailkit:generated sha256=f74c059a94d31d624cf8dc6a85d9fa179cdbc613d9fc07d9b86f4d1b0d0e6354 -->
# Go-live checklist — klaviyo

- Adapter: klaviyo — Klaviyo (ESP flow engine)
- Adapter facts verified on: 2026-11-11; sources: KL-5, KL-7, KL-9, SEC-2, PRD §11.5, PRD §14.4, PRD §21.2
- Workflows in this package: `wf_abandoned_checkout`, `wf_order_confirmation`, `wf_welcome_series`

- [ ] Sending domain authenticated with SPF, DKIM and DMARC, aligned with the From address
- [ ] One-click unsubscribe headers present on commercial email
- [ ] Suppression and bounce handling enabled
- [ ] Consent field mapped and the guard tested with an unsubscribed test contact
- [ ] Each workflow run end-to-end with a test contact, including the exit path
- [ ] A test send per template to Gmail, Outlook and Apple Mail seed addresses
- [ ] An adversarial-data test send to confirm escaping
- [ ] Fallbacks verified with a contact that has no first name
- [ ] All workflows created in draft or paused state and activated by a named person

## Klaviyo-specific checks

- [ ] Adversarial-data test send to confirm escaping (Klaviyo's default escaping is undocumented [U]; the Django-style engine escapes by default [V][SEC-2]).
- [ ] Each flow run end-to-end with a test contact, including the exit path: for `wf_abandoned_checkout`, place an order to trigger the `order_placed` exit (gap wf_abandoned_checkout:01), and test the `items_unavailable` exit (gap wf_abandoned_checkout:02); for `wf_welcome_series`, unsubscribe the test contact to trigger the `unsubscribed` exit (gap wf_welcome_series:01). How a test contact is run through a Klaviyo flow is not recorded — integrator to confirm.
- [ ] Guard tested with an unsubscribed test contact (commercial flows `wf_abandoned_checkout`, `wf_welcome_series`).
- [ ] Test send per template to Gmail, Outlook and Apple Mail seed addresses (six templates). Where Klaviyo issues a test send is not recorded — integrator to confirm.
- [ ] Fallbacks verified with a contact that has no first name (`default:'there'`).
- [ ] Trigger metrics for `checkout.abandoned`, `order.placed` and `customer.subscribed` seen arriving through the Shopify integration [V][KL-9]; metric names unmapped — integrator to supply.
- [ ] All flows in draft (flows created through `POST /api/flows` are drafts [V][KL-5]); activated by a named person. Where draft state is set in the Klaviyo interface is not recorded — integrator to confirm.
- [ ] Vendor guidance against pre-creating flows in customer accounts [V][KL-6] shown to the operator before any push.

## Mailbox-provider requirements

- [ ] Sender authentication (SPF, DKIM, DMARC aligned with the From address) meets mailbox-provider requirements [V][DL-11][EM-30][EM-31]; thresholds are not in the references — integrator to confirm.
- [ ] Complaint rate kept within mailbox-provider limits [V][DL-11][EM-30][EM-31]; thresholds are not in the references — integrator to confirm.
- [ ] One-click unsubscribe on every commercial email, honoured within the mailbox providers' required time [V][DL-11][EM-30][EM-31]; time limits are not in the references — integrator to confirm.

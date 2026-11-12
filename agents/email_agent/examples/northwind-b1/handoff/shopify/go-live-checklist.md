<!-- emailkit:generated sha256=03b8a8a3122c260e6d4f175c27056fe0bce83d77b3ffb35651d548078f052df4 -->
# Go-live checklist — shopify

- Adapter: shopify — Shopify native (notifications, Messaging, Flow)
- Adapter facts verified on: 2026-11-11; sources: SH-3, SH-5, SH-6, SH-8, SH-9, SH-10, SH-11, PRD §11.5, PRD §11.6, PRD §14.4, PRD §18.4, PRD §21.2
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

## Shopify-specific checks

- [ ] Notification for `em_order_confirmation_1` previewed and test-sent after paste (notification type: not recorded — integrator to confirm).
- [ ] Each Messaging / Flow automation (`wf_abandoned_checkout`, `wf_welcome_series`) run end-to-end with a test contact, including the exit path: place an order to exit `wf_abandoned_checkout` (stop on purchase, built into recovery automations, PRD §11.6; gap wf_abandoned_checkout:01). The `items_unavailable` exit (gap wf_abandoned_checkout:02) and the welcome `unsubscribed` exit (gaps wf_welcome_series:01, :02) are unresolved: the integrator documents how they were built and tests them, or records that they are not built.
- [ ] Consent: Messaging sends only to subscribed customers [V][SH-3][SH-5]; confirm with the operator the abandoned-checkout setting they want — the canonical guard requires subscribed customers only.
- [ ] Guard tested with an unsubscribed test contact; suppression confirmed.
- [ ] Adversarial-data test send to confirm escaping (templates use the `escape` filter, PRD §14.4).
- [ ] Fallbacks verified with a contact that has no first name.
- [ ] Every wait within P90D [V][SH-8] (longest single wait in this package: P3D).
- [ ] Automations left inactive until activated by a named person. Where inactive state is set in the admin: not recorded — integrator to confirm.
- [ ] Test send per template to Gmail, Outlook and Apple Mail seed addresses; how a test send is issued from the Shopify Email editor is not recorded — integrator to confirm.

## Mailbox-provider requirements

- [ ] Sender authentication (SPF, DKIM, DMARC aligned with the From address) meets mailbox-provider requirements [V][DL-11][EM-30][EM-31]; thresholds are not in the references — integrator to confirm.
- [ ] Complaint rate kept within mailbox-provider limits [V][DL-11][EM-30][EM-31]; thresholds are not in the references — integrator to confirm.
- [ ] One-click unsubscribe on every commercial email, honoured within the mailbox providers' required time [V][DL-11][EM-30][EM-31]; time limits are not in the references — integrator to confirm.

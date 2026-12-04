# Email Agent Premium

Optional selectable module `email-agent-premium` implements the requested
`email_agent_premium` integration. It connects this WordPress/WooCommerce site to
the hosted Python service and adds **Agency Agents → Email Agent Premium** (Tools → Email Agent Premium when
`agency-agents` is not loaded; the old Tools URL redirects). See
[the connection guide](../../docs/email-agent-premium.md). It is `tier: premium`: it requires
`marketing-data` (consent, suppression and cart/checkout activity through `EmailCustomerSignals`)
and conflicts with the one-time `email-automation` module.

| Setting | Default | Purpose |
|---|---|---|
| `enabled` | false | Server gate; the dashboard enable gate is also required. Environment `AGENCY_EMAIL_AGENT_PREMIUM_ENABLED`. |
| `service_url` | empty | HTTPS origin/base of the Python service; `AGENCY_EMAIL_AGENT_PREMIUM_SERVICE_URL`. |
| `tenant_id` | empty | Fixed site-bound tenant; `AGENCY_EMAIL_AGENT_PREMIUM_TENANT_ID`. |
| `operator_token` | empty | Sensitive server-only service token; `AGENCY_EMAIL_AGENT_PREMIUM_OPERATOR_TOKEN`. |
| `snapshot_token` | empty | Independent source feed token, at least 32 bytes; `AGENCY_EMAIL_AGENT_PREMIUM_SNAPSHOT_TOKEN`. |
| `complete_email_ledger` | false | Explicit ownership assertion only after all marketing sends are represented. |
| `record_limit` | 5000 | Per-stream bound, 10–20000; larger datasets fail instead of claiming partial completeness. |
| `history_days` | 180 | Retained export history, 14–3650 days. |
| `capture_browse_events` | false | Product views require signed-in identity, marketing opt-in and explicit marketing cookie consent. |

Dependencies are core, email-automation, marketing-data and WooCommerce. Selection
does not enable a provider or live delivery. Source classes separate connection/
HTTP, state storage, Woo/ledger projection, feedback/jobs, permission-checked
commands, dashboard presentation and the WordPress hook factory. Business behavior
lives in this module, not the theme or generated loader.

The page is split into tasks: Reports, Journeys & drafts, Audience, Experiments, Settings and Privacy (`?tab=`).
**New campaign draft** is a guided form (`draft-simple`): campaign kind, objective, consented and non-suppressed
customers and available products from the last audience refresh. The audience is cached for one hour in the
non-autoloaded option `agency_email_agent_premium_audience_v1` (ids, first names, product titles) and cleared by any
premium or WordPress privacy erasure. `PremiumCommandController::guidedDraft()` accepts at most 1000 ids, only existing WordPress user ids
that are not suppressed or withdrawn locally, and existing WooCommerce product or variation ids, then sends the
ordinary `draft` command. The raw JSON brief stays under **Advanced**.

Reports, RFM/recommendations, adaptive journey drafts, campaign preview/approval/
queue/cancel, experiments, approved calendar facts, sender audits, policy settings
and operations are consumed from the Python API. Native transactional notices
remain upstream. Server-only tokens and OpenAI/provider keys never enter the
browser. Administrators own connection/settings/privacy controls; explicitly
granted marketing staff can manage normal campaign work with nonce protection.

```sh
bun run agency lint email-agent-premium
bun run agency validate --config config/clients/example-email-premium.json
php modules/email-agent-premium/tests/premium-integration-regression-tests.php
```

The regression fixture supplies fake WordPress/WooCommerce/auth/HTTP boundaries;
it never sends mail. Real WordPress installation, scheduled execution, live sender
setup and designated-recipient acceptance are deployment steps.

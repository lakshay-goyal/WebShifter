# Connect Email Agent Premium

The optional `email-agent-premium` module bridges the separately deployed Python
`email_agent_premium` service to **Tools → Email Agent Premium**. It supplies a
normalized site feed, client dashboard, optional scheduled operations and remote
suppression/privacy propagation. It preserves the static email authoring/runtime
and WooCommerce's native transactional notifications.

## Select and configure

```sh
bun run agency enable email-agent-premium --config config/clients/<client>.json
bun run agency sync --config config/clients/<client>.json
```

The module is `tier: premium` and depends on marketing-data (consent, suppression and cart/checkout
activity through `EmailCustomerSignals`, which also captures them when email-automation is absent) and
WooCommerce. It conflicts with the one-time email-automation module. Edit
`modules/email-agent-premium/`, then regenerate; do not hand-edit the generated
must-use loader. `config/clients/example-email-premium.json` demonstrates optional
selection with the enable/ledger-completeness gates off.

Inject these site-specific server environment values:

```text
AGENCY_EMAIL_AGENT_PREMIUM_ENABLED=true
AGENCY_EMAIL_AGENT_PREMIUM_SERVICE_URL=https://premium.example.com
AGENCY_EMAIL_AGENT_PREMIUM_TENANT_ID=client-a
AGENCY_EMAIL_AGENT_PREMIUM_OPERATOR_TOKEN=<tenant-specific operator credential>
AGENCY_EMAIL_AGENT_PREMIUM_SNAPSHOT_TOKEN=<independent random source credential>
```

Use the typed settings in [the module README](../modules/email-agent-premium/README.md)
for history, source caps, explicit ledger ownership and optional consented browse
capture. Tokens are sensitive settings and do not appear in dashboard output.
The Python operator token must match this tenant only; source tokens are separate
and must contain at least 32 bytes. The service URL requires HTTPS; HTTP transport
rejects unsafe destinations and redirects and has timeout/response-size bounds.

Add the following source to this site's Python tenant:

```json
{
  "kind": "http_snapshot",
  "options": {
    "url": "https://store.example.com/wp-json/agency-email-premium/v1/snapshot",
    "token_env": "CLIENT_A_PREMIUM_SOURCE"
  }
}
```

`CLIENT_A_PREMIUM_SOURCE` must contain the same value as this site's independent
snapshot token. The feed uses WooCommerce CRUD/HPOS, verified WordPress users,
explicit consent/suppression metadata and retained marketing history. Money is
serialized as decimal strings; customer/product/order IDs are decimal strings.
Unmanaged stock remains unknown. Guest order customer ID `0` is not a marketing
identity. Product views, B2B/program facts and custom events are never fabricated.
The feed excludes message bodies, incoming-query content and premium-imported
history; provider submission is distinct from delivery/open observations.

Every stream is bounded; exceeding a cap returns an explicit error, not a partial
success. Confirm `complete_email_ledger` only if all marketing senders record in
the source ledger. Set marketing-data tracking state only after real provider
tracking is configured. Incomplete telemetry remains unknown and blocks dependent
sending checks in Python.

## Dashboard and managed work

1. Deploy/configure the Python tenant, source and signing secrets. Keep dry-run
   sending until acceptance is complete.
2. Select/regenerate this module. Configure its server gate and connection.
3. As an administrator open **Tools → Email Agent Premium**, enable the site,
   choose a schedule owner, save, and reload to verify persistence.
4. Inspect daily/weekly/monthly reports, readable metrics/insights and coverage.
   Refresh audience/segments/recommendations and propose journey drafts.
5. Compose a grounded campaign, preview it, approve the exact version and queue it
   separately. Stock, consent, suppression, quiet hours, caps and cancellation are
   rechecked remotely before any submission.
6. Prepare experiment control/variant/holdout plans, approve the active draft arms,
   queue and evaluate after the declared observation window. No automatic winner
   rollout occurs.
7. Use administrator policy settings for approved brand/calendar facts, AI/call
   limits, sender identity, recipient/report settings and sending controls. Read the
   current revision before saving; stale writes fail and changes invalidate approvals.

The dashboard includes source status, reports, customer intelligence, campaign
management, experiments, operational jobs, sender-domain audit and privacy actions.
Structured editors are for advanced briefs/facts and experiment specifications;
normal actions are named and capability/nonce checked. Preview HTML is sandboxed.
Report emails go only to service contacts already configured in Python.

## Scheduling, feedback and privacy

Exactly one scheduler owns reviews and delivery. The default owner is the Python
service. When WordPress owns scheduling, enable review/approved-worker flags and
select the daily hour and weekly day using the site's timezone. The module adds
a bounded fifteen-minute WP-Cron callback only while enabled or privacy/protection
work is pending. Configure a real system scheduler to wake WP-Cron reliably;
[WP-Cron is traffic-driven](https://developer.wordpress.org/plugins/cron/).

Feedback synchronization still runs when Python owns the review schedule. It
imports premium accepted messages/events into native marketing history under
`premium:` IDs without exporting them back twice. Opt-outs, bounces and complaints
update native suppression. Unknown provider outcomes remain held remotely; failed
commands are not blindly replayed.

Disabling the dashboard gate queues a remote pause; only pending protection/privacy
propagation may run while disabled. Explicit administrator resume returns Python
to live-sending-off mode and requires new approvals. WordPress privacy erasers and
user deletion queue idempotent remote customer erasure after local cleanup. Keep
the module loaded and cron available until pending privacy jobs are acknowledged;
unselecting the module removes its job runner. Source/provider/backups retain their
own separate deletion responsibilities.

## Verification boundary

```sh
bun run agency lint email-agent-premium
bun run blocks:validate
bun run agency validate --config config/clients/example-email-premium.json
php modules/email-agent-premium/tests/premium-integration-regression-tests.php
php modules/email-agent-premium/tests/premium-integration-regression-tests.php --snapshot
```

Tests execute the source classes with synthetic WordPress/WooCommerce/auth/HTTP
boundaries; the browser fixture renders the actual dashboard/controller and saves
isolated synthetic state. These checks do not certify a live WordPress install,
OpenAI/provider credentials, real email delivery or commercial activation.
REST permission design follows [the WordPress endpoint contract](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/).

See [local verification evidence](evidence/email-agent-premium-2026-11-22/verification.md).

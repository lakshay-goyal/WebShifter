# Operations and acceptance

## Deployment

Use one host with a persistent local disk for the SQLite database and `var/`.
Deploy source and `uv.lock`, run `uv sync --frozen --no-dev`, and inject credentials
through the process environment. Restrict configuration/environment files to the
service operator. Mount `/config/config.json` and a writable data volume when using
the provided Dockerfile. The Docker image has not been built in this session.

`deploy/cron.example` is an installation example. `run-job.sh` expects the code at
`/srv/email-agent-premium`, private configuration at `/etc/email-premium/config.json`
and a trusted shell environment file at `/etc/email-premium/environment`. Adjust
paths, make the wrapper executable, and set log rotation. Confirm the server's cron
supports `CRON_TZ`; otherwise translate the example times to the server timezone.
No scheduler was installed as part of implementation.

Serve the API behind an HTTPS reverse proxy with request limits and access controls.
Disable query-string logging on preference/unsubscribe routes: signed link tokens
are bearer capabilities. The built-in CLI server disables its access log. Database,
preview and report files contain client data and must not be served as a public
directory. Keep client-owned provider accounts and store read tokens scoped to the
appropriate tenant; configure distinct environment variable names and secret values.

## Runtime semantics

- Reports use completed local days; ranges are `[start,end)`. Weekly means the last
  seven completed local days. Monthly means the previous calendar month, with an
  equal-duration comparison. A fixed `--end` is available for backfills.
- Daily jobs never initialize or invoke OpenAI. Weekly/monthly use OpenAI only when
  selected and measurable new data exists. Missing keys fail the relevant AI work
  without substituting made-up analysis. Offline mode is explicitly identified.
- Report jobs deduplicate per tenant/cadence/end. Failed report runs can retry.
  The reporting graph has no email-sending node, so safe data/report retries cannot
  duplicate marketing submissions.
- Tenant worker leases serialize policy/cap checks across processes sharing the
  same SQLite file. A heartbeat maintains the lease. Every live submission refreshes
  sources, checks current elapsed time, then validates local suppressions and caps.
  File/feed exports retain their producer's timestamp; refreshing transport does
  not refresh the underlying client data.
- Provider connection failures and explicit HTTP 429 rejections can retry at most
  three total attempts with backoff. Timeouts after possible submission, 5xx,
  malformed receipts and crashed in-flight rows are `uncertain` and held.
  Provider acceptance is not inbox delivery. Dry-run rows are not accepted sends.
- An unresolved send blocks other campaigns for the same mailbox. Reconcile in the
  provider account before any manual recovery; never change an uncertain row to
  pending simply because a retry interval passed. This initial CLI deliberately
  has no blind retry command for uncertain sends.
- Approved content, audience, dates and configuration are hashed. Changes require
  approval again. Accepted messages retain exact rendered envelopes and version
  hashes, so later catalog or template edits cannot rewrite their historical content.

`status` reports saved-report counts, draft counts, outbox statuses and reserved
AI calls. `sender-audit --domain-id UUID --domain client.example` reads provider
authentication records. SPF/DKIM are provider evidence; DMARC needs separate DNS
verification. Auth unknowns and open/click uncertainty must remain visible.

## Feedback and source integration

Configure Resend callbacks at `/v1/webhooks/resend/{tenant_id}` using the tenant's
Standard Webhooks secret. Source feed/export IDs must use exactly the same tenant
customer, product and message namespaces as the store adapter. Imported historical
messages should retain their original provider IDs; choose one authoritative source
for each message stream to avoid aliases being counted twice.

Store API access alone does not supply send history. A client feed must declare
complete `messages` coverage only if its ledger covers all marketing systems used
for the configured frequency caps. A false completeness assertion cannot be
detected from an empty response. Existing plugin/database gaps are operational
blockers for the dependent features, not reasons to assume zero activity.

This service polls commerce sources rather than installing store hooks. Real-time
OTP/receipt execution remains upstream; new interaction events must reach the
normalized authenticated feed. Consent withdrawals arriving via signed provider
feedback or local opt-out endpoints update suppression immediately.

## Privacy

`privacy-delete --customer CUSTOMER_ID --confirm CUSTOMER_ID` erases that customer's
local records, affected campaign drafts/approvals, outbox rows and derived reports;
it removes tenant preview files as they can contain contact data. A tenant-salted
identifier hash prevents the same ID returning from old source exports. The worker
must be idle. The operation does not erase a Shopify/WooCommerce account, provider
logs, external exports, backups or third-party tracing data.

`retain` and daily review jobs apply `retention_days` to local historical records.
The cutoff persists and cannot be moved backwards by reimporting an old file.
Current contact/consent profiles, suppression state, erasure hashes and job
deduplication identifiers remain for ongoing operation; erase contacts explicitly
when required. History reports after retention cover retained observations only.
Encrypted storage, backups and backup expiry remain deployment responsibilities;
logical SQLite deletion is not a claim of forensic erasure from storage media.

## Live acceptance after configuration

1. Fetch an authorized client snapshot; verify coverage, identity mapping, currency,
   timestamps, actual consent provenance, stock and at least two comparable periods.
2. Run daily/weekly jobs and inspect JSON/HTML output and findings. Check provider
   sender authentication and tracking settings rather than assuming delivery.
3. Draft, approve, queue and preview one campaign. Verify unsubscribe works through
   the configured HTTPS host and its GET does not change consent.
4. Use designated test recipients for an explicitly authorized live submission.
   Confirm accepted versus delivered feedback, duplicate signed callbacks, a late
   callback preceding receipt correlation, and bounce/complaint suppression.
5. Exercise purchase-after-abandonment, purchase-after-replenishment, stock change,
   opt-out during a delay, quiet hours, provider rejection/uncertainty and erasure.
6. Install cron only after the client configuration and live acceptance are complete.
   Monitor nonzero job exits, unknown source coverage, stale data, pending approvals,
   uncertain submissions, AI allowances and client-provider spend.

The local automated suite covers these behaviors with isolated state, mocked
providers/models/HTTP and synthetic data. Real credential/permission correctness,
ESP inbox rendering and live callback routing still need deployment acceptance.

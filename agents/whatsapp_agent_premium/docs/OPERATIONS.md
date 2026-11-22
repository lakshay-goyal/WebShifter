# Operating the premium service

## Tenant configuration

Copy the example config to a private deployment config. Give each tenant a stable
ID, timezone, source connections, WhatsApp account/phone IDs, secret environment
references and distinct viewer/operator tokens. Tokens need at least 32 random
characters and must differ across roles/tenants. They are server-to-server keys;
this initial control API is not a public browser login system. Terminate HTTPS
and enforce request/rate limits at the deployment gateway.

`GET /tenants/{id}/connections` supplies API URL, account identifiers and credential
readiness. The Python program resolves secrets locally through EnvironmentCredentialReader;
the API does not disclose raw credentials. No credentials from existing projects
were copied. Configure/revoke them through the client's authorized secret manager.

Use `reasoner: openai` with the selected `openai_model` and key reference.
Daily and inactive reviews do not initialize the OpenAI client. Weekly/monthly
reviews and optional shopping/lead extraction share `monthly_ai_calls`. Prompts
and output are bounded. `ai_usage` records reservations; `ai_call` records available
review token counts. These are usage evidence, not a fabricated provider bill.
Model-quality acceptance needs the configured model and representative client data.

## Sources and dashboard evidence

Read SOURCES.md for exact connector options, pagination and existing export shape.
Prefer authorized Shopify API/normalized HTTPS access over browser scraping.
There is no new store-side endpoint in this folder. A store must already expose a
permitted canonical feed or an operator supplies existing downloads. Exports do
not automatically refresh and may omit consent/identity ledgers. A live campaign
requires current explicit WhatsApp opt-in, its evidence/time, country, phone,
catalog and authoritative customer associations where relevant.

Shopify commerce API access does not expose native Shopify Messaging history.
Existing WordPress/plugin exports are supported. WooCommerce PHP, event capture,
native workflow development and alternative execution routes stay deferred.

## Supabase backend

Set `database: supabase` and `database_url_env: SUPABASE_DB_URL`. Use the database
connection URI from the Supabase Connect panel, not a Supabase REST URL/API key.
Direct and pooler connections work through psycopg with prepared statements
disabled. TLS encryption is required; prefer `sslmode=verify-full` with the
appropriate root certificate when available. Do not log the connection URI.

PerformanceReview and explicitly apply `deploy/schema.sql` to a dedicated project/schema.
The application does not apply remote SQL. Keep `whatsapp_premium` outside exposed
Data API schemas. Provision a dedicated non-owner login role using the dashboard
or secure DBA tooling. Grant that role only schema USAGE and table
SELECT/INSERT/UPDATE/DELETE; do not give it BYPASSRLS, table ownership or grants
on unrelated schemas. The deployment operator manages the role's password.

The adapter sets a transaction-local tenant context and obtains a tenant advisory
lock. A forced RLS policy checks that context on reads/writes. The server resolves
tenant access before choosing the context; untrusted callers cannot choose a DB
context or directly use the internal database role.

After applying the SQL, run:

```bash
uv run whatsapp-premium --config config/production.json --tenant all check-database
```

Perform real two-tenant read/write/rollback/RLS checks with the dedicated role and
review database advisors before activation. This implementation was verified
locally; no user's Supabase project or credentials were available/configured.
SQLite uses an ordinary persistent local file and WAL transactions for development
or a single small deployment. Neither adapter supplies encryption at rest itself;
the deployment's encrypted volume/database/backups and access controls own that.

Official references: [Supabase Postgres connections](https://supabase.com/docs/guides/database/connecting-to-postgres),
[Data API security](https://supabase.com/docs/guides/api/securing-your-api),
[row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).
The current changelog was checked during implementation; no existing schema was changed.

## Reports and scheduling

`review --cadence daily|weekly|monthly` calculates the previous complete local day,
the seven complete days ending today, or the prior calendar month, respectively.
Windows are half-open. Explicit `--start` and `--end` accept timezone-aware ISO
timestamps; both are required together and the end cannot be in the future.

Reports persist in the repository and as JSON/Markdown/HTML files under
`output_dir/{tenant}/`. Their ID includes tenant/cadence/window, so identical jobs
return the same report. Source failures fail the job; missing telemetry stays null.
Failed jobs are retryable. A crashed job stays running until an operator verifies
that no old process remains and invokes `recover-job JOB_ID`; it is never silently
leased twice. These are app-managed durable job records, not LangGraph checkpoint
replay. The actual orchestration is a compiled LangGraph StateGraph.

Configure `report_webhook_url` and its token reference to push an aggregate report
to an existing CRM/report receiver. This removes segment contact IDs. The receiver
must honor the stable Idempotency-Key. Failures leave the report available; rerun
the same review or `deliver-report REPORT_ID` to retry. Files/API work without a
receiver. No email or WhatsApp delivery of the client report is implicitly enabled.

`deploy/cron.example` supplies daily/weekly/monthly jobs, a bounded dispatch worker,
receipt reconciliation and cleanup. `deploy/run-job.sh` expects PREMIUM_ROOT and
an optional PREMIUM_CONFIG. Its example scheduler clock is UTC; CLI windows and
quiet hours use each tenant's timezone. Configure the scheduler in the actual
deployment; nothing was installed on this computer. Watch exit codes, last
successful runs, queue age and source freshness using the deployment's monitoring.

## OutboundMarketingCampaign lifecycle

1. Obtain a factual journey brief (`propose`) or prepare an operator-owned campaign.
2. Choose a real currently approved Meta MARKETING template, language, exact body
   parameters and recipient IDs. Unsupported rich/header/button/named-parameter
   templates fail explicitly. DRAFT generation never claims provider approval.
3. `draft campaign.json` stores immutable campaign/template/configuration content.
   CatalogProduct campaigns freeze catalog facts and invalidate approval if facts change.
4. PerformanceReview the stored template body, parameters, audience, schedule, expiry, amount
   and currency. `approve ID --digest DIGEST --reviewer NAME` queues the exact version.
5. The worker refreshes source data, verifies phone membership under WABA and
   fetches current template status. It rechecks consent, suppression, stock,
   checkout completion, country restrictions, account, template, budget and caps.
6. Quiet hours/frequency/daily caps defer eligible rows until a future run/expiry.
   Other policy failures remain blocked for review. Pausing/cancelling stops
   pending work. Human takeover cancels queued contact work and requires explicit
   authorized resume; it never silently resumes on new inbound text.
7. With `live_sending:false`, the eligible outbox ends in dry_run and reaches no
   provider. Enabling live sending changes the approval digest; create/review a
   fresh version. The demo's simulated approval is not an actual Meta approval.

Live operation additionally requires `ownership_verified:true`, no conflicting
provider, actual WABA/phone IDs and all needed credentials. API membership checks
do not establish legal account ownership or provider exclusivity; onboarding must
verify those separately. Only MANAGED_RUNTIME + META_CLOUD_API executes here.

Monthly send budgets reserve the campaign's operator-approved maximum unit cost
atomically before submission. Actual rates/taxes/provider fees must fit this
ceiling. Premium reservations remain charged conservatively after uncertainty or
definite rejection; this can under-use a budget but prevents silent overspending.
The budget covers this premium runtime, not an unseen bill across every system.
Observed upstream sends contribute to contact and daily fatigue caps. Cross-system
caps cannot be instantaneous when source feeds lag or another sender acts outside
this database; coordinate ownership with existing runtimes during activation.

The outbox persists uncertainty before the HTTP request. Timeouts, 5xx and crashes
are held, never automatically resent. Definite provider rejections are recorded
for diagnosis. There is no unsafe generic POST retry. Signed receipts reconcile
known provider IDs; an ambiguous send with no provider ID needs provider/operator
investigation. Meta is not assumed to offer idempotent message submission.
A request already in flight
cannot be recalled. Local STOP/cancel/handoff commits serialize with the final
submission check under the repository lock.

## Webhooks and service replies

Deploy the API behind HTTPS. Configure Meta verification and raw POSTs at
`/webhooks/{tenant}/meta`; configure selected Shopify topics at
`/webhooks/{tenant}/shopify`. Credentials are per-tenant server references. Raw
HMAC signatures, trusted configured shop/WABA/phone and stable event IDs are
checked before effects. CustomerActivityEvent bodies are bounded. Duplicate callbacks do not
inflate counts; read cannot be downgraded by a later delivered observation.

Shopify `checkouts/create`/`update` are observations only. Use authoritative
checkout-token correlation and current abandonment/completion evidence. Media
metadata is retained where supplied; files are not downloaded/analyzed.

Operator-authenticated `service-reply` requires known tenant contact, current
customer inbound within 24 hours, no active human takeover/suppression and a
stable idempotency key plus approved cost ceiling. It submits explicit reviewed
text, not an automatic model answer. Customer/account identity is not inferred
from a phone or inbound sender; order facts require an existing verified link.
The installed deterministic chatbot remains the default support owner.

## Experiments, privacy and observability

Create a plan with a frozen window and consenting audience, then approve it.
Every treatment campaign declares control/variant and must match the assignments;
holdouts are forbidden. Evaluation uses all assigned contacts, including failed
deliveries, and only verified linked purchase outcomes. Insufficient/unlinked
data must not be interpreted as a reliable uplift result. No variant auto-rolls out.

`retention_days` bounds retained observation history and file reports. Increasing
it may be necessary for longer RFM analyses, subject to the client's actual policy.
Cleanup removes expired history and campaign/outbox payloads; current contact/
consent records remain until explicit erasure. Content-free dedupe, erasure and
suppression fingerprints and conservative budget reservations survive cleanup.
Local erasure also removes dependent records/segment IDs and rewrites local report
artifacts. Source platform/provider history, exported copies, remote CRM reports
and backups require their own deletion policy. Tombstones prevent stale imports
from recreating erased records; privacy operations never imply opt-in.

Audit records persist significant operations with allowlisted identifiers/status.
AuditLoggingAndTracingService creates OpenTelemetry SDK spans; inject an approved span processor
for a local/authorized exporter. No external telemetry backend is configured by
default. Secrets and customer bodies are excluded from operational logging.
API responses carry a generated X-Correlation-ID. PerformanceReview traces, audit rows,
outbox outcomes, `ai_usage`/`ai_call` and evaluation reports provide evidence.

## External acceptance still required

Verify two-tenant database isolation, real source scopes/completeness/freshness,
Meta phone/template status, receiving STOP and delivery events, operator role
access, provider outcome recovery, report receiver idempotency and actual scheduler
execution in the client's environment. These checks need the client's configured
services; local tests do not assert that they have already happened.

# Email Agent Premium

A separate Python service for ongoing ecommerce email intelligence and managed
campaigns. It collects store and email data, runs daily diagnostics and weekly or
monthly LangGraph reviews, writes client reports, proposes adaptive journeys, and
sends approved campaigns through a client-owned Resend account.

![Email Agent Premium overview](../../docs/assets/diagrams/email-agent-premium.png)
<sub>Overview diagram ([Excalidraw source](../../docs/architecture/excalidraw/email-agent-premium.excalidraw)). All agents: [project README](../../README.md#-the-agents).</sub>

The existing `agency/agents/email_agent` authoring toolkit remains independent.
Optional `email_agent_premium` bridges in both boilerplates connect this service
to native dashboards, authenticated feeds and privacy/suppression controls. See
[the plugin connection guide](docs/PLUGIN_CONNECTION.md).
The comparison and complete conversation checklist are in
[docs/REQUIREMENTS.md](docs/REQUIREMENTS.md). Design rules were established before
implementation in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run the offline example

Python 3.11+ and [uv](https://docs.astral.sh/uv/) are required. Commands below run
from this directory. The committed example contains synthetic records only.

```sh
uv sync --frozen --extra dev
uv run --frozen email-premium --config examples/config.json --now 2026-11-20T12:05:00Z run daily
uv run --frozen email-premium --config examples/config.json --now 2026-11-20T12:05:00Z run weekly
uv run --frozen email-premium --config examples/config.json --now 2026-11-20T12:05:00Z journeys
```

Reports appear under `var/reports/demo/<report_id>/` as Markdown, JSON and HTML.
Re-running the same period returns the existing report. Daily checks never call
OpenAI. Offline weekly reports explicitly say that no AI interpretation ran.
The fixed `--now` belongs only in offline examples; omit it in production.

Preview a campaign using the example audience (two recipients are intentionally
ineligible to demonstrate suppression):

```sh
export EMAIL_PREMIUM_LINK_SECRET='local-demo-signing-secret-at-least-32-bytes'
uv run --frozen email-premium --now 2026-11-20T12:05:00Z draft --brief examples/brief.json --audience examples/audience.json
# Substitute the returned draft ID in the next three commands.
uv run --frozen email-premium --now 2026-11-20T12:05:00Z show DRAFT_ID
uv run --frozen email-premium --now 2026-11-20T12:05:00Z approve DRAFT_ID --actor 'agency operator'
uv run --frozen email-premium --now 2026-11-20T12:05:00Z queue DRAFT_ID
uv run --frozen email-premium --now 2026-11-20T12:05:00Z worker
```

Dry-run HTML/text/JSON previews appear in `var/previews/demo/`. A dry run does not
call a sender or populate the accepted-message ledger. Its rows are terminal;
create and approve a new campaign after changing from dry-run to live configuration.
There is no implicit conversion of a reviewed preview into a live send.

## Connect a client

Copy `examples/config.json` to a private configuration file and replace synthetic
details with verified client facts. All relative file paths resolve against the
configuration file. Secrets are environment variable references, never JSON values.
The service does not load `.env` files automatically; inject credentials through
your deployment environment. `.env.example` lists the supported variable names.

Use Shopify or WooCommerce read-only sources for customers, orders and catalog
data. Add normalized plugin/ESP exports for email messages, engagement, queue state
and explicit consent where needed. The source contract and supported settings are
in [docs/SOURCES.md](docs/SOURCES.md). Native store APIs do not expose arbitrary
third-party app databases or prove that their entire email history is available.
Set coverage flags truthfully; missing coverage stays unknown. Sending is blocked
when current consent or a complete cross-workflow marketing send ledger is missing.

To enable actual AI, set `reasoner` and `composer` to `openai`, choose a model
available to your OpenAI account, and inject the configured `openai_key_env`.
`OPENAI_API_KEY` is the default. Calls use LangChain `ChatOpenAI` with structured
output, timeouts, bounded retries, bounded input/output and a hard tenant monthly
call allowance. Analytics are computed in Python. Aggregate-only reasoning omits
customer addresses, names, raw event payloads and customer IDs. Drafting sends
only the selected verified catalog and approved business facts to OpenAI.

To enable live campaign submission, select `provider: "resend"`, set
`live_sending: true`, inject the provider key, configure a verified sender and
postal address, and serve the signed HTTPS unsubscribe/preferences URLs. Configure
each tenant's Resend webhook secret and tracking settings in its provider account.
Live workers refresh sources before every external submission. Export timestamps
retain their real age; fetching an old export never makes it fresh. Configuration
changes invalidate existing campaign approvals, so review and approve afterward.

The implementation has been verified with fixtures, fake model responses and HTTP
mocks. It has not been connected to a live store, used a real OpenAI key, sent a
live email, or installed a cron job during development.

## Recurring operation

Run bounded processes from an external scheduler:

| Cadence | Command | Purpose |
|---|---|---|
| Every 15 minutes | `worker` | Approved due emails, bounded retries, late callback reconciliation |
| Every 15–60 minutes | `journeys --draft --limit 25` | Evidence-backed, deduplicated proposals awaiting approval |
| Daily | `run daily` | Metrics, anomalies, retention, operational findings; no LLM |
| Weekly | `run weekly --email-report` | AI analysis when new data exists; saved report and configured-contact email |
| Monthly | `run monthly` | Previous calendar month review and proposed campaign calendar |

Use `--tenant all` for isolated tenant batches. One tenant's exception does not
abort the remaining batch; the CLI exits nonzero if any failed. See
[deploy/cron.example](deploy/cron.example) and [docs/OPERATIONS.md](docs/OPERATIONS.md).
No persistent LLM process is required. Native OTPs, receipts and transactional
notifications continue to run in the existing client runtime, with independent
capacity and priority.

`journeys` only proposes; `journeys --draft` composes drafts. Neither command grants
approval or sends. Calendar dates, discounts, rewards, replenishment intervals,
B2B facts and event adapters must be supplied, rather than guessed. Approval binds
the content, audience, schedule, expiry and tenant configuration. The worker checks
consent, suppression, stock, current price evidence, purchases that cancel recovery,
caps across matching mailboxes, quiet hours, expiry and unresolved earlier sends.
Each accepted message archives its exact rendered content and approved version hash.

## Experiments and campaigns

`experiment-create` creates an immutable plan with stable holdout/control/variant
assignments and separate control/variant draft IDs. Approve each draft normally,
then call `experiment-queue EXPERIMENT_ID`. Holdouts never enter the send queue.
`experiment-evaluate EXPERIMENT_ID` measures all assigned customers over the frozen
window, reports observation limits, and withholds a winner until the window closes
and the sample rule is met. It never automatically publishes a winning variant.

```sh
uv run --frozen email-premium --now 2026-11-20T12:05:00Z experiment-create demo-test \
  --control examples/brief.json --variant examples/variant-brief.json \
  --audience examples/experiment-audience.json \
  --start 2026-11-21T12:00:00Z --end 2026-11-28T12:00:00Z
```

The example experiment audience omits the two ineligible demo contacts. Select
only verified opted-in, unsuppressed customers for an actual experiment.
Small example audiences are useful for testing allocation;
they do not justify a statistically reliable winner.

See [docs/ANALYTICS.md](docs/ANALYTICS.md), [docs/CAMPAIGNS.md](docs/CAMPAIGNS.md) and
[docs/REPORT_EMAIL.md](docs/REPORT_EMAIL.md) for measurement and sending contracts.

## CRM access

```sh
uv run --frozen email-premium --config /absolute/path/client-config.json serve
```

The API binds to loopback by default. Terminate HTTPS at your reverse proxy.
`GET /v1/tenants/{tenant}/reports` and `/operations` expose metrics to a tenant's
viewer or operator bearer token. Campaign creation, approval, queueing and worker
execution require the operator token. Each tenant must configure distinct token,
webhook and signing-secret environment variable names. Use different secret values
as well. The signed unsubscribe POST works without a login; GET only displays a
confirmation page. There is no resubscription through an unauthenticated link.

`POST /v1/webhooks/resend/{tenant}` verifies Standard Webhooks signatures before
correlating provider events to an exact tenant message. Duplicate and out-of-order
events are retained safely; early callbacks await provider-receipt correlation.
Accepted submissions are distinct from delivery; observed opens are distinct from
human reads. Reading duration is not inferred. The optional boilerplate plugins
consume this API through authenticated server-side clients. The agency CRM can
also consume the JSON reports without acquiring store or provider credentials.

## Extend the service

```python
from email_agent_premium.factories import ApplicationFactory

class MySnapshotSource:
    def __init__(self, options):
        self.options = options

    def collect(self, tenant_id, since, until):
        # Fetch verified data and return a validated tenant-scoped Snapshot.
        ...

factory = ApplicationFactory(service_config)
factory.sources.register("my_source", lambda config: MySnapshotSource(config.options))
application = factory.build("client-a")
```

Analogous registries select reasoners, composers, senders and analysis services.
The analysis service accepts injectable metrics, segmentation, recommendation and
anomaly components. Implement the relevant port, add behavior tests, register the
builder, and select it in configuration. Graph nodes remain independent of platform
details. Persistence ports separate record, snapshot, job, campaign and AI-budget
operations. A different backend can be injected into `ApplicationFactory` together
with its privacy administration adapter. See `ports.py` and `ARCHITECTURE.md` for
SOLID boundaries.

## Verify

```sh
uv run --frozen pytest -q
uv run --frozen ruff check src tests
uv run --frozen ruff format --check src tests
```

This is an initial deployable service for one deployment on a persistent disk.
SQLite leases coordinate concurrent processes sharing that same database file.
For distributed workers or larger histories, add a repository implementation and
queue with distributed locking before scaling across hosts. Costs, attribution,
deliverability signals and predictions remain unknown when their inputs are absent.

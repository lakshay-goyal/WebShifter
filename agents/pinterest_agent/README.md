# Pinterest Agent

An independent Python setup-and-handoff agent for Pinterest commerce marketing.
It validates merchant products, prepares native setup tasks, plans boards and a
seasonal calendar, drafts grounded launch Pins, creates editable branded SVG
templates and exports a portable merchant handoff. LangGraph coordinates the
workflow; LangChain connects configurable OpenRouter models for strategy selection.

![Pinterest Agent overview](../../docs/assets/diagrams/pinterest-agent.png)
<sub>Overview diagram ([Excalidraw source](../../docs/architecture/excalidraw/pinterest-agent.excalidraw)). All agents: [project README](../../README.md#-the-agents).</sub>

This repository requires neither the premium Pinterest repository nor the email/
WhatsApp services. Its optional HTTP adapter connects the boilerplate Pinterest plugins without importing them. Architecture and
SOLID rules were established before implementation in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run the complete offline example

Python 3.11+ and `uv` are required. Commands run from this directory:

```sh
uv sync --frozen --extra dev
uv run --frozen pinterest-launch --config examples/merchant-config.json \
  --now 2026-11-22T01:00:00Z prepare
```

The synthetic sample creates one eligible Pin and blocks an out-of-stock item.
It makes no model, store or Pinterest request. Artifacts appear under
`var/handoff/demo-store/`: `HANDOFF.md`, `launch-deliverables.json`, `board-plan.json`,
`seasonal-calendar.json`, `pin-drafts.csv` and editable `templates/*.svg`.
Sample `example.com` photography/URLs are placeholders, not live usable media.
The fixed clock is only for the dated fixture; omit it for actual client data.

## Navigate and extend

Read [the folder and class map](docs/REPOSITORY_NAVIGATION.md),
[the factory extension example](docs/EXTENDING_THE_AGENT.md),
[source/coverage contracts](docs/CATALOG_AND_RESEARCH_CONTRACTS.md) and
[the scope checklist](docs/REQUIREMENTS.md). Business capabilities have descriptive
class/file names, small Protocol contracts and injected dependencies. Catalog
readers, creative selectors, publishers and extra setup features use registries.

## Use OpenRouter

Copy the example config outside committed data and replace all synthetic merchant
facts. Paths resolve beside the config file. Set `intelligence_provider` to
`openrouter`, provide `openrouter_model` as a model ID available to your account,
and inject `OPENROUTER_API_KEY` (or the configured environment reference).
`.env` files are not loaded automatically. No credential is stored in config.

The adapter uses LangChain `ChatOpenAI` with OpenRouter's compatible
`https://openrouter.ai/api/v1` endpoint and Pydantic structured output. It bounds
input per product, output tokens, timeout, retries and per-run call count. One
selection call is used per eligible selected product; the underlying model retry
may make a second HTTP attempt. Costs vary with your selected model.
Model output can select only known product IDs, supplied keyword evidence and
verified fact keys. Python produces copy from those selections. No invented
search volume, product attributes, offers or installation completion is accepted.

## Individually selected launch publication

Preparation never grants approval. Review the exact draft and media first, then
substitute its returned Pin ID below:

```sh
uv run --frozen pinterest-launch --config examples/merchant-config.json \
  --now 2026-11-22T01:00:00Z approve-pin PIN_ID --selected-by 'merchant operator' \
  --scheduled-at 2026-11-22T01:00:00Z --expires-at 2026-11-23T01:00:00Z
uv run --frozen pinterest-launch --config examples/merchant-config.json \
  --now 2026-11-22T01:00:00Z publish-pin PIN_ID
uv run --frozen pinterest-launch --config examples/merchant-config.json pin-status PIN_ID
```

This is a terminal dry run, not a real publication. Every approval names one Pin
and freezes its content, image, board, link, account, policy, mode and schedule.
Current source age/stock/price/image/facts are rechecked before submission.
SQLite claims prevent concurrent/repeated submissions from the same database.
Uncertain outcomes and interrupted workers require independent reconciliation;
there is no automatic retry that could create duplicates. A Pinterest 429 is a
definite "not processed" answer: the Pin moves to a retryable `rate_limited`
state with `next_attempt_at` (bounded exponential backoff with jitter that never
undercuts `Retry-After`). When retries are exhausted or the approval window
lapses, the Pin ends `rejected`/`expired`. Rejected, expired and stale Pins release
their media/link reservation, so the product can be re-drafted and re-approved.

Live launch publishing is opt-in: configure `publication_mode: live`,
`live_publication_enabled: true`, `pinterest_account_username`, numeric board IDs,
verified `business_account`, `publishing_access`, and `landing_page_test` evidence
(reference and timestamp), and connect a Pinterest token. Create/review a
newly prepared live draft and approve it in live mode using a separate live state
database; a dry-run approval cannot turn into a live authorization. Live fixture
clock overrides are rejected.

Tokens: install an OAuth grant through `POST /v1/tenants/{tenant}/oauth` (operator
role; `{"grant":"authorization_code","code":…,"redirect_uri":…}` or
`{"grant":"tokens","access_token":…,"refresh_token":…,"expires_in":…}`). Tokens are
encrypted per tenant (HKDF-derived key from `PINTEREST_TOKEN_ENCRYPTION_KEY`) in
`pinterest-oauth.sqlite3` beside the publication database, refreshed 10 minutes
before expiry and on any 401 (`PINTEREST_APP_ID`/`PINTEREST_APP_SECRET` are used for
the `refresh_token` grant). They are never returned; `GET …/token-health` reports
status only. A static `PINTEREST_ACCESS_TOKEN` remains the fallback.

The v5 adapter verifies the token account and board ownership, then makes one
bounded Pin creation request. HTTP timeouts, malformed accepted responses and
server errors become uncertain. Use `reconcile-pin PIN_ID --provider-pin-id ID
--evidence-reference REFERENCE` only after independently verifying an uncertain
Pin exists. Reconciliation never grants permission to retry a missing result.

SVG templates are editable design assets. With `creative_renderer: "pillow"`, prepare
renders deterministic 1000x1500 (2:3) JPEG creatives from the merchant photo
(`creative_variants`: up to three of `pad`, `pad_title` (brand band with the product
title), `crop`), one Pin per variant, capped per run by `max_pin_drafts`. The
creative digest is part of the approval; a changed file blocks publication. With
the default `"source"` renderer the merchant photo URL is published as before.
Copy stays template-based; `copy_locale` selects `en`, `es`, `fr` or `de` templates
(add a locale in `feature_services/pin_copy_template_catalog.py`). Native sync, tracking,
claims and account configuration are evidence tasks, not automatic installations.

## Verify

See the dated [validation record](docs/VALIDATION.md) for results and activation limits.

```sh
uv run --frozen pytest -q
uv run --frozen ruff check src tests
uv run --frozen ruff format --check src tests
```

All tests use temporary state and mocked external boundaries. Development did
not call paid models, publish real Pins, install native integrations or spend on
ads. This is a single-host launch utility using a persistent SQLite database;
add a transactional distributed repository adapter before multi-host operation.

## Scheduler, product events, analytics and operations

- Scheduler: `python -m pinterest_agent.scheduler --connections FILE [--once]`
  (or `POST /v1/tenants/{tenant}/scheduler/run`, operator role). After the operator
  runs the `enable-scheduler` command, every individually approved Pin is published
  when its window opens; claims are atomic, so overlapping runs never double-post.
  Each cycle also processes queued product events and, in live mode, pulls Pin
  analytics once a night.
- Product events: `POST /v1/tenants/{tenant}/events/product` (operator role,
  deduplicated by `event_id`; types `product.updated`, `product.out_of_stock`,
  `product.price_changed`, `product.deleted`). Unpublished Pins of a changed product
  become `stale`; live Pins get a queued `update`/`withdraw` action that the operator
  applies with `apply-live-action` (auto-withdraw only with the server-owned
  `auto_withdraw_unavailable_live_pins` policy).
- Analytics: `/v5/pins/{id}/analytics` daily impressions, saves and outbound clicks,
  stored per tenant; `GET /v1/tenants/{tenant}/analytics` (viewer role). The setup
  baseline uses them; without data they stay unknown (`null`).
- Telemetry feed: `GET /v1/tenants/{tenant}/events?after=SEQ` (viewer role) returns
  `pin_published`, `pin_rate_limited`, `pin_impression`, `pin_save`, `pin_click`, …
- Ops: `Dockerfile`, `deploy/docker-compose.yml` (API + scheduler + Caddy TLS),
  `deploy/systemd/*.service`, JSON logs on stdout, and `/health` reporting DB
  writability, token status and scheduler heartbeat (503 when storage fails).

## Shopify and WordPress plugins

The authenticated [boilerplate HTTP integration](docs/BOILERPLATE_HTTP_INTEGRATION.md) now connects this agent to optional normal/premium plugins in both boilerplates. Start the API with `uv run --frozen pinterest-launch-api --connections /private/path/service-connections.json --port 8093`. Server role tokens and client configuration are required; this does not deploy or enable live publication.

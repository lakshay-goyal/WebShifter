# Pinterest Agent Premium

An independent Python repository for recurring Pinterest commerce research,
content planning, catalog checks, growth reporting and individually approved
scheduled Pin publication. Uses LangGraph orchestration, LangChain's
OpenRouter-compatible chat integration, Pydantic records, SQLite persistence,
constructor injection and explicit factory registries.

![Pinterest Agent Premium overview](../../docs/assets/diagrams/pinterest-agent-premium.png)
<sub>Overview diagram ([Excalidraw source](../../docs/architecture/excalidraw/pinterest-agent-premium.excalidraw)). All agents: [project README](../../README.md#-the-agents).</sub>

The one-time Pinterest Agent is a separate repository. This package requires no
sibling package. Existing email/WhatsApp agents remain separate. The optional HTTP adapter now connects the Pinterest plugins in both boilerplates. Architecture principles were established before implementation in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Run a complete offline review

Python 3.11+ and uv are required. Run from this repository:

```sh
uv sync --frozen --extra dev
uv run --frozen pinterest-premium --config examples/config.json --now 2026-11-22T12:00:00Z review --cadence daily
uv run --frozen pinterest-premium --config examples/config.json --now 2026-11-22T12:00:00Z review --cadence weekly
uv run --frozen pinterest-premium --config examples/config.json --now 2026-11-22T12:00:00Z review --cadence monthly
uv run --frozen pinterest-premium --config examples/config.json drafts
```

The examples are synthetic, dated fixtures. They use no keys or external requests.
JSON, Markdown and editable 1000 × 1500 SVG templates appear in
`var/demo/reports/demo/`. SVGs reference merchant photographs at synthetic example
URLs; replace those with merchant-owned accessible photographs for usable imagery.
The renderer produces editable layout templates, not AI synthesized photographs.
Baseline setup tasks remain pending until merchant evidence is supplied.

Daily reviews calculate the previous UTC day's evidence without an LLM. Weekly
reviews cover the previous seven complete UTC days; monthly reviews cover the
previous calendar month. Weekly/monthly reviews create stock-aware Pin drafts and
keyword/board/calendar proposals, landing-page investigation findings, and saved
recommendations. A rerun with the same fixed input/time produces the same draft
identity. New review times may create new versions; publication deduplication
prevents repeatedly publishing the same photograph/product destination.

## Select one draft and test its schedule

Read a draft, then explicitly select it for approval. Substitute an ID returned by
`drafts`; there is no bulk approval or model-controlled publishing command.

```sh
uv run --frozen pinterest-premium --config examples/config.json --now 2026-11-22T12:00:00Z approve-pin DRAFT_ID --actor 'agency operator' --publish-at 2026-11-22T12:00:00Z --expires-at 2026-11-23T12:00:00Z
uv run --frozen pinterest-premium --config examples/config.json --now 2026-11-22T12:00:00Z worker --limit 20
uv run --frozen pinterest-premium --config examples/config.json jobs
```

The supplied configuration records a terminal `dry_run`, never a real published
Pin. Approvals bind the complete draft, current product fingerprint, tenant,
Pinterest account, configuration, mode, schedule and expiry. Configuration changes
invalidate prior approvals. A move from dry run to live requires a newly created
version and new explicit approval; a completed dry-run job cannot be upgraded.

## Connect a merchant and enable optional intelligence

Copy `examples/config.json` and replace synthetic records with verified merchant
exports following [docs/EVIDENCE_CONTRACT.md](docs/EVIDENCE_CONTRACT.md). All source,
database and report paths resolve relative to the configuration file. Native
Shopify/WooCommerce installations and tag/Conversions API setup are merchant
account/store tasks, not actions this repository installs. A JSON source supports
normalized exports from either commerce platform; raw platform responses require
an export transformer or a registered source adapter.

Set `reasoning_provider` to `openrouter`, set `openrouter_model` to a model
available in your account with structured tool output, and inject the environment
variable named by `openrouter_api_key_environment` (`OPENROUTER_API_KEY` by default).
The LangChain `ChatOpenAI` adapter uses `https://openrouter.ai/api/v1` explicitly.
No OpenAI key is used. `.env.example` is documentation; `.env` is not loaded.

Structured recommendations are constrained to known product IDs and action types,
validated and labeled advisory. The model receives bounded product/category and
aggregate evidence only, without order identifiers or audience records. Every
attempt reserves a tenant monthly allowance in SQLite using the actual UTC call
month, including failed validation. Calls use 30-second timeout, 1,800 output-token
limit, 30,000 input-character limit and no automatic retries. This is a request
allowance, not an exact currency spend cap. Daily checks do not initialize or call
the model and require no model credential.

An optional authorized read-only source fetches Pinterest account analytics and
mapped trends. See [docs/LIVE_REPORTING_SOURCE.md](docs/LIVE_REPORTING_SOURCE.md).
No scraping or competitor benchmarking is included. Offline keyword evidence is
supplied by the merchant; freshness is constrained by its actual snapshot time.

## Activate live publication

Complete Pinterest app/access, account permissions and merchant review outside
this repository. Configure `publisher_provider: "pinterest_v5"`,
`live_publication_enabled: true`, `pinterest_standard_access_confirmed: true`,
`granted_pinterest_scopes` containing `pins:write` and `user_accounts:read`, and the
correct numeric `pinterest_account_id`. Inject the token through the configured
environment variable. Keep allowed product/CDN hosts explicit and current catalog,
image rights, raster dimensions and landing-page evidence supplied.

The transport checks the token's exact `/user_account` ID before each single
`POST /pins`. It publishes the individually selected merchant raster `image_url`,
never uploads an SVG or assumes a template is a finished exported raster. Export
and review distinct finished raster creatives, then supply them as approved
merchant assets to publish creative variations. No live model call, Pinterest
publication, installation, ad spend or deployment was performed during development.

Do not pass `--now` for live operation; the CLI rejects a fixed clock in live mode.
Use a protected local operator environment: the CLI remains a trusted-operator interface. The optional HTTP adapter uses independently configured tenant-role credentials. Tenant-qualified records do not replace OS access control.
See [docs/OPERATIONS.md](docs/OPERATIONS.md) before running recurring workers.

## Find and extend a feature

| Folder | Responsibility |
|---|---|
| `domain_models/` | Merchant evidence, Pin/approval records and validated configuration |
| `service_contracts/marketing_service_ports.py` | Small replaceable source/model/storage/publication boundaries |
| `feature_services/` | One named class per analysis, planning, approval, quality or publishing capability |
| `infrastructure_adapters/` | JSON imports, Pinterest reads/writes, OpenRouter, SQLite and portable files |
| `workflow_graphs/pinterest_growth_review_workflow.py` | LangGraph collect → measure → plan → advise → save |
| `application_factories/pinterest_growth_application_factory.py` | Typed constructor registry and composition root |
| `command_line/pinterest_growth_command_line.py` | Trusted-operator commands and fixed offline clock |
| `examples/`, `tests/`, `deploy/` | Synthetic inputs, isolated checks and uninstalled scheduler examples |

The [navigation guide](docs/REPOSITORY_NAVIGATION.md) maps questions to files. The
[extension guide](docs/EXTENDING_THE_AGENT.md) shows how to register an additional
review feature without editing graph nodes, and how to replace providers.

## Experiments, ads and handoff boundaries

```sh
uv run --frozen pinterest-premium --config examples/config.json --now 2026-11-22T12:00:00Z evaluate-experiment --plan examples/experiment_plan.json --observations examples/experiment_observations.json
```

Experiment plans define two distinct creative identifiers and a window/sample
threshold. Evaluation is descriptive and never declares a statistical winner or
promotes a variant automatically; randomized allocation is not implemented.

Every review includes a separately scoped paid-growth readiness/budget proposal.
There is no ad campaign activation, budget mutation or audience export. Website
claim, native sync, shopping eligibility and tracking verification remain explicit
merchant evidence requirements. This package does not install a storefront tag,
configure an app, create a dashboard, manage OAuth refresh tokens, synthesize
photographs, or guarantee platform eligibility, sales or lift.

## Verify

See the dated [validation record](docs/VALIDATION.md) for results and activation limits.

```sh
uv run --frozen pytest -q
uv run --frozen ruff check src tests
uv run --frozen ruff format --check src tests
```

Tests isolate databases, files, clocks and HTTP/model boundaries. Refer to
[docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for the source brief and
[docs/PLATFORM_REFERENCES.md](docs/PLATFORM_REFERENCES.md) for verified platform
references.

## Shopify and WordPress plugins

The authenticated [boilerplate HTTP integration](docs/BOILERPLATE_HTTP_INTEGRATION.md) now connects this agent to optional normal/premium plugins in both boilerplates. Start the API with `uv run --frozen pinterest-premium-api --connections /private/path/service-connections.json --port 8094`. Server role tokens and client configuration are required; this does not deploy or enable live publication.

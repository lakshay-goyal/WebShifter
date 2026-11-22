# Pinterest Agent

An independent Python setup-and-handoff agent for Pinterest commerce marketing.
It validates merchant products, prepares native setup tasks, plans boards and a
seasonal calendar, drafts grounded launch Pins, creates editable branded SVG
templates and exports a portable merchant handoff. LangGraph coordinates the
workflow; LangChain connects configurable OpenRouter models for strategy selection.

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
there is no automatic retry that could create duplicates. A terminal rate-limit
or rejection requires operator investigation rather than silent resubmission.

Live launch publishing is opt-in: configure `publication_mode: live`,
`live_publication_enabled: true`, `pinterest_account_username`, numeric board IDs,
verified `business_account`, `publishing_access`, and `landing_page_test` evidence
(reference and timestamp), and inject `PINTEREST_ACCESS_TOKEN`. Create/review a
newly prepared live draft and approve it in live mode using a separate live state
database; a dry-run approval cannot turn into a live authorization. Tokens and
current Pinterest app/scopes/access must be provisioned by the operator. OAuth
refresh is not implemented. Live fixture clock overrides are rejected.

The v5 adapter verifies the token account and board ownership, then makes one
bounded Pin creation request. HTTP timeouts, malformed accepted responses and
server errors become uncertain. Use `reconcile-pin PIN_ID --provider-pin-id ID
--evidence-reference REFERENCE` only after independently verifying an uncertain
Pin exists. Reconciliation never grants permission to retry a missing result.

SVG templates are editable design assets; API drafts use the merchant-supplied
image URL. For the composed design, export reviewed PNG/JPEG, host it, update the
catalog media, regenerate and approve that exact image. Native sync, tracking,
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

## Shopify and WordPress plugins

The authenticated [boilerplate HTTP integration](docs/BOILERPLATE_HTTP_INTEGRATION.md) now connects this agent to optional normal/premium plugins in both boilerplates. Start the API with `uv run --frozen pinterest-launch-api --connections /private/path/service-connections.json --port 8093`. Server role tokens and client configuration are required; this does not deploy or enable live publication.

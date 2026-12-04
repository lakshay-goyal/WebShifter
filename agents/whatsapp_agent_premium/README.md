# WhatsApp Agent Premium

A Python service that checks WhatsApp performance daily, produces weekly/monthly
reviews, proposes improvements and sends explicitly approved marketing campaigns.

![WhatsApp Agent Premium overview](../../docs/assets/diagrams/whatsapp-agent-premium.png)
<sub>Overview diagram ([Excalidraw source](../../docs/architecture/excalidraw/whatsapp-agent-premium.excalidraw)). All agents: [project README](../../README.md#-the-agents).</sub>

**New to the code? Start with [START_HERE.md](START_HERE.md).** It explains the
project in plain language and points to the file for each feature.

## Find what you need

| You want to… | Start here |
|---|---|
| Understand the project without knowing the architecture | [Beginner walkthrough](START_HERE.md) |
| Find a file, class or method | [Code map](docs/CODE_MAP.md) |
| Change or add a feature | [Feature extension guide](docs/ADDING_A_FEATURE.md) |
| Understand the naming rules | [Naming conventions](docs/NAMING_CONVENTIONS.md) |
| Find something under its previous name | [Renaming guide](docs/RENAMED_CODE_GUIDE.md) |
| Configure credentials, scheduling or live operation | [Operating guide](docs/OPERATIONS.md) |
| Compare this service with the original agent | [Feature coverage](docs/REQUIREMENTS.md) |

## Run the offline example

```bash
cd "$(git rev-parse --show-toplevel)"
uv sync --frozen --extra dev
uv run --frozen whatsapp-premium demo
```

The example uses fictional client data. It creates a weekly report and a simulated
campaign under `var/demo/`, without contacting Shopify, OpenAI, Meta or a recipient.

```bash
uv run --frozen pytest -q
uv run --frozen python evals/run_offline_agent_evaluations.py
uv run --frozen ruff check src tests evals
```

## Main folders

The code lives under `src/whatsapp_agent_premium/`:

| Folder | What belongs there |
|---|---|
| `application/` | Client settings, credential lookup, construction factories and client operations |
| `api/` | HTTP application, authentication, request models and routes grouped by feature |
| `campaigns/` | Campaign drafts, approvals, dispatch, lifecycle ideas and controlled experiments |
| `customer_assistance/` | Verified product recommendations, sales leads and support triage |
| `data_models/` | Validated records and the small interfaces shared by services |
| `data_sources/` | Read-only Shopify collection, JSON/HTTPS feeds and plugin exports |
| `messaging/` | Send permission checks, Meta delivery, templates, webhooks and receipts |
| `persistence/` | Tenant-isolated database access for SQLite and Supabase Postgres |
| `privacy/` | Opt-outs, human handoff overlays, retention and contact erasure |
| `reporting/` | Metric calculations, OpenAI reviews, LangGraph workflow and report documents |
| `observability/` | Safe audit logging and trace spans |
| `scheduling/` | Completed reporting periods in the client's timezone |
| `demo/` | Fictional data and the offline demonstration |

`command_line_interface.py` connects terminal commands and cron jobs to the same
application services used by the API. `tests/` uses matching feature folders.
`evals/` contains synthetic agent scenarios and their independent response grader.

## Configure a client

Use `examples/config.json` and `.env.example` as references. The operating guide
explains each setting and the required client-owned connections. Set `reasoner`
to `openai` and supply its configured key reference to enable model-backed reviews
and optional shopping/lead extraction. Daily checks do not initialize OpenAI.

```bash
uv run whatsapp-premium --config examples/config.json --tenant demo review --cadence daily
uv run whatsapp-premium --config examples/config.json --tenant demo review --cadence weekly
uv run whatsapp-premium --config examples/config.json --tenant demo propose
uv run whatsapp-premium --config examples/config.json serve --port 8080
```

The dated fixture is useful for reports; use `demo` to generate fresh fictional
data. With the API running, its interactive reference is at
`http://127.0.0.1:8080/docs`. Protected operations require tenant-scoped viewer or
operator tokens; raw provider credentials are never returned through the API.

## Architecture and boundaries

The project uses SOLID, dependency injection and factories. Dependencies are
constructed in `application/application_factory.py`; business services receive
those objects rather than opening SDK clients themselves. See
[ARCHITECTURE.md](ARCHITECTURE.md) for the rules and
[docs/ADDING_A_FEATURE.md](docs/ADDING_A_FEATURE.md) for examples.

The existing deterministic agent and store plugins remain separate. Shopify API
data and existing WordPress/plugin exports are read-only inputs. Live sending,
production database setup, template approval and scheduler activation require the
client's actual deployment. The offline example does not activate any of them.

Store plugins: [Shopify and WordPress Premium setup](integrations/boilerplates/README.md).

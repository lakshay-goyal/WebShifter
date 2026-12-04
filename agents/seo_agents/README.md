# SEO Agents

Explores any website repository — Next/Nuxt/SvelteKit/Astro/Remix/Gatsby, React/Vue/
Svelte/Angular SPAs, Shopify themes, WordPress themes, Hugo/Jekyll/Eleventy, Django,
Flask, Laravel, Rails, Express, ASP.NET Razor, Ghost or plain HTML — and produces one
edit-ready JSON model of the site for an SEO execution agent. Every value carries where
it came from and exactly where to change it. It runs locally on the client checkout and writes its reports to
`<client>/context/seo/`.

![SEO Agents overview](../../docs/assets/diagrams/seo-agents.png)
<sub>Overview diagram ([Excalidraw source](../../docs/architecture/excalidraw/seo-agents.excalidraw)). All agents: [project README](../../README.md#-the-agents).</sub>

Design: [`docs/seo-agents-analysis.html`](docs/seo-agents-analysis.html). Output contract:
[`docs/site-model.md`](docs/site-model.md). Run log, Langfuse traces and evaluations of a run:
[`docs/observability-and-evals.md`](docs/observability-and-evals.md).

## Architecture at a glance

Folders are named after the pipeline step they implement, and are listed here in the order a run uses them.

```
src/seo_agents/
├── main.py                         CLI: `seo-agents local | fix | doctor | tasks` (composition root, exit codes)
├── seo_pipeline/                   the local pipeline, one method per step (read this first)
│   ├── seo_pipeline_orchestrator.py        SeoPipelineOrchestrator: prepare -> install -> explore -> keywords -> onpage -> offpage -> evaluate
│   ├── seo_pipeline_state.py               SeoPipelineState: what each step reads and writes; ALL_STAGES / DEFAULT_STAGES
│   ├── seo_stage_workflow_factory.py       SeoStageWorkflowFactory: builds every step's workflow (swap it in tests)
│   ├── local_checkout.py                   prepare: resolve the client path, git commit / branch / dirty (nothing cloned)
│   ├── repository_dependency_installer.py  install: npm / pnpm / yarn / bun install on this machine (only with --build)
│   ├── harness_status.py                   pending harness tasks: the router stops after a stage when any are open
│   └── run_manifest.py                     write context/seo/manifest.json + summary.md after the last step
├── codebase_exploration/           explore: CodebaseExplorationWorkflow -> context/seo/{repo_context.json, site_model/, exploration/}
│   ├── seo_signal_collectors/      17 deterministic collectors grouped by SEO area + SeoSignalCollectorFactory
│   │   ├── site_inventory_signals/ project profile, routes
│   │   ├── on_page_seo_signals/    page inventory, source keyword candidates, structured data
│   │   ├── technical_seo_signals/  sitemap/robots, canonicals, hreflang, rendering, performance, mobile, HTTPS, AI search
│   │   └── off_page_seo_signals/   brand/entity signals, local business presence, shareable link assets
│   ├── source_code_analysis/       libraries: repository snapshot, element index (parsing), route discovery, page content, text scanners
│   ├── live_site_measurement/      build + serve the site, render pages, Lighthouse, link checks, live probes
│   ├── site_model/                 page-centric model: URL manifest, source lens, served-value attribution
│   ├── llm_gap_resolution/         LlmGapResolver: small-model tasks for what code could not resolve
│   └── exploration_report_writers/ write repo_context.json, site_model/, sharded exploration/
├── exploration_report_reader/      read side of context/seo/ used by keywords and onpage (loader, per-page context)
├── keyword_research/               keywords: KeywordResearchWorkflow -> context/seo/keywords/
│   ├── keyword_research_component_factory.py   default toolkit / generator / judge
│   ├── keyword_data_collection/    KeywordDataProviderFactory + KeywordDataAggregator (DataForSEO, Ads, GSC, Trends, autocomplete)
│   ├── keyword_candidate_generation/  LLM proposes keywords (business profile, candidates)
│   ├── keyword_evaluation/         hard gates -> Jev judgments -> decision table -> composite score
│   ├── keyword_page_assignment/    KeywordToPageAssigner: one primary per page, no cannibalization, clusters
│   └── keyword_report_output/      KeywordReportWriter: CSV + keyword_map.json
├── seo_optimization/               onpage: SeoOptimizationWorkflow -> context/seo/onpage/ (proposals, never edits)
│   ├── seo_check_framework/        BaseSeoCheck + SeoCheckFactory (21 checks, fixed run order)
│   ├── on_page_seo_checks/         10 content checks: intent, keyword placement, page plan, headings, alts, ...
│   ├── technical_seo_checks/       9 technical checks: indexability, crawlability, hreflang, security, performance, ...
│   ├── quality_assurance_checks/   fact check of proposals, then QA consolidation (always last)
│   ├── change_proposals/           change schema, site-wide changes, expected-page preview
│   ├── llm_content_writer/  content_validation/  json_ld_structured_data/   building blocks the checks use
│   ├── new_article_generation/     competitor research + new blog articles
│   └── optimization_report_output/ write context/seo/onpage/
├── off_page_seo/                   offpage (opt-in): OffPageSeoWorkflow -> context/seo/offpage/ (opportunities, drafts, ledger; never sends)
│   ├── site_intelligence/          client profile from context/seo/, business / search / link-profile competitors
│   ├── opportunity_discovery/      9 strategies: competitor gap, resource pages, broken links, unlinked mentions, digital PR,
│   │                               guest contributions, partnerships, business citations, community distribution
│   ├── publisher_inspection/       HTML parsing + observed publisher signals (editorial, transparency, spam footprints)
│   ├── opportunity_evaluation/     dedup, 6 weighted credibility factors, spam-risk rules, page matching, action categories
│   ├── outreach_preparation/       public contact routes, evidence packet, template / model drafts, validator
│   ├── outreach_ledger/            JSON ledger + state machine, execution gate (approval, opt-out, cooldown), senders
│   ├── backlink_monitoring/        live link verification: present, rel, noindex, canonical, changed, lost
│   └── performance_measurement/    funnel, verified links, GA4 referrals, Search Console before/after (correlation only)
├── seo_reporting/                  the speed report under context/seo/performance/
├── seo_fix/                        `seo-agents fix`: apply approved changes on a new seo/enhancement-* branch (never commits)
├── agent_evaluation/               evaluate: evaluators + LLM judge -> context/seo/runs/<ts>-<run_id>/evaluation/
│   ├── agent_run_record/           AgentRunRecord: the run as evaluators see it; loader; SyntheticRunBuilder for tests
│   ├── evaluation_framework/       BaseEvaluator, EvaluatorFactory, EvaluationRunner
│   ├── trajectory_evaluators/      deterministic evaluators over the run LOG (steps, nodes, tools, model calls, cost, safety)
│   ├── report_output_evaluators/   deterministic evaluators over the REPORTS (constraints, consistency, secret/path leaks)
│   ├── llm_judge/                  LlmJudge, rubrics, evidence packets, AgentPerformanceAdvisor (improvement plan)
│   ├── llm_judge_evaluators/       evaluators that ask the judge (relevance, quality, faithfulness, trajectory)
│   └── evaluation_report_output/   evaluation_report.json + .md
├── agent_observability/            AgentRunObservability: start / end the logging of one run; ToolCallInstrumentor
├── external_service_clients/       adapters: llm_providers/ (harness, claude_cli, codex_cli, openrouter selection + task files),
│                                   openrouter_llm/, keyword_data_apis/, typesafe_jev/, web_performance_apis/, off_page_data_apis/,
│                                   langfuse_tracing/ (self-hosted Langfuse: trace sink + score publisher)
├── utils/                          settings, read by every layer (imports nothing from seo_agents)
│   ├── config.py                   every non-credential setting with its value + readers (setting_text, setting_int, ...)
│   ├── env_config.py               the credentials (one accessor each, read at call time) + .env loading
│   └── provider_status.py          the `seo-agents doctor` provider table
└── shared/                         bottom layer used by everything
    ├── config/                     model per agent, tool registry, prompts/, signal_profiles/
    ├── command_runner/             CommandRunner + LocalShellCommandRunner (timeouts, process-group kill, output cap, safe env)
    ├── errors/                     exception types, exit codes, error reporting helpers
    ├── precondition_verifiers/     environment / input checks (run before work starts)
    ├── observability/              structured run log: AgentRunEvent, AgentRunLogger, sinks, SecretRedactor
    ├── exploration_contract/       the context/seo/ contract both sides import: page field records (value, method,
    │                               edit, confidence) + edit kinds; exploration signals (collector results, site.json summary)
    └── workflow_support/           OutputLayout (context/seo/ paths), step logger, LangGraph state reducers, ordered rule
                                    chain helper, UTC timestamps, on-disk JSON cache, www-less host names
```

Off-page SEO: signals about the client are collected during exploration (`off_page_seo_signals/`); step 6
(`off_page_seo/`, [README](src/seo_agents/off_page_seo/README.md), [ADR 0005](docs/decisions/0005-off-page-seo-stage.md))
finds and judges external link opportunities, prepares approval-gated outreach and verifies real placements.

### Learning path

1. `seo_pipeline/seo_pipeline_orchestrator.py` — the whole run on one screen.
2. `seo_pipeline/seo_stage_workflow_factory.py` — which class does each step.
3. Each stage's own README: [`codebase_exploration/`](src/seo_agents/codebase_exploration/README.md),
   [`keyword_research/`](src/seo_agents/keyword_research/README.md),
   [`seo_optimization/`](src/seo_agents/seo_optimization/README.md),
   [`off_page_seo/`](src/seo_agents/off_page_seo/README.md).
4. Every package `__init__.py` lists its files in reading order.
5. [`docs/observability-and-evals.md`](docs/observability-and-evals.md) — how a run is logged, traced in Langfuse and
   evaluated (deterministic evaluators + LLM judge), and how to add an evaluator.
6. [`docs/refactoring/solid-module-review.md`](docs/refactoring/solid-module-review.md) — every module with its SOLID verdict.

### Patterns used

| Pattern | Where |
| --- | --- |
| Factory (pick a class by key) | `SeoStageWorkflowFactory`, `SeoSignalCollectorFactory`, `SeoCheckFactory`, `KeywordResearchComponentFactory`, `KeywordDataProviderFactory`, `SeoOptimizationNodeFactory`, `ChatModelFactory` |
| Template method / base class | `BaseSeoSignalCollector`, `BaseSeoCheck`, `CommandRunner`, `ValidatedSkillWriter` |
| Dependency injection | orchestrator gets the stage factory; workflows get their collectors / checks / components via the constructor |
| Single responsibility | one step per orchestrator method; one writer per report folder |
| Ordered rule chain (Chain of Responsibility) | a priority list of small rule objects (`name`, `matches`, `result` / `apply`) in a `*_RULES_IN_PRIORITY_ORDER` tuple; `first_matching_rule()` (`shared/workflow_support/ordered_rule_chain.py`) returns the first rule that matches: `PREVIEW_SERVER_FLAG_RULES_IN_PRIORITY_ORDER` (preview server flags), `EDIT_SCOPE_RULES_IN_PRIORITY_ORDER`, `WORDPRESS_TEMPLATE_RULES_IN_PRIORITY_ORDER`, `FRAMEWORK_CONFIG_RENDERING_RULES_IN_PRIORITY_ORDER`, `BLOCK_SHAPE_RULES_IN_PRIORITY_ORDER`, `CHARACTER_WIDTH_RULES_IN_PRIORITY_ORDER`, `RECIPE_KEY_RULES_IN_PRIORITY_ORDER`, `HOSTING_RULES_IN_PRIORITY_ORDER`, `ALT_QUALITY_RULES_IN_PRIORITY_ORDER`, `SITE_TYPE_RULES_IN_PRIORITY_ORDER`, `FILE_PRESENCE_STATE_RULES_IN_PRIORITY_ORDER`; decision tables as row tuples: `REJECT_ROWS` / `REVIEW_ROWS` (keyword accept/reject), `HARD_GATES`, the QA `CHECKLIST_ITEMS` |

Naming: classes `PascalCase`, functions / modules / folders `snake_case`, constants `UPPER_SNAKE` (PEP 8).
Deterministic code is a `*Collector` / `*Builder` / `*Writer` / `*Check`; only model-driven classes are called LLM-something.

To move an agent to a cheaper or stronger model, edit `shared/config/llm_model_settings.py`. To see which tools an agent gets, read
`shared/config/agent_tool_registry.py` (a test keeps it in sync with the code). Prompts are only in `shared/config/prompts/`.

More detail: [overview and capability map](docs/architecture/overview.md),
[execution flow](docs/architecture/execution-flow.md), [dependency rules](docs/architecture/dependency-rules.md),
[decisions](docs/decisions/).

## Install and run

Everything runs on this machine, on a checkout the user already has. Nothing is cloned, pushed or opened as a
review request; reports go to `<client>/context/seo/` and source files change only through `seo-agents fix`.

```sh
uv sync                                   # or: pip install -e .
uv pip install -e '.[render]'             # optional: Playwright for rendered-DOM lenses

# Reproducible run from anywhere (the pinned lock file, no resolution):
uv run --frozen --project <agency>/agents/seo_agents seo-agents local <client>

seo-agents doctor                         # which providers are active and what is missing
seo-agents local . [--site-url https://example.com] [--render] [--build] [--llm harness]
seo-agents fix . --dry-run                # preview the approved changes, then run without --dry-run
```

## Commands

| Command | What it does |
| --- | --- |
| `seo-agents local <path>` | Runs the pipeline on a local client folder. `--stages` takes a comma list from `install,explore,keywords,onpage,offpage,evaluate` (default `explore,keywords,onpage,evaluate`); `--llm {harness,claude_cli,codex_cli,openrouter,none}` sets `SEO_LLM_PROVIDER`; `--out DIR`; `--json` prints only the manifest; `--site-url URL` measures a deployed site; `--render` (Playwright + Lighthouse); `--build` adds `install` and runs the client's own install/build scripts on this machine with no sandbox (a notice is printed); `--site-root`, `--all-sites` (monorepos); `--exclude GLOB`, `--include GLOB`, `--no-gitignore` (snapshot scope); `--local-preview`, `--start-preview` (preview server). |
| `seo-agents fix <path>` | Applies the approved changes in `context/seo/report.json` on a new `seo/enhancement-*` branch and never commits. Options: `--only a,b`, `--allow-dirty`, `--dry-run`, `--no-checks`, `--with-runtime`, `--report PATH`. |
| `seo-agents doctor [--json]` | Prints the provider table (model provider, keyword data, Jev, PageSpeed, CrUX, Langfuse, plus `python` and `uv.lock` rows). Exits 0 even when credentials are missing. |
| `seo-agents tasks list\|check\|prune <path>` | Manages harness task files under `context/seo/tasks/` ([protocol](docs/harness-task-protocol.md)). |
| `seo-agents verdict <id> accept\|reject --reason TEXT [--root PATH]` | Appends the owner's decision on a change to `context/seo/feedback.jsonl`; `--from-fix-run latest` records a fix run's outcomes, `--missed --check C --file F` reports a defect the audit missed. Three rejections of one check on one file pattern become a client lesson. |
| `seo-agents lessons list\|expire\|restore [<id>] [--root PATH]` | Shows and manages the lessons (global `learnings/lessons.jsonl` plus the client's `context/seo/learnings.md`) that suppress findings or steer model tasks. |
| `seo-agents retro <path> [--proposal FILE] [--dry-run]` | Builds a retro packet from scorecards and feedback, proposes an engine patch (judge model only, never the answering model) and gates it in a scratch worktree: a `seo-retro/<ts>` branch for a human to merge, or an entry in `learnings/failed_patches.jsonl`. Never touches the client, never merges or pushes. |
| `python -m seo_agents.<stage> <client>/context/seo` | Runs one stage alone: `codebase_exploration` (takes the client folder), `keyword_research`, `seo_optimization`, `off_page_seo`, `agent_evaluation`. |

Exit codes: `0` ok; `2` invalid input or failed precondition (one line on stderr); `3` model tasks are pending for the
host agent (harness provider: answer `context/seo/tasks/` and rerun); `4` partial fix.

### Pipeline steps

`prepare` (resolve the path, read git commit / branch / dirty; nothing is cloned) -> `install` (only with `--build`) ->
`explore` -> `keywords` -> `onpage` -> `offpage` (opt-in) -> `evaluate`. The router stops after any stage when harness
tasks are pending. The last step writes `context/seo/manifest.json` (also printed on stdout) and `summary.md`.

### Output layout (`<client>/context/seo/`, override with `--out` or `SEO_OUTPUT_DIR`)

| Path | Written by |
| --- | --- |
| `exploration/`, `site_model/`, `repo_context.json` | explore |
| `keywords/` | keywords |
| `onpage/` | onpage |
| `offpage/` | offpage (opt-in) |
| `performance/index.{json,md}` | speed report |
| `report.json`, `report.md` | merged approved-change list (read by `seo-agents fix`) |
| `admin-migration/` | migration files (never run) |
| `tasks/`, `answers/`, `tasks/_prompts/` | harness model provider |
| `runs/<ts>-<run_id>/` | run log + `evaluation/` |
| `fix-ledger.json`, `fix-backups/<ts>/` | `seo-agents fix` |
| `manifest.json`, `summary.md` | the last `seo-agents local` run |

The repository snapshot skips `context/seo/`, so a second run never reads its own reports.

### Providers

`.env` loading: the agent's own `.env`, then `~/.config/seo-agents/.env`; never the client's `.env`. Importing the
package loads nothing.

| Provider | Needs | Notes |
| --- | --- | --- |
| `harness` (model) | nothing | default without `OPENROUTER_API_KEY`; the host agent answers task files (exit 3 while pending) |
| `claude_cli`, `codex_cli` (model) | the CLI on `PATH` | runs the local CLI (600 s timeout) |
| `openrouter` (model) | `OPENROUTER_API_KEY` | |
| `none` (model) | nothing | no model calls |
| `dataforseo` (keywords) | `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` | volume, difficulty, SERP, trends |
| `search_console` (keywords) | `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN`, `GSC_SITE_URL` | impressions, position |
| `google_ads` (keywords) | `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_REFRESH_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID` | Ads volume, bids, ideas |
| `autocomplete` (keywords) | nothing (free) | |
| `typesafe_jev` | `TYPESAFE_API_KEY` | keyword judge (heuristic-only without it) |
| `pagespeed`, `crux` | `PAGESPEED_API_KEY`, `CRUX_API_KEY` | lab / field Web Vitals |
| `langfuse` | `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | tracing (optional extra: `uv sync --extra tracing`) |

The model provider is `SEO_LLM_PROVIDER` (or `--llm`). Without keyword data the keyword stage runs degraded:
volume, difficulty and CPC are null, the manifest says `"keywords": "degraded"` and its message names the variables to
add. The LLM judge runs on a different model family than the workers (`SEO_EVAL_JUDGE_PROVIDER` /
`SEO_EVAL_JUDGE_MODEL`, `SEO_HOST_AGENT`); same-family verdicts are marked `self_graded` and do not gate, and a
judge that would run on the answering model (the `harness` host with no other provider) is `skipped`. A local run
builds at most 27 evaluators (2 judges: on-page proposals and model-output faithfulness, behind `SEO_EVAL_LLM_JUDGE`);
`SEO_EVAL_MODE=github` adds the LangGraph node-order and tool-registry evaluators, `SEO_EVAL_OPTIONAL_JUDGES=1` the
keyword, article and off-page judges.

Settings: `.env` holds only credentials (API keys, tokens, passwords, account ids; see `.env.example`). Every other
setting, from model names and base URLs to limits, worker counts, caches and switches, is a constant with its value in
[`src/seo_agents/utils/config.py`](src/seo_agents/utils/config.py), named like its environment variable. Change it
there for every run, or set an environment variable of the same name for one run (`SEO_MAX_PAGES=50 seo-agents local .`).
Switches share one vocabulary: on = `1/true/yes/on`, off = `0/false/no/off`, blank = default, anything else is an error
naming the variable.

Safety: every command runs through `shared/command_runner/LocalShellCommandRunner` with a timeout (git 15 s,
claude/codex 600 s, typecheck/build 900 s), a process-group kill on timeout, an output cap and a credential-free
environment by default. `--render`/`--build` (or `SEO_RENDER=1`/`SEO_BUILD=1`) use node, Playwright Chromium and
Lighthouse from this machine on a best-effort basis; failures only reduce the available lenses, and the reason is
recorded.

## How exploration works

Deterministic code produces the facts; cheap models resolve only what code cannot. Works on
any stack: the rendered site (when available) is ground truth, framework adapters are seeds.

| Stage | What happens | Module |
| --- | --- | --- |
| A acquire | one snapshot (source dirs first; assets have their own budget; build output skipped; README/docs tagged `role: doc` and never treated as page content) → framework fingerprint (every framework above threshold, per package root for monorepos) → unified element index (JSX/TSX via tree-sitter; Vue/Svelte/Astro; HTML and every server template language; Markdown; JSON/YAML/TOML/PO data and i18n catalogs; composition edges). Every value has an exact span (`line, col, end_line, end_col`), content-anchored ids, same-file constant / prop / namespaced-i18n data flow, loop context (`in_loop`, `template_n`, `data_source` JSON pointers) and `shared`/`used_by` flags | `source_code_analysis/repository_snapshot/framework_detection.py`, `source_code_analysis/source_parsing/element_index/` (`element_index_builder.py`, `SourceFileParserFactory`) |
| B build/serve | `site_url`, else opt-in install+build+serve (per-tool port flags, yarn berry/corepack, workspace-root installs, readiness = 2xx), else pre-built HTML (flagged possibly stale), else source-only (degraded-mode banner in `manifest.json`). `SEO_INSTRUMENT=1` stamps `data-seo-src="file:line:col"` on rendered Vite/React elements for exact attribution | `live_site_measurement/site_build_and_serve/` (`SiteServingStrategyFactory`: deployed URL, prebuilt files, install + build + preview, source-only) |
| C URL manifest | adapters for every detected framework (file routes, router configs incl. route constants, pathname-switch SPAs, nav arrays, Next intercepting/parallel/`[locale]`, Remix v1, Gatsby `createPage`, Shopify, WordPress, Hugo/Jekyll/11ty front matter incl. TOML/aliases, Django/Laravel/Rails/Flask/Express/Razor) ∪ static params ∪ content collections ∪ sitemaps ∪ build output ∪ crawl ∪ gap-worker suggestions; every row has `discovered_by[]`; catch-all rewrites / client not-found views recorded as soft-404 risks | `source_code_analysis/route_discovery/framework_route_adapters/` (`route_adapter_registry.py`, `FrameworkRouteAdapterFactory`), `site_model/url_manifest.py`, `shared/config/framework_head_tag_recipes.py` |
| D measure | canonical host resolved first (apex→www, http→https chain), then per URL in parallel: raw HTML + headers, rendered DOM desktop+mobile (pooled Chromium), Lighthouse (parallel, partial runs kept), link status (`ok/broken/blocked/error`), served probes on the final host (robots/sitemap incl. `spa-shell-fallback`, soft 404, trailing slash on a real route, HSTS, X-Robots-Tag) | `live_site_measurement/*`, `site_model/site_model_workflow.py` (graph), `site_model/site_model_stages/` (`MeasurePageStage`, `CrawlDiscoveryStage`) |
| E attribute | served value → file:line:col: `data-seo-src` hint → lens agreement → exact literal → data/i18n → composed; links match href + anchor + DOM order; no `line:1` placeholders (unresolved → gap) | `site_model/source_lens/` (`SourceLens`), `site_model/value_attribution/` (`ServedValueAttributor` composing `AttributionCandidateFinder`, `AttributionDecider`, `LinkAttributor`) |
| F gap workers | typed small-model tasks with JSON-schema structured output, closed-set candidate ids, edit kind derived in code; transport retries separate from validation retries; small → haiku → mid only after 2 validation failures; caches keyed by repo + snapshot + code version | `llm_gap_resolution/` (`LlmGapResolver`), `shared/config/prompts/gap_workers/` |
| G assemble + verify | grounding validator (`verify: grounded/heuristic/failed` on every EDIT), scope pass (`scope: shell/layout/template/data/literal`, `shared_by`, `template_n`, per-route `head_scope`), coverage ledger reflecting failures, JSON Schema + referential-integrity validation | `site_model/site_model_builder.py` (entry), `site_model/site_model_stages/assemble_stage.py`, `site_model/site_model_assembly/`, `exploration_report_writers/` |

### Output: `context/seo/exploration/` (sharded, the execution-stage contract)

`manifest.json` (snapshot, frameworks, hosting, canonical host, lenses, coverage, cost) and
`summary.json` (≤4k tokens, ranked `issues[]` with fact refs and fix target) are the planner
input. Workers load one shard: `site.json`, `entity.json`, `routes.json`, `pages/<route_id>.json`,
`images.json`, `links.json`, `metadata.json`, `structured_data.json`, `performance.json`,
`keywords.json`; `evidence/<ev_id>.json` is lazy. JSON Schemas live in `schemas/`. An EDIT is
applied only when `verify == "grounded"`; check `scope`/`shared_by` before editing a shared
file. Contract: [`docs/site-model.md`](docs/site-model.md). The older
`context/seo/site_model/` files are still written for back-compat.

Accuracy is measured, not assumed: `scripts/score_fixtures.py` (hermetic: no model, no cache)
scores 19 golden fixture repos (`tests/fixtures/sites/`, incl. a pathname-switch SPA mirroring
the PR #8 portfolio, Remix, Gatsby, Eleventy, Express, Angular) for URL recall/precision,
head-field accuracy, heading/link/image precision+recall and edit-attribution accuracy.

```sh
PYTHONPATH=src .venv/bin/python scripts/score_fixtures.py --misses
```

## On-page SEO stage (`seo_agents.seo_optimization`)

Reads only the exploration JSON and writes proposals to `context/seo/onpage/`. Client source is
never read or edited; a human reviews and applies the approved ones.

```sh
python -m seo_agents.seo_optimization <client>/context/seo [--site-url https://www.example.com]
```

Each page gets 4 model calls (intent + keyword map on small, one page plan on mid with a cached
system prompt and an explicit fact→slot assignment, alts + anchors on small, optional
E-E-A-T/AEO advice); everything else is deterministic (accessible names, image technical issues,
social tags, canonical, robots, viewport, redirects, sitemap/robots/llms.txt, FAQ↔JSON-LD,
dedup, JSON-LD `@id` graph). A **scope gate** blocks head changes that would land in a shared
shell or layout (e.g. a Vite SPA `index.html`) behind a site-level `chg_prerender` /
`chg_per_route_head`, retargeted to the framework's per-route head location (Next metadata,
Nuxt `useSeoMeta`, `<svelte:head>`, Remix `meta`, Astro layout props, Gatsby Head, front
matter, Liquid/WordPress/server templates).

Per page: `changes` (≤15 atomic ops: `set_text | set_attr | set_json | insert_node | remove |
platform_config`, one per template pointer, with `dedup_key`, `target.scope/shared_by`,
`depends_on`, `status`), `changes_more`, `advice`, `client_inputs` (also `client_inputs.json`).
Validators: grounding against served text + data JSON only (numbers incl. spelled-out), entity
repetition cap, no synonym swaps of the client's own terms, FAQ ∩ H2 = ∅, no repeated facts.
Settings: `SEO_ONPAGE_TIER`, `SEO_ONPAGE_ATTEMPTS`,
`SEO_ONPAGE_REASONING_EFFORT`, `SEO_ONPAGE_CONCURRENCY`, `SEO_ONPAGE_MAX_PAGES`.

### Core Web Vitals and page speed (check 19 `performance`, docs/web-vitals.md)

Step 3 measures, step 5 judges. Lab data: Lighthouse 12/13 CLI (median of `SEO_LIGHTHOUSE_RUNS` per device) on one
representative page per template, or PageSpeed Insights; field data: the CrUX API (real-user p75, 28 days, per device)
for the public production URL (`CRUX_API_KEY`, `SEO_WEB_VITALS_FIELD_ORIGIN`), plus a browser probe on every rendered
page (LCP element, layout-shift sources, long animation frames, safe synthetic clicks). Findings state their data kind
(field-url / field-origin / lab / browser probe), list root causes (LCP phases and discovery, CLS culprits,
interaction phases), check budgets (`SEO_WEB_VITALS_BUDGETS`) and compare with the previous run through
`context/seo/exploration/performance_history.json`, which is how an applied fix is validated.
INP comes only from field data. `SEO_LIGHTHOUSE` (`utils/config.py`, default `auto`): `0` skips Lighthouse, `npx` uses
`npx lighthouse`; an empty override (`SEO_LIGHTHOUSE=`) also turns it off.

### Competitor research and new articles (`seo_optimization/new_article_generation/`)

The only on-page step that reads the web (never the client source):

1. **competitors** (before the checks): for every page, fetch the pages that rank for its keywords (keyword
   research `competitor_urls` + live SERP top results via DataForSEO, or without DataForSEO a keyless web search of
   html.duckduckgo.com, robots-allowed, `SEO_CONTENT_SEARCH=0` turns it off). robots.txt is respected,
   HTML only, cached 7 days. Extract title, H1, H2/H3 outline, word count, lists/tables/images/video/FAQ, alt
   coverage, dates, JSON-LD. Find the shared patterns (depth, formats, common sub-topics, title and URL habits,
   freshness). `page_plan` gets them as `competitors` (structure only, never competitor text); `content_quality`
   flags depth and missing formats vs the median ranking page.
2. **articles** (after `site`): `ArticleGenerationPipeline` plans `SEO_ONPAGE_ARTICLES` (default 3) new blog articles from user
   demand (researched questions, content gaps, People Also Ask, competitor sub-topics, business seed topics), then for
   each: live SERP for its primary keyword -> competitor fetch + patterns + title inspiration + dated fact passages ->
   `article-writer` (mid) -> deterministic validator with repair loop -> fact check -> Markdown + JSON-LD.

Enforced on every article (`new_article_generation/article_rules.py`, `new_article_generation/article_writer.py`; numeric limits in
`content_validation/content_policy.py` `ARTICLE_LIMITS`):

| Area | Rule |
| --- | --- |
| Intent | primary keyword + questions come from the topic pool; every question gets its own H2/H3 (or FAQ) with a direct 40-70 word answer; answer-first intro |
| Depth | body ≥ 80% of the competitor median word count (floor clamped to 900-1800), 4-12 H2s, no 12-word phrase copied from a competitor (quoted / `<em>` titles exempt) |
| Title / H1 | title 30-60 chars with the primary keyword and a CTR hook (number, current year, brackets, question, colon benefit, power word) learned from ranking titles; no other year; differs from competitor titles |
| URL | `/<blog folder>/<slug>`: 2-6 lowercase hyphenated words, no repeated word, no folder word repeat, no year, no ids, names the topic, unique |
| Visuals | at least one table, one list, one Mermaid diagram and one image (client asset or `image_brief` to create) |
| Image SEO | unique descriptive alt (5-125 chars, 3+ words, no "image of" / file names / stuffing), descriptive image file names |
| Bullets | plain items (no typed markers), 2-10 per list, 1-40 words, consistent end punctuation, no duplicates; rendered as `- ` / `1. ` |
| Facts / freshness | every number is a small count, the run year, client content, or cited `[S#]` to a source dated within 2 years whose passage contains it (past years: any dated source); `Last updated` = run date; `fact_check` verdict + review-by date |
| Internal links / tags | ≥ 3 inline links to real site pages incl. the pillar; `link_from` = existing pages that should link to the article; 3-6 tags linked to `/blog/tags/<tag>`; `articles/index.json` `site_changes` proposes the tag pages, reverse links and blog-index entries |

Outputs: `onpage/competitors/index.json`, `onpage/articles/index.json`, `articles/<slug>.md` (ready-to-publish draft),
`articles/<slug>.json` (article data, `fact_check`, `json_ld`, research). Settings: `SEO_ONPAGE_ARTICLES` (0 = off),
`SEO_CONTENT_COMPETITORS` (pages per topic, default 5), `SEO_CONTENT_FETCH` (0 = no network),
`SEO_CONTENT_CACHE_DIR`, `SEO_CONTENT_CACHE_TTL_DAYS`, `SEO_ARTICLE_MAX_TOKENS`.

Apply step (explicit, after review): `python -m seo_agents.seo_optimization.new_article_generation.article_publisher context/seo/onpage/articles
<app>` copies every `done` + fact-check `pass` article into a static-Markdown blog (`public/blog/<slug>.md`,
`<slug>.ld.json`, `blog.json` entry with `description`, `tags`, `linkFrom`) and draws an SVG illustration for any image
the app does not have yet. The app renders tag pages and "related articles" links from `blog.json`.

## Keyword research stage (`seo_agents.keyword_research`)

Runs between the exploration and the on-page stage. Reads only the exploration JSON, finds keywords per page with
real third-party data, judges each one, maps them site-wide and writes `context/seo/keywords/`. The LLM proposes
keywords and hypotheses only; volumes, difficulty, SERP and trends come from providers, and Jev (TypeSafe) answers
atomic judgments that code turns into accept / reject / review.

```sh
python -m seo_agents.keyword_research <client>/context/seo [--country US --location-code 2840 --language en] \
    [--competitor rival.com ...] [--pages ID|URL ...] [--max-iterations N] [--out DIR] [--site-url URL]
```

In `seo-agents local` it runs right after the exploration (the `keywords` step) and writes `context/seo/keywords/`;
a failure is recorded and the run continues. Without keyword data credentials it runs degraded (see Providers).

```
START -> load -> business_profile -> competitor_discovery -> research_loop -> map -> write -> END
                                                                  |
          per page, in parallel (SEO_KEYWORD_CONCURRENCY), a compiled LangGraph subgraph:
          START -> generate -> expand -> enrich -> judge --should_continue--> generate
                                                         \--> finish -> END   (quota met | max iterations | nothing new)
```

| Node | What happens |
| --- | --- |
| load | `PageBriefSelector` (reuses `ExplorationReportsLoader` + `PageContextBuilder`) -> one `PageBrief` per real page, own domain, market + targets, available providers |
| business_profile | generator profiles the business once (brand, offering, audience, competitors); `--competitor` domains merged in |
| competitor_discovery | seed queries (title, H1, exploration terms, seed topics) -> competitor URLs from the SERP -> **reverse research**: keywords each competitor URL ranks for; Search Console queries the page already gets; the most relevant are enriched up front |
| generate | needs = targets − accepted per slot; the generator gets the needs, competitor keywords + metrics, accepted keywords (this page and every other page, against cannibalization) and the rejected ones with their codes and reasons |
| expand | provider related keywords on last iteration's accepts (or the seeds) and questions (autocomplete / People-Also-Ask) while questions are needed; they join a per-page pool with the competitor/GSC keywords, and the most relevant fill the batch |
| enrich | volume, difficulty, CPC/bids, intent, SERP snapshot, GSC, content alignment; Google Trends compared in groups of 5 (direction, seasonality, regions) |
| judge | hard gates -> Jev judgments -> decision table -> composite score -> quota fill; a judge failure is `review` + `judge_error`, never a silent "no" |
| map | `KeywordToPageAssigner`: same keyword / token overlap / shared SERP URLs across pages -> `judge.same_intent`; the page with the best `composite_score × content_alignment` keeps it, the other gets `REJECT cannibalization` naming the winner; one primary per page; topic clusters (pillar = broadest primary head in a shared-token group) |
| write | `KeywordReportWriter` |

Targets per page (`contracts.ResearchTargets`): 1 primary, 4 secondary, 3 questions (AEO), 2 conversational (GEO),
0 short-tail for now (long tail first), max 4 iterations, 25 candidates per iteration.

**Data sources**: DataForSEO (volume, keyword difficulty, SERP + features + People-Also-Ask, related and
competitor-ranked keywords), Google Ads Keyword Planner (Ads volume, bids, ideas), Google Search Console (existing
impressions / position), Google Trends (interest over time, regions), autocomplete (questions). Every metric carries
provenance; a metric a provider did not return is unknown (an empty cell), never 0. With no provider configured the
stage still runs, flags a **DEGRADED** banner in the log and `summary.md`, and every keyword that needs data becomes
`review`. Without `TYPESAFE_API_KEY` the judge runs heuristic-only (gate-passing keywords become `review`).

**Output** `context/seo/keywords/`:

- `keyword_research.csv` — every candidate ever generated or expanded, one row each (accepted, rejected, review and
  `unevaluated` pool leftovers). Columns: `page_id, page_url, keyword, kind, tail, source, competitor_url, iteration,
  hypothesized_intent, judged_user_intent, serp_intent, journey_stage, search_volume, search_volume_ads,
  keyword_difficulty, cpc, bid_low, bid_high, ads_competition, ads_competition_level, provider_intent,
  trend_direction, seasonal_peak_months, top_regions, serp_features, people_also_ask, click_opportunity,
  serp_authority_share, gsc_impressions, gsc_position, content_alignment, factor_<name>…, composite_score, decision,
  final_status, mapped_page_url, rejection_codes, rejection_reasons, filter_stage (gate | jev | quota | mapping |
  not_evaluated), providers, retrieved_at, market, rationale`. Lists are `;`-joined; `rejection_reasons` explains how
  and why a keyword was not used.
- `keyword_map.json` — `{schema: "keyword-research/1", market, business, generated_at, filters, pages: {page_id:
  PageKeywordPlan}}`; each plan has `primary, secondary, questions, conversational, short_tail, intent,
  journey_stage, cluster {role, pillar_url, related_urls}, competitor_urls, content_gaps, iterations, status
  (complete | partial | failed)`.
- `pages/<page_id>.json` — brief, plan, competitor URLs, cannibalization moves and every record with full evidence
  and verdict (audit); `jev/` holds the logged Jev request payloads.
- `summary.json` / `summary.md` — counts per decision, rejection code and filter stage, complete vs partial pages,
  providers, Jev mode, generator failures, cost estimates when the components report them.

**How on-page uses it**: `keyword_map.json` is the keyword contract for `seo_agents.seo_optimization`: for page `page_id` it
should use `primary` for the title / H1 / description, work `secondary` into headings and copy, answer `questions` as
FAQ / direct answers (AEO), cover `conversational` prompts in the direct answer (GEO), match `intent` /
`journey_stage`, link cluster pages to `cluster.pillar_url` (and the pillar to `related_urls`), and treat
`content_gaps` as sections to consider. Pages with `status: partial` have fewer keywords than targeted;
`review` rows in the CSV need a human decision before they are used.

Settings: `SEO_KEYWORD_COUNTRY`, `SEO_KEYWORD_LOCATION_CODE`, `SEO_KEYWORD_LANGUAGE`, `SEO_KEYWORD_MAX_ITERATIONS`,
`SEO_KEYWORD_CONCURRENCY`, `SEO_KEYWORD_MAX_PAGES`, `SEO_KEYWORD_TIER`, `SEO_KEYWORD_REASONING_EFFORT`,
`SEO_KEYWORD_CACHE*`, `SEO_KEYWORD_AUTOCOMPLETE*`, `SEO_KEYWORD_ENRICH_SERP`, `SEO_KEYWORD_MAX_SPEND`,
`SEO_KEYWORD_COMPETITOR_*`, `SEO_KEYWORD_SAME_INTENT`, `KEYWORD_SITE_AUTHORITY` (values in `utils/config.py`).
Provider credentials (`DATAFORSEO_*`, `GOOGLE_ADS_*`, `GSC_*`, `TYPESAFE_API_KEY`) go in `.env`.

## Model tiers

`small` (`OPENROUTER_SMALL_MODEL`), `haiku` (`OPENROUTER_HAIKU_MODEL`), `mid`
(`OPENROUTER_MID_MODEL`), `large` (`OPENROUTER_LARGE_MODEL`, offline only with
`SEO_ALLOW_LARGE`). Skills choose a tier through `tier:` frontmatter; per-tier reasoning via
`OPENROUTER_<TIER>_REASONING_EFFORT` (escalations always reason at least `low`). Anthropic
models get `cache_control` on static system blocks; cost accounting uses provider cache
read/write multipliers.

## Repository context (`repo_context.json`)

The deterministic skill runners (`codebase_exploration_workflow.run_seo_signal_collectors()`, profiles in
[`shared/config/signal_profiles/profiles/`](src/seo_agents/shared/config/signal_profiles/profiles)) still write
`context/seo/repo_context.json`: per-concern signals (sitemap/robots, canonicals/redirects,
rendering, client diagnostics, state, Core Web Vitals causes, security headers,
structured data, mobile, i18n, shareability, brand/entity, local business, AI-search
readiness) with precision labels, truncation flags and file references + content hashes
(no file copies by default). Its summaries also feed `site.json`.

## Local checks

```sh
uv run pytest -q
PYTHONPATH=src python scripts/benchmark_exploration.py
```

See [the implementation review](docs/exploration-improvements.md) for the
current-state map, suggestion decisions, benchmark evidence and remaining gaps.

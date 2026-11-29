# Architecture overview

`seo_agents` analyses a website repository the user already has checked out, on this machine, and writes JSON and
Markdown reports with proposed changes. It never clones or pushes. It never edits the client's source code during a
run: every change is a proposal, and `seo-agents fix` applies the approved ones on a new `seo/enhancement-*` branch
without committing.

What one `seo-agents local <path>` run produces (all under `<client>/context/seo/`, override with `--out` or
`SEO_OUTPUT_DIR`; the full table is in the [README](../../README.md#commands)):

| Folder / file | Written by (package) | Contents |
| --- | --- | --- |
| `repo_context.json`, `site_model/`, `exploration/` | `codebase_exploration` (explore) | Edit-ready model of the site: pages, head tags, links, media, measurements, and where each value lives in the source |
| `keywords/` | `keyword_research` (keywords) | `keyword_research.csv`, `keyword_map.json` (keyword plan per page), audit files |
| `onpage/` | `seo_optimization` (onpage) | Per-page change proposals (on-page + technical), site-wide changes, competitor research, new article drafts |
| `offpage/` | `off_page_seo` (offpage, opt-in) | Link opportunities, outreach drafts, ledger |
| `tasks/`, `answers/` | harness model provider | Model tasks for the host agent and its answers |
| `runs/<ts>-<run_id>/` | `agent_observability`, `agent_evaluation` (evaluate) | Run log `agent_run_log.jsonl` and `evaluation/` |
| `manifest.json`, `summary.md` | `seo_pipeline/run_manifest.py` | The last run: status, stages, providers, errors |

The repository snapshot skips `context/seo/`, so a second run never reads its own reports. See
[observability-and-evals.md](../observability-and-evals.md) for the run log and evaluations.

Related docs: [execution-flow.md](execution-flow.md), [dependency-rules.md](dependency-rules.md),
[ADRs](../decisions/), output contract [`docs/site-model.md`](../site-model.md), run log and evaluations
[`docs/observability-and-evals.md`](../observability-and-evals.md).

## Package layout

Top-level folders follow the pipeline. The full annotated tree is in the [README](../../README.md#architecture-at-a-glance);
every package `__init__.py` lists its own files in reading order.

```
src/seo_agents/
  main.py                      CLI `seo-agents local | fix | doctor | tasks` (composition root, exit codes)
  seo_pipeline/                the local pipeline: prepare -> install -> explore -> keywords -> onpage -> offpage -> evaluate,
                               state, stage workflow factory, LocalCheckout, dependency installer, harness status, run manifest
  codebase_exploration/        explore: SEO signal collectors, source analysis (incl. source_text_scanning/ cursor + scanner classes), live measurement, site model, report writers
  exploration_report_reader/   read side of context/seo/ for keywords and onpage (loader, per-page context, head recipes, hosting)
  keyword_research/            keywords: data collection, candidate generation, evaluation, page assignment, report output
  seo_optimization/            onpage: check framework, on-page / technical / QA checks, change proposals, new articles
  off_page_seo/                offpage (opt-in): link opportunities, credibility + spam risk, approval-gated outreach, ledger, live link checks, measurement
  seo_reporting/               the speed report under context/seo/performance/
  seo_fix/                     `seo-agents fix`: apply approved changes on a new branch, fix ledger and backups (never commits)
  agent_evaluation/            evaluate: read the run log + reports back, run the evaluators (deterministic and LLM judge),
                               write the evaluation report, publish scores to Langfuse
  agent_observability/         start / end the logging of one run: run folder, sinks, tool-call instrumentation
  external_service_clients/    adapters: llm_providers/ (harness, claude_cli, codex_cli, openrouter), openrouter_llm/,
                               keyword_data_apis/, typesafe_jev/, web_performance_apis/, off_page_data_apis/,
                               langfuse_tracing/ (trace sink + score publisher)
  shared/command_runner/       CommandRunner + LocalShellCommandRunner (timeouts, process-group kill, output cap, safe env)
  shared/config/               model per agent, tool registry, prompts/, signal_profiles/, head-tag recipes
  shared/errors/               exceptions.py, exit_codes.py, error_reporting.py (describe_error, log_failure, attempt, ...)
  shared/precondition_verifiers/  environment_verifier.py, input_verifier.py
  shared/workflow_support/     output_layout.py (OutputLayout), step_logger.py (terminal lines), langgraph_state_reducers.py,
                               ordered_rule_chain.py (first_matching_rule), utc_timestamp.py, json_file_cache.py (JsonFileCache),
                               url_host_names.py (host_without_www)
  shared/observability/        the structured run log: AgentRunEvent (the contract), AgentRunLogger, sinks, SecretRedactor,
                               PayloadSummarizer, logged_workflow_node()
  shared/exploration_contract/ the exploration data contract both sides of context/seo/ import: page_field_record.py (the
                               page FIELD RECORD {value, method, edit, confidence}, edit kinds, shard FACT translation),
                               exploration_signals.py (ExplorationSignals, SiteSignalSummary, collector names)
  utils/                       settings, the bottom layer every package reads (imports nothing from seo_agents):
                               config.py (every non-credential setting with its value + readers setting_text /
                               setting_int / setting_flag ...), env_config.py (the credentials and the .env loading:
                               the agent's own .env, then ~/.config/seo-agents/.env, never the client's),
                               provider_status.py (the `seo-agents doctor` table)
```

### Settings and credentials

Only credentials (API keys, tokens, passwords, the account ids that go with them) belong in `.env`; `.env.example`
lists them and `utils/env_config.py` reads them, one accessor per credential (`openrouter_api_key()`, ...), always
at call time. Every other setting (model names, base URLs, limits, worker counts,
caches, switches) is a constant in `utils/config.py` named like its environment variable (`SEO_MAX_PAGES = 200`);
setting an environment variable of the same name overrides it for one run (tests, a quick experiment). Switches
share one vocabulary: on = `1/true/yes/on`, off = `0/false/no/off`, blank = default, anything else is an error naming
the variable. Code reads settings through the readers in `utils/config.py`, never `os.getenv`
(`tests/test_layer_responsibilities.py` enforces it).

### Factories (how objects are chosen)

| Factory | Key | Builds | File |
| --- | --- | --- | --- |
| `SeoStageWorkflowFactory` | one method per step | local checkout, installer, the four stage workflows, evaluation workflow | `seo_pipeline/seo_stage_workflow_factory.py` |
| `OffPageComponentFactory` | one method per component | page client, web search, backlinks, Hunter, GSC, GA4, outreach writer, settings | `off_page_seo/off_page_component_factory.py` |
| `OpportunityDiscoveryStrategyFactory` | strategy `name` | 9 off-page discovery strategies in run order | `off_page_seo/opportunity_discovery/opportunity_discovery_strategy_factory.py` |
| `SeoSignalCollectorFactory` | collector `name` | 17 collectors in run order, grouped by SEO area | `codebase_exploration/seo_signal_collectors/seo_signal_collector_factory.py` |
| `SeoCheckFactory` | check `name` / category | 21 checks in run order (on-page, technical, QA) | `seo_optimization/seo_check_framework/seo_check_factory.py` |
| `KeywordResearchComponentFactory` | component | toolkit, generator, judge | `keyword_research/keyword_research_component_factory.py` |
| `KeywordDataProviderFactory` | provider | DataForSEO, Google Ads, GSC, autocomplete, Trends clients | `keyword_research/keyword_data_collection/keyword_data_provider_factory.py` |
| `KeywordEnrichmentStrategyFactory` | provider client | DataForSEO / Google Ads / Search Console enrichment strategies in run order | `keyword_research/keyword_data_collection/keyword_enrichment_strategy_factory.py` |
| `SeoOptimizationNodeFactory` | graph order | load, competitors, one `SeoCheckNode` per check, site, articles, write | `seo_optimization/seo_optimization_workflow.py` |
| `ChatModelFactory` | model tier | OpenRouter chat models (each with a usage tracker and a `ModelCallEventRecorder`) | `external_service_clients/openrouter_llm/chat_model_factory.py` |
| `EvaluatorFactory` | evaluator `name` | every evaluator in run order: log evaluators, report evaluators, LLM-judge evaluators (`SEO_EVAL_ONLY` filters) | `agent_evaluation/evaluation_framework/evaluator_factory.py` |
| `LangfuseTraceSinkFactory` / `LangfuseClientFactory` | Langfuse settings | the Langfuse sink of one run, or `None` when Langfuse is not configured or not reachable | `external_service_clients/langfuse_tracing/` |

### Verification, errors and implementation

Functions that do the work call a verifier first and then only execute; they do not format errors themselves.
Historical audit: [soc-verification-errors.md](../refactoring/soc-verification-errors.md) (pre-rename paths).

- A verifier (`shared/precondition_verifiers/`) returns quietly (or returns the verified value) or raises a
  `shared/errors/` exception. Each exception subclasses the built-in one raised before (`ValueError` or
  `RuntimeError`), so messages and handlers are unchanged.
- CLI boundaries turn errors into exit codes: `exit_on_error(...)` gives `SystemExit(message)` (exit 1),
  `reject_input(...)` logs and returns `EXIT_INVALID_INPUT` (2).
- Optional work records failures and continues: `attempt(...)` (provider calls), `log_failure(...)` (orchestrator
  keywords / onpage / offpage / evaluate). Messages always have the shape `'<label>: <ExceptionType>: <message>'` (`describe_error`).
- Domain rules stay in their feature: report contracts (`codebase_exploration`), LLM answer validators
  (`seo_optimization/content_validation`, `llm_gap_resolution`), keyword gates (`keyword_research/keyword_evaluation`).
  Adapter-specific errors (`ProviderError`, `JevError`, `ModelCallError`) stay next to their adapter.

## Layers

Arrows point from the importer to what it imports. Stages only import upstream stages; data flows between them only
through files in `context/seo/`. See [dependency-rules.md](dependency-rules.md); `tests/test_import_boundaries.py`
enforces it.

```mermaid
flowchart TD
    main["main.py (CLI)"] --> pipeline["seo_pipeline"]
    main --> fix["seo_fix"]
    main --> observability["agent_observability"]
    pipeline --> explore["codebase_exploration (explore)"]
    pipeline --> kw["keyword_research (keywords)"]
    pipeline --> opt["seo_optimization (onpage)"]
    pipeline --> off["off_page_seo (offpage)"]
    pipeline -- "evaluate" --> evaluation["agent_evaluation"]
    observability --> clients
    evaluation --> reader
    evaluation --> clients
    evaluation --> shared
    kw --> reader["exploration_report_reader"]
    opt --> reader
    opt --> kw
    explore --> clients["external_service_clients"]
    kw --> clients
    opt --> clients
    clients --> shared["shared (command_runner, config, errors, precondition_verifiers, workflow_support, observability)"]
    shared --> utils["utils (config.py settings, env_config.py credentials, provider_status.py)"]
    explore --> shared
    kw --> shared
    opt --> shared
    reader --> shared
```

`seo_optimization` imports `keyword_research` only in new-article research (SERP lookups, the `Market` contract).
`seo_pipeline` imports `codebase_exploration` for the `install` step's dependency installer. Every shell command runs
through `shared/command_runner/LocalShellCommandRunner`.

## Where each SEO capability lives

Paths are relative to `src/seo_agents/`. Exploration collectors gather evidence; step-5 checks turn it into proposals.

### On-page (content) checks: `seo_optimization/on_page_seo_checks/`

| Capability | File | Model? |
| --- | --- | --- |
| Search intent, primary query, journey stage | `search_intent_check.py` | yes (small) |
| Keyword placement, stuffing, alignment gaps | `keyword_placement_check.py` | no |
| Page plan: new title, meta description, H1, outline, FAQ | `page_plan_check.py` | yes (mid) |
| Current title / meta description hygiene | `head_hygiene_check.py` | no |
| Heading outline (one H1, no skipped levels) | `heading_structure_check.py` | no |
| Content quality (thin, near-duplicate, readability, placeholder copy) | `content_quality_check.py` | no |
| Image alt text, generic anchors, contextual internal links | `image_alt_and_internal_links_check.py` | yes (small) |
| Accessible link names, JS-only and broken links | `link_accessibility_check.py` | no |
| E-E-A-T, AEO/GEO advice | `eeat_advice_check.py` | yes (small, optional) |
| Open Graph / X card tags | `social_meta_check.py` | no |

### Technical checks: `seo_optimization/technical_seo_checks/`

| Capability | File |
| --- | --- |
| Canonical, robots meta, lang, viewport, host redirect, soft 404, slug | `page_technical_basics_check.py` |
| Indexability edge cases (X-Robots-Tag, canonical conflicts, robots.txt, redirect chains) | `indexability_check.py` |
| Crawlability: robots.txt rules, sitemap coverage, crawl errors, 404, pagination | `crawlability_check.py` |
| hreflang and `<html lang>` validity | `hreflang_i18n_check.py` |
| HTTPS, HSTS, security headers, mixed content | `security_check.py` |
| Core Web Vitals per device (field > lab), root causes, budgets, regressions, compression, caching | `performance_check.py` + `web_vitals_diagnosis.py` (see docs/web-vitals.md) |
| Structured data (JSON-LD `@id` graph) | `structured_data_check.py` + `seo_optimization/json_ld_structured_data/` |
| Link hygiene (nofollow, noopener, redirected/insecure hrefs, orphans, depth) | `link_hygiene_check.py` |
| Image technical (width/height, lazy-loading, weight, format) | `media_technical_check.py` |

All technical checks are deterministic. The framework lives in `seo_optimization/seo_check_framework/`: `base_seo_check.py`
(`BaseSeoCheck`, `check_result()`), `page_context.py` (`PageContext`: one page's facts + the earlier check results for
it, and the questions checks ask: target keywords, brand, page type, headers, site-wide items, where a head tag goes),
`seo_check_factory.py` (`SeoCheckFactory`, run order; each check's `depends_on` gates it per page). Quality assurance
(`seo_optimization/quality_assurance_checks/`): `fact_check_freshness_check.py` (claim verification and freshness of
the proposals; it returns verdicts, never edits another check's result) and `qa_consolidation_check.py` (always last).
The life of a change proposal (first status, fact-check verdicts, scope gate, dedup, default view, checklist, cross-page
duplicates) is one module: `change_proposals/page_change_proposals.py` (`PageChangeProposals`), the only place a
proposal's `status` changes; what each change field means is the table in `change_proposals/change_field_meanings.py`.

### Other capabilities

| Capability | Location |
| --- | --- |
| Repository exploration (17 deterministic collectors) | `codebase_exploration/seo_signal_collectors/{site_inventory,on_page_seo,technical_seo,off_page_seo}_signals/`, order in `seo_signal_collector_factory.py` (`SeoSignalCollectorFactory`) |
| Site model (URL manifest, rendering, attribution, gap workers) | `codebase_exploration/site_model/`, `codebase_exploration/llm_gap_resolution/` |
| Runtime measurement (serve, render, browser Web Vitals probe, Lighthouse/PageSpeed, CrUX, link checks) | `codebase_exploration/live_site_measurement/` |
| Keyword generation (LLM ideas, business profile) | `keyword_research/keyword_candidate_generation/` |
| Keyword evidence (provider calls, computed metrics) | `keyword_research/keyword_data_collection/` (`KeywordDataAggregator`, `derived_keyword_metrics.py`) |
| Keyword judging (gates, Jev questions, scoring) | `keyword_research/keyword_evaluation/` |
| Keyword mapping (cannibalization, clusters) and output | `keyword_research/keyword_page_assignment/`, `keyword_research/keyword_report_output/` |
| Competitor content research (fetch, extract, patterns) | `seo_optimization/new_article_generation/competitor_*.py`, `serp_source.py`, `duckduckgo_web_search.py`, `html_content_extractor.py` |
| New article planning, writing, fact check, publishing | `seo_optimization/new_article_generation/article_*.py`, `article_generation_pipeline.py` (`ArticleGenerationPipeline`) |
| Site-level changes (cross-page duplicates, platform changes, robots.txt / sitemap.xml / llms.txt) | `seo_optimization/change_proposals/site_wide_change_builder.py` |
| Output files | `seo_optimization/optimization_report_output/` |
| Change operations, limits and validators (incl. article limits), model calls | `seo_optimization/change_proposals/`, `seo_optimization/content_validation/`, `seo_optimization/llm_content_writer/` |

| Run log: events, logger, sinks, redaction | `shared/observability/`, switched on per run by `agent_observability/` |
| Langfuse trace and scores (self-hosted, optional) | `external_service_clients/langfuse_tracing/` |
| Evaluations of a run (evaluate): 15 log evaluators, 13 report evaluators, 8 LLM-judge evaluators, improvement advisor | `agent_evaluation/` ([README](../../src/seo_agents/agent_evaluation/README.md), [guide](../observability-and-evals.md)) |
| Off-page SEO (offpage): discovery, credibility + spam risk, outreach drafts, ledger, live link verification, measurement | `off_page_seo/` ([README](../../src/seo_agents/off_page_seo/README.md)), clients in `external_service_clients/off_page_data_apis/` |

### Not covered

Off-page SEO never acts on its own: it prepares outreach and records human actions; nothing is sent, submitted or
posted without `approve` + `send --confirm`. It has no complete backlink inventory (Search Console's Links report has
no API; third-party backlink data needs a DataForSEO Backlinks subscription).
Competitor content research is the only competitor feature: it reads the pages that rank for a page's keywords
to compare structure and depth. `KEYWORD_SITE_AUTHORITY` is a manual setting, not measured data.

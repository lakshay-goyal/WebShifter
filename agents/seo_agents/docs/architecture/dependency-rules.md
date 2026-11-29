# Dependency rules

Which package may import which, how collaborators are injected, and where external services live.
Paths are relative to `src/seo_agents/`. `tests/test_import_boundaries.py` enforces the rules marked (enforced).

## Layers (bottom to top)

| Layer | Package | May import | Must not import (enforced) |
| --- | --- | --- | --- |
| settings | `utils` | standard library, python-dotenv | anything else in `seo_agents` (every other layer may import it) |
| shared | `shared/workflow_support` | standard library / third party | anything else in `seo_agents` |
| shared | `shared/errors` | `shared/workflow_support` | stages, clients, `shared/config`, `shared/precondition_verifiers` |
| shared | `shared/precondition_verifiers` | `shared/errors`, `shared/workflow_support` | stages, clients, `shared/config` |
| shared | `shared/observability` | `shared/errors`, `shared/workflow_support` | stages, clients, `shared/config`, `shared/precondition_verifiers` |
| shared | `shared/config` | other `shared/` layers | stages, clients |
| shared | `shared/exploration_contract` | standard library only | anything else in `seo_agents` |
| adapters | `external_service_clients` | `shared/` | any stage package |
| read side | `exploration_report_reader` | `shared/` | any stage package, clients |
| explore | `codebase_exploration` | clients, `shared/` | every other stage, `seo_fix`, pipeline |
| keywords | `keyword_research` | reader, clients, `shared/` | `seo_optimization`, `codebase_exploration`, `seo_fix`, pipeline |
| onpage | `seo_optimization` | reader, `keyword_research`, clients, `shared/` | `codebase_exploration`, `off_page_seo`, `seo_fix`, pipeline |
| offpage | `off_page_seo` | reader, clients, `shared/` (+ one documented exception below) | `codebase_exploration`, `keyword_research`, `seo_optimization`, `seo_fix`, pipeline |
| run logging | `agent_observability` | clients (Langfuse sink, lazily), `shared/` | every stage, reader, `seo_fix`, pipeline, `main.py`, `agent_evaluation` |
| evaluate | `agent_evaluation` | reader, clients, `shared/` | every stage, `seo_fix`, pipeline, `main.py` (and no stage imports it) |
| fix | `seo_fix` | `shared/` | the stages, reader, pipeline |
| composition root | `seo_pipeline` | every stage (through `SeoStageWorkflowFactory`, lazily) | - |
| composition root | `main.py` | `seo_pipeline`, `seo_fix`, `agent_observability`, `external_service_clients/llm_providers` (tasks CLI), `shared/`, `utils` | stages and reader directly |

Data flows between stages only through files in `context/seo/`: explore writes them, `exploration_report_reader`
reads them for keywords, onpage and offpage (both sides build and read the page field records and the exploration signals through
`shared/exploration_contract/`, so the vocabulary of those files is declared once), and onpage and offpage also read
`context/seo/keywords/keyword_map.json` (through the reader's `ExplorationReports.keyword_map`).

Documented exception (`ALLOWED` in the test): `off_page_seo/off_page_component_factory.py` lazily imports the content
studio's keyless `DuckDuckGoWebSearch` (`seo_optimization/new_article_generation/duckduckgo_web_search.py`) instead of
duplicating it.

## Rules inside a stage (enforced)

- `codebase_exploration/source_code_analysis/` is the bottom layer: it never imports `seo_signal_collectors/`,
  `site_model/`, `live_site_measurement/`, or `exploration_report_writers/`.
- `seo_signal_collectors/` and `live_site_measurement/` never import `site_model/` or `exploration_report_writers/`; `exploration_report_writers/` never imports `seo_signal_collectors/`.
- `seo_optimization/on_page_seo_checks/` and `technical_seo_checks/` never import `new_article_generation/`.
- `seo_optimization/` building blocks (`llm_content_writer/`, `content_validation/`, `change_proposals/`,
  `json_ld_structured_data/`) never import `seo_check_framework/`, `new_article_generation/` or
  `optimization_report_output/` (and `content_validation/` never imports `llm_content_writer/`).

A check may reuse another check's pure predicates in one direction only (`page_technical_basics_check` ->
`indexability_check` robots helpers, `page_plan_check` -> `heading_structure_check.primary_h1`). robots.txt is read by
`technical_seo_checks/robots_txt_parsing.py` (one module, two parsers: crawlability diagnostics and indexability
Allow/Disallow rules). Known function-level
imports that would otherwise be cycles: `qa_consolidation_check.py` reads `CHECK_RUN_ORDER` and `fact_check_freshness_check.py`
/ `onpage_report_writer.py` read `SeoCheckFactory` inside a function, because `seo_check_factory.py` imports the check
modules. An exception to a rule would be added as a `(module, imported)` pair to `ALLOWED` in the test.

## Where external services are integrated

| Service | Module | Used by |
| --- | --- | --- |
| OpenRouter (all LLM calls) | `external_service_clients/openrouter_llm/` (`ChatModelFactory`, `get_chat_model`, tiers, prompt caching, backoff, usage/cost, `ValidatedSkillWriter` repair loop) | `LlmGapResolver`, `KeywordSkillWriter` and `ContentWriter` (both subclass `ValidatedSkillWriter`) |
| DataForSEO | `external_service_clients/keyword_data_apis/dataforseo_client.py` | `keyword_research/keyword_data_collection/keyword_data_aggregator.py`; new-article SERP lookups (`serp_source.py`) |
| Google Ads Keyword Planner | `external_service_clients/keyword_data_apis/google_ads_keyword_planner_client.py` | `KeywordDataAggregator` (built by `KeywordDataProviderFactory`) |
| Google Search Console | `external_service_clients/keyword_data_apis/google_search_console_client.py` | `KeywordDataAggregator` (built by `KeywordDataProviderFactory`) |
| Autocomplete questions | `external_service_clients/keyword_data_apis/google_autocomplete_questions_client.py` | `KeywordDataAggregator` (built by `KeywordDataProviderFactory`) |
| Google Trends | `external_service_clients/keyword_data_apis/google_trends_client.py` | `KeywordDataAggregator` (built by `KeywordDataProviderFactory`) |
| HTTP transport for providers | `external_service_clients/keyword_data_apis/cached_http_transport.py` (`HttpTransport`, `keyword_provider_cache_from_env`) | all providers |
| On-disk JSON cache | `shared/workflow_support/json_file_cache.py` (`JsonFileCache`) | `HttpTransport`, `CompetitorFetcher` |
| TypeSafe Jev | `external_service_clients/typesafe_jev/jev_decision_model_client.py` | `keyword_research/keyword_evaluation/jev_keyword_judge.py` |
| Langfuse (self-hosted, optional) | `external_service_clients/langfuse_tracing/` (`LangfuseSettings`, `LangfuseClientFactory`, `LangfuseTraceSink`, `LangfuseTraceSinkFactory`, `LangfuseScorePublisher`) | `AgentRunObservability` (trace of the run), `AgentEvaluationWorkflow` (scores) |
| OpenRouter as LLM judge | `agent_evaluation/llm_judge/llm_judge.py` (`LlmJudge`, through `ChatModelFactory` + `ValidatedSkillWriter`) | the LLM-judge evaluators, `AgentPerformanceAdvisor` |
| Shell commands (git 15 s, claude/codex 600 s, typecheck/build 900 s) | `shared/command_runner/local_shell_command_runner.py` (`LocalShellCommandRunner`: timeout, process-group kill, output cap, credential-free env by default) | `seo_pipeline/local_checkout.py` (git), `SeoStageWorkflowFactory` (installer), `seo_fix` |
| Harness / claude_cli / codex_cli model providers | `external_service_clients/llm_providers/` | `SEO_LLM_PROVIDER` selection for every model call |
| Served-site HTTP probes (canonical host, robots/sitemap, served files) | `codebase_exploration/live_site_measurement/live_site_probes.py` | site model (`probe_site`, `live_sitemap_urls`) |
| Served-site HTTP baseline (one URL per isolated worker, redirects recorded) | `codebase_exploration/live_site_measurement/http_probe.py` (`fetch_baseline`) | site model, `live_site_measurement/page_renderer.py`, `live_site_measurement/live_site_probes.py` |
| Playwright rendering | `codebase_exploration/live_site_measurement/page_renderer.py` | site model |
| Lighthouse CLI (12 / 13 reports read by `lighthouse_report_parsing.py`) | `codebase_exploration/live_site_measurement/lighthouse_audit.py` | site model (`run_lighthouse`) |
| PageSpeed Insights API (lab only) | `external_service_clients/web_performance_apis/pagespeed_insights_client.py` | `lighthouse_audit.run_psi` when the CLI is missing |
| CrUX API + CrUX History API (field data) | `external_service_clients/web_performance_apis/chrome_ux_report_client.py` | `lighthouse_audit.collect_field_data` / `collect_field_history`, `resolve_field_origin` |
| In-browser Web Vitals probe (PerformanceObserver, synthetic clicks) | `codebase_exploration/live_site_measurement/browser_web_vitals_probe.py` | `page_renderer.py` (every rendered page) |
| Competitor page fetch, DuckDuckGo HTML fallback | `seo_optimization/new_article_generation/competitor_fetcher.py`, `duckduckgo_web_search.py` | `CompetitorResearch`, `ArticleGenerationPipeline`, off-page discovery search (keyless default) |
| Public web pages for off-page (robots-aware, per-host delay, no-cache verification) | `external_service_clients/off_page_data_apis/public_web_page_client.py` | off-page discovery, inspection, `BacklinkVerifier` |
| DataForSEO Backlinks API / SERP as web search | `external_service_clients/off_page_data_apis/dataforseo_backlinks_client.py`, `dataforseo_web_search.py` | off-page competitor gap, broken competitor links, competitors |
| Hunter Domain Search | `external_service_clients/off_page_data_apis/hunter_domain_search_client.py` | `ContactRouteFinder` (role-based addresses by default) |
| GA4 Data API | `external_service_clients/off_page_data_apis/google_analytics_data_client.py` | `OffPagePerformanceReporter` (referral sessions) |
| Search Console page windows | `GoogleSearchConsoleClient.page_totals` | `OffPagePerformanceReporter` |
| SMTP (opt-in, local CLI only) | `off_page_seo/outreach_ledger/outreach_senders.py` (`SmtpOutreachSender`) | `send --smtp` after the execution gate |

Credentials come from environment variables (loaded by the CLI from the agent's own `.env`, then `~/.config/seo-agents/.env`, never the client's; importing the package loads nothing) and are read only
through `utils/env_config.py` (one accessor per credential, read at call time). Every other setting has its value in
`utils/config.py` and is read through its readers (`setting_text`, `setting_int`, `setting_float`, `setting_flag`,
`setting_flag_where_empty_means_off`); an environment variable of the same name overrides it. No module outside
`utils/` calls `os.getenv` / `os.environ.get` / `os.environ[...]` or looks a setting name up in a mapping (enforced
by `tests/test_layer_responsibilities.py`). Code that hands
the environment on as a whole (the secret redactor, the credential-free build environment, the local shell runner)
uses `os.environ` as a mapping and reads no setting from it.

## How dependencies are injected

Classes take their collaborators as constructor arguments and build the real ones (usually through a factory) only
when an argument is omitted. Tests pass fakes, so the suite runs offline.

| Class | Constructor | Default when omitted |
| --- | --- | --- |
| `SeoPipelineOrchestrator` | `(stage_workflow_factory=None)` | `SeoStageWorkflowFactory()` |
| `CodebaseExplorationWorkflow` | `(github_url, repo_path, *, ..., collector_factory=None)` | `SeoSignalCollectorFactory()` |
| `KeywordResearchWorkflow` | `(toolkit=None, generator=None, judge=None, *, targets=None, concurrency=None, component_factory=None, page_brief_selector=None, keyword_report_writer=None, site_accepted_keywords=None, verifier=None)` | `KeywordResearchComponents` (toolkit / generator / judge built lazily by `KeywordResearchComponentFactory()`); `PageBriefSelector()`, `KeywordReportWriter()`, `SiteAcceptedKeywords()`, `EnvironmentVerifier()` |
| `KeywordToPageAssigner` | `(judge=None, *, ..., primary_keyword_selector=None, page_keyword_plan_builder=None, cannibalization_resolver=None)` | `PrimaryKeywordSelector()`, `PageKeywordPlanBuilder()`, `CannibalizationResolver(judge, thresholds)` |
| `SeoOptimizationWorkflow` | `(writer=None, checks=None, research=None, studio=None, *, reports_loader=None, page_context_builder=None, site_change_builder=None, report_writer=None, node_factory_class=None)` | `ContentWriter()`, `SeoCheckFactory().create_all_in_run_order()`, `CompetitorResearch()`, `ArticleGenerationPipeline(research)`, `ExplorationReportsLoader()`, `PageContextBuilder()`, `SiteWideChangeBuilder()`, `OnpageReportWriter()`, `SeoOptimizationNodeFactory` |
| `ContentWriter` | `(model_factory=None, tier=None, attempts=None)` | OpenRouter chat model per tier |
| `CompetitorResearch` | `(fetcher=None, serp=None, ...)` | `CompetitorFetcher()`, `SerpSource()` |
| `ChatModelFactory` | `(verifier=None, usage_tracker_factory=None, model_call_event_recorder_factory=None)` | `EnvironmentVerifier()`, `UsageTracker` and `ModelCallEventRecorder` (one of each per created model) |
| `AgentRunLogger` | `(run_id=None, sinks=(), *, enabled=True, redactor=None, summarizer=None, run_dir=None)` | a new run id, `SecretRedactor()`, `PayloadSummarizer()` |
| `AgentRunObservability` | `(settings=None, trace_sink_factory=None, tool_call_instrumentor=None)` | `ObservabilitySettings.from_environment()`, the Langfuse sink factory, `ToolCallInstrumentor()` |
| `AgentEvaluationWorkflow` | `(*, settings=None, record_loader=None, evaluator_factory=None, runner=None, advisor=None, report_writer=None, score_publisher=None, run_summary_builder=None)` | `EvaluationSettings.from_environment()`, `AgentRunRecordLoader()`, `EvaluatorFactory(settings)`, `EvaluationRunner()`, `AgentPerformanceAdvisor`, `EvaluationReportWriter()`, `LangfuseScorePublisher()`, `RunSummaryBuilder()` |
| `BaseEvaluator` / `BaseLlmJudgeEvaluator` | `(settings=None)` / `(judge=None, settings=None)` | `EvaluationSettings.from_environment()`, `LlmJudge(settings)` |
| `DataForSEOClient` / `GoogleAdsKeywordPlannerClient` / `GoogleSearchConsoleClient` | `(..., verifier=None)` | `EnvironmentVerifier()` (stateless: reads os.environ at call time) |
| `JevDecisionModelClient` | `(*, api_key, ..., sdk_client=None, payload_log=None)` | TypeSafe SDK client, `PayloadLog(evidence_dir)` |
| `OffPageSeoWorkflow` | `(*, component_factory=None, strategies=None, now=..., profile_builder=None, report_writer=None, page_client=, web_search=, backlinks=, hunter=, search_console=, analytics=, llm_outreach_writer=, settings=)` | `OffPageComponentFactory()` builds each omitted component lazily; `OpportunityDiscoveryStrategyFactory`, `TargetSiteProfileBuilder()`, `OffPageReportWriter()` |

`keyword_research/keyword_research_protocols.py` defines the Protocols `ResearchToolkit`, `KeywordGenerator` and `KeywordJudge`;
any object with those methods can be injected. `shared/command_runner/command_runner.py` defines the
`CommandRunner` interface that `LocalShellCommandRunner` implements.

## Recipe: add an on-page or technical check

1. **Class.** Create `seo_optimization/on_page_seo_checks/<name>_check.py` or
   `seo_optimization/technical_seo_checks/<name>_check.py`. Subclass `BaseSeoCheck`
   (`seo_optimization/seo_check_framework/base_seo_check.py`) and set `name` (node name and result key), `skill`
   (prompt/doc folder), `seo_category`, `uses_model`, `depends_on`, and `run(self, ctx, prior, writer)` returning
   `base_seo_check.check_result(...)`. `ctx` is the page context from `exploration_report_reader`; `prior` holds
   earlier check results for that page; `PageContext.of(ctx, prior)` (`seo_check_framework/page_context.py`) joins
   them and answers the shared questions (keywords, brand, page type, headers, where a change goes). Propose changes
   with `make_change(...)`; never edit another check's result (the QA check's `PageChangeProposals` owns every status
   change after a change is made). Never read client source.
2. **Register.** Add the class to its category tuple in `seo_check_framework/seo_check_factory.py` and its `name`
   to `CHECK_RUN_ORDER` after every check in `depends_on` and before `'qa'` (QA must stay last).
3. **Prompt (model checks).** Write `shared/config/prompts/onpage/<skill>/SKILL.md`; `ContentWriter.write(skill,
   packet, validate, schema)` loads it. Deterministic checks keep a SKILL.md there as documentation.
4. **Model tier (model checks).** Add `'onpage.<skill>': AgentModelSettings(tier='small', ...)` (`shared/config/agent_model_settings.py`) to `AGENT_MODELS`
   in `shared/config/llm_model_settings.py`. Deterministic checks must have no entry.
5. **Tools.** Add `'onpage.<name>': (...)` to `AGENT_TOOLS` in `shared/config/agent_tool_registry.py`.
6. **Test.** Use a fake model (`FakeModel` in `tests/test_onpage.py`, passed via `ContentWriter(model_factory=...)`)
   and a hand-built `ctx`. `tests/test_agent_tool_registry.py` fails if step 3, 4 or 5 is missing.

The same shape adds an exploration collector: subclass `BaseSeoSignalCollector` in the right
`seo_signal_collectors/<area>_signals/` folder and register it in `SeoSignalCollectorFactory`.

Adding an evaluator (one `BaseEvaluator` subclass + one line in its package tuple + a test built with
`SyntheticRunBuilder`) is described in [observability-and-evals.md](../observability-and-evals.md#add-an-evaluator).

A new workflow node is logged by adding it with `logged_workflow_node(workflow, node_name, node, agent_key=...)` at
`add_node`; a new tool is logged as soon as it is in `TOOL_CLASSES`. `workflow_node_completion` and
`tool_registry_conformance` fail on a run where either was forgotten.

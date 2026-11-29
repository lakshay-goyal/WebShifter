# Execution flow

How one `seo-agents local <path>` run travels through the code. Paths are relative to
`src/seo_agents/`.

## 1. Command line: `main.py`

```mermaid
sequenceDiagram
    participant U as User / host agent
    participant M as main.py
    participant O as seo_pipeline/seo_pipeline_orchestrator.py<br/>SeoPipelineOrchestrator
    participant H as context/seo/tasks/ (harness provider)
    U->>M: seo-agents local <path> [--stages ...] [--llm ...] [--out DIR] [--site-url] [--render] [--build] [--json]
    M->>M: load the agent's .env, then ~/.config/seo-agents/.env (never the client's); verify input (exit 2 on error)
    M->>M: --build: print a notice (client scripts run on this machine, no sandbox)
    M->>O: AgentRunObservability().observed_run('seo-agents local') -> run the graph
    O->>O: prepare: LocalCheckout resolves the path, reads git commit / branch / dirty (nothing cloned)
    O->>O: install (only with --build) -> explore -> keywords -> onpage -> offpage (opt-in) -> evaluate
    O-->>H: harness provider: write task files; next_stage() returns END while any are pending
    O->>O: run_manifest.write_run_manifest(): context/seo/manifest.json + summary.md
    O-->>M: manifest
    M-->>U: manifest JSON on stdout; exit 0, or 3 when tasks are pending (answer them and rerun)
```

Every shell command (git 15 s, claude/codex 600 s, typecheck/build 900 s) goes through
`shared/command_runner/LocalShellCommandRunner`: timeout, process-group kill, output cap and a credential-free
environment by default. Reports go to `<client>/context/seo/` (`OutputLayout`; `--out` or `SEO_OUTPUT_DIR` override it),
and the repository snapshot skips that folder so a second run never reads its own reports.

## 2. The pipeline: `seo_pipeline/seo_pipeline_orchestrator.py`

`SeoPipelineOrchestrator` is a LangGraph over `SeoPipelineState` (`seo_pipeline/seo_pipeline_state.py`). Each step method
asks `SeoStageWorkflowFactory` (`seo_pipeline/seo_stage_workflow_factory.py`) for the one object it runs. `--stages`
picks the steps after `prepare` (default `explore,keywords,onpage,evaluate`):

```mermaid
flowchart LR
    S((START)) --> prepare["prepare<br/>LocalCheckout"]
    prepare --> install["install<br/>RepositoryDependencyInstaller<br/>(only --build)"]
    install --> explore["explore<br/>CodebaseExplorationWorkflow"]
    explore --> kw["keywords<br/>KeywordResearchWorkflow"]
    kw --> op["onpage (on-page + technical)<br/>SeoOptimizationWorkflow"]
    op --> off["offpage (opt-in)<br/>OffPageSeoWorkflow"]
    off --> evaluate["evaluate<br/>AgentEvaluationWorkflow"]
    evaluate --> E((END))
    E --> manifest["manifest.json + summary.md<br/>run_manifest.py"]
```

`prepare` always runs; every later edge goes through `next_stage()`, which returns the next requested stage, or END
as soon as the harness model provider has pending tasks. keywords, onpage, offpage and evaluate catch exceptions,
record them in `state.errors`, and the run continues. Every step runs inside `logged_pipeline_step(...)`, which opens a
`pipeline_step` span in the run log around it. Off-page runs after on-page: it works on other people's websites
(prospects, publishers, live links), reads the keyword business profile, and keeps its own ledger. Keyword research runs before on-page because the on-page
`keyword_plan` check (`KeywordPlacementCheck`) reads `context/seo/keywords/keyword_map.json`.

## 3. Each workflow's LangGraph nodes

### explore: `codebase_exploration/codebase_exploration_workflow.py` (`CodebaseExplorationWorkflow`)

```
capture_snapshot -> 17 SEO signal collectors from SeoSignalCollectorFactory (code_exploration ... ai_search_readiness)
  -> write_repo_context -> build_site_model -> finish
```

`build_site_model` runs its own map-reduce graph (`codebase_exploration/site_model/site_model_workflow.py`; one class
per stage in `site_model/site_model_stages/`; `SiteModelWorkflow` declares every node and edge):
acquire -> build_serve -> url_manifest -> measure_page (one `Send` per URL, crawl waves) -> attribute ->
gap_worker (one `Send` per task, `LlmGapResolver`, the only model calls) -> assemble. The collectors never call a model.
The collectors' results reach the site model as `ExplorationSignals` (`shared/exploration_contract/exploration_signals.py`):
`acquire` starts from the route collector's routes (it discovers routes itself only when none were handed over, e.g.
`explore_site` run on its own) and `assemble` summarises the signals into site.json `deterministic_signals`, which the
later stages read back through `SiteSignalSummary`. Every page value is written as a field record
(`shared/exploration_contract/page_field_record.py`). Details: `codebase_exploration/README.md`.

### keywords: `keyword_research/keyword_research_workflow.py` (`KeywordResearchWorkflow`)

```
load -> business_profile -> competitor_discovery -> research_loop -> map -> write
research_loop: pages in parallel, each runs a compiled subgraph:
  generate -> expand -> enrich -> judge --should_continue--> generate | finish
```

`load` uses `PageBriefSelector` (`page_brief_selector.py`, built on `exploration_report_reader`). `generate` calls the LLM generator,
`expand`/`enrich` call the `ResearchToolkit` (`KeywordDataAggregator` over the provider clients), `judge` calls the Jev-backed `KeywordJudge`.
`build_graph()` and `build_page_loop()` of `KeywordResearchWorkflow` wire both graphs: each node name next to the node
and the collaborators it receives. Nodes with their own logic are one class per module in
`keyword_research/keyword_research_nodes/` (`LoadPageBriefsNode`, `BusinessProfileNode`, `CompetitorDiscoveryNode`,
`ResearchLoopNode`; page loop `GenerateKeywordCandidatesNode`, `ExpandKeywordCandidatesNode`, `EnrichKeywordMetricsNode`,
`JudgeKeywordCandidatesNode`, `FinishPageLoopNode`) and receive `KeywordResearchComponents` (lazy toolkit / generator /
judge), not the workflow. `map` and `write` are workflow methods: `map_keywords_to_pages()` runs `KeywordToPageAssigner`
(`CannibalizationResolver`, `PrimaryKeywordSelector`, `PageKeywordPlanBuilder`), `write_keyword_reports()` runs
`KeywordReportWriter`.

### onpage: `seo_optimization/seo_optimization_workflow.py` (`SeoOptimizationWorkflow`)

```
load -> competitors -> 21 checks in SeoCheckFactory CHECK_RUN_ORDER (10 on-page, 9 technical, fact_check, qa) -> site -> articles -> write
```

The nodes are built in graph order by `SeoOptimizationNodeFactory` (same module) from the collaborators the workflow
constructor received.

- `load`: `ExplorationReportsLoader` + `PageContextBuilder` (`exploration_report_reader/`), one context per selected page (`SEO_ONPAGE_MAX_PAGES`).
- `competitors`: `CompetitorResearch` fetches pages ranking for each page's keywords.
- each check is a `SeoCheckNode`: runs the check for every page in a thread pool (`SEO_ONPAGE_CONCURRENCY`);
  a page whose `depends_on` checks did not finish is `skipped`; an exception marks only that page/check `failed`.
- `qa`: `QaConsolidationCheck` dedups across all checks. `site`: `SiteWideChangeBuilder`.
- `articles`: `ArticleGenerationPipeline` (`SEO_ONPAGE_ARTICLES`, 0 = off). `write`: `OnpageReportWriter` -> `context/seo/onpage/`.

### offpage: `off_page_seo/off_page_seo_workflow.py` (`OffPageSeoWorkflow`)

```
load -> competitors -> discover (9 strategies) -> deduplicate -> evaluate -> prioritize -> outreach -> ledger -> monitor -> measure -> write
```

Each node is one step method of `OffPageSeoWorkflow` (`load_target_site` ... `write_reports`), paired with its node name
in `steps_in_graph_order()`; components (page client, search, backlink provider, Hunter, GSC, GA4, model writer,
settings) are injected or built by `OffPageComponentFactory`. Output: `context/seo/offpage/`
(including `ledger.json`). Nothing is sent: approval and sending are CLI subcommands. Details:
[`off_page_seo/README.md`](../../src/seo_agents/off_page_seo/README.md).

### evaluate

`agent_evaluation/agent_evaluation_workflow.py` (`AgentEvaluationWorkflow`) evaluates the run that just happened:

```
load (AgentRunRecordLoader: run log + context/seo/ + pipeline state -> AgentRunRecord)
  -> evaluate (EvaluatorFactory + EvaluationRunner: log evaluators, report evaluators, LLM-judge evaluators)
  -> advise (AgentPerformanceAdvisor) -> write (<run folder>/evaluation/evaluation_report.{json,md})
  -> publish scores (LangfuseScorePublisher)
```

The evaluation report stays in the run folder, outside the client's reports. `SEO_EVALS=0` skips it,
`SEO_EVAL_LLM_JUDGE=0` keeps only the deterministic evaluators, and with `SEO_OBSERVABILITY=0` there is no run log
and the step says so. Details: [observability-and-evals.md](../observability-and-evals.md).

## 4. Running one stage alone

Each stage has a `__main__` and reads or writes plain folders, so you can run it against a local checkout:

```sh
# explore: a local checkout -> <path>/context/seo/
python -m seo_agents.codebase_exploration /path/to/site [--site-url URL] [--render] [--build] \
    [--no-site-model] [-o repo_context.json] [--site-model-dir DIR] [--content none|referenced|all]

# keywords: research from existing reports -> context/seo/keywords/
python -m seo_agents.keyword_research /path/to/site/context/seo [--country US] [--location-code 2840] \
    [--language en] [--competitor rival.com ...] [--pages ID|URL ...] [--max-iterations N] [--out DIR] [--site-url URL]

# onpage: + technical proposals -> context/seo/onpage/
python -m seo_agents.seo_optimization /path/to/site/context/seo [--site-url URL] [--pages ID|URL ...] \
    [--run-date YYYY-MM-DD] [--out DIR]

# offpage: opportunities, drafts, ledger -> context/seo/offpage/ (then human actions on the ledger)
python -m seo_agents.off_page_seo run /path/to/site/context/seo [--site-url URL] [--competitor rival.com ...] [--strategies a,b]
python -m seo_agents.off_page_seo monitor /path/to/site/context/seo
python -m seo_agents.off_page_seo approve <id> --by NAME ; python -m seo_agents.off_page_seo send <id> --confirm

# evaluate: a finished run again (any time later) -> <run folder>/evaluation/
python -m seo_agents.agent_evaluation <run folder> [--reports-dir DIR] [--no-llm-judge] [--only NAME,NAME] \
    [--fail-on-failed]
python -m seo_agents.agent_evaluation --list
```

The stage commands (explore, keywords, onpage, offpage) log their run the same way the pipeline does: they print the run folder
(`<system temp dir>/seo_agent_runs/<run id>/` unless `SEO_RUN_LOG_DIR` is set) when they finish, and that folder can
be given to `seo_agents.agent_evaluation`.

Requirements: the model provider comes from `SEO_LLM_PROVIDER` (`harness` by default without `OPENROUTER_API_KEY`,
`claude_cli`, `codex_cli`, `openrouter`, `none`). `off_page_seo` needs no key at all (keyless search + robots-aware page
fetches; templates instead of model drafts). Provider keys (`DATAFORSEO_*`, `GOOGLE_ADS_*`, `GSC_*`) and
`TYPESAFE_API_KEY` are optional; without them keyword research runs degraded and data-dependent keywords become
`review`. `seo-agents doctor` shows what is active.

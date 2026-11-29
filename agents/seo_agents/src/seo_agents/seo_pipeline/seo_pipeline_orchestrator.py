"""SeoPipelineOrchestrator: the `seo-agents local <path>` pipeline as one LangGraph, on the user's own checkout.

Steps, in order (each a method below, each logged as a `pipeline_step` span):

    prepare    resolve the client path, read commit / branch / dirty with git (LocalCheckout); always runs
    install    install the client's dependencies on this machine (only with --build; no sandbox)
    explore    exploration collectors + site model -> <out>/exploration/, <out>/site_model/, <out>/repo_context.json;
               then the site-level checks (seo_reporting/site_level_checks) -> <out>/performance/, internal-links/,
               admin-migration/, site-checks/ and the merged <out>/changes.json, report.json, report.md
    keywords   keyword research per page -> <out>/keywords/ (degraded without keyword data credentials)
    onpage     on-page + technical SEO checks -> change proposals in <out>/onpage/ (nothing in the repo is edited);
               then re-merges <out>/changes.json + report.json (on-page + site-level, by id) and report.md
    offpage    off-page opportunities -> <out>/offpage/ (opt-in: not in the default stages)
    evaluate   evaluators + LLM judge on this run -> <run folder>/evaluation/

`<out>` is <client>/context/seo/ (OutputLayout; --out or SEO_OUTPUT_DIR override it). `state.stages` picks which
steps run after prepare; the default is DEFAULT_STAGES = explore, keywords, onpage, evaluate. Every edge after
prepare goes through next_stage(), which returns the next requested stage, or END. It also returns END as soon as
the harness model provider has pending tasks: the host agent answers <out>/tasks/ and reruns, and the reports of a
pending round are provisional. After the graph, run_manifest.write_run_manifest() writes <out>/manifest.json.

keywords, onpage, offpage and evaluate are optional: a failure is recorded in state.errors and the run continues.
"""

from dataclasses import asdict

from langgraph.graph import END, START, StateGraph

from seo_agents.seo_pipeline.harness_status import clear_pending, model_disabled, pending_task_count
from seo_agents.seo_pipeline.seo_pipeline_state import ALL_STAGES, DEFAULT_STAGES, SeoPipelineState
from seo_agents.seo_pipeline.seo_stage_workflow_factory import SeoStageWorkflowFactory
from seo_agents.shared.errors.error_reporting import log_failure
from seo_agents.shared.observability.agent_run_event import OPTIONAL_PIPELINE_STEPS, PointKind, SpanKind
from seo_agents.shared.observability.agent_run_logger import get_agent_run_logger
from seo_agents.shared.workflow_support.output_layout import OutputLayout, output_root_for
from seo_agents.shared.workflow_support.step_logger import done, log, start

STEP_TITLES = {'prepare': 'prepare checkout', 'install': 'install dependencies', 'explore': 'explore repository',
               'keywords': 'keyword research', 'onpage': 'on-page + technical SEO', 'offpage': 'off-page SEO',
               'evaluate': 'evaluate run'}


def ordered_stages(stages):
    """The requested stages in pipeline order (unknown names dropped; callers validate first)."""
    requested = set(stages or ())
    return tuple(name for name in ALL_STAGES if name in requested)


def step_label(name, stages):
    """'<n>/<total> <title>': prepare is 1, the requested stages follow in order."""
    sequence = ('prepare',) + ordered_stages(stages)
    position = sequence.index(name) + 1 if name in sequence else 0
    return str(position) + '/' + str(len(sequence)) + ' ' + STEP_TITLES.get(name, name)


def next_stage(after):
    """Router for the edge leaving `after`: the next requested stage, or END (also END while harness tasks are pending)."""
    def route(state):
        if pending_task_count() > 0:
            log('stopping after ' + after + ': ' + str(pending_task_count()) + ' model task(s) pending for the host agent')
            return END
        sequence = ('prepare',) + ordered_stages(state.stages)
        position = sequence.index(after) if after in sequence else len(sequence)
        return sequence[position + 1] if position + 1 < len(sequence) else END
    route.__name__ = 'after_' + after
    return route


class SeoPipelineOrchestrator:
    """The pipeline steps as methods; build_graph() wires them with next_stage() routers."""

    def __init__(self, stage_workflow_factory=None):
        self.stage_workflow_factory = stage_workflow_factory or SeoStageWorkflowFactory()

    def layout(self, state):
        return OutputLayout(state.output_root or output_root_for(state.repo_path))

    def with_status(self, state, name, status, **changes):
        return {**changes, 'stage_status': {**state.stage_status, name: status}}

    # ------------------------------------------------------------ steps
    def prepare_checkout(self, state):
        """prepare: resolve the client path and record its git state (nothing is cloned or copied)."""
        facts = self.stage_workflow_factory.create_local_checkout().prepare(state.repo_path)
        log('analysed checkout: ' + facts['repo_path'] + ' commit ' + str(facts['commit_sha']))
        output_root = state.output_root or str(output_root_for(facts['repo_path']))
        return self.with_status(state, 'prepare', 'ok', output_root=output_root, **facts)

    def install_dependencies(self, state):
        """install: the repository's dependencies (npm/pnpm/yarn/bun) on this machine, as the current user.

        Only needed when explore builds the site itself. A failed install does not stop the run: explore then
        analyses the source only and records why."""
        if state.site_url:
            log("skipped: measuring the deployed site " + state.site_url + ", nothing to install")
            return self.with_status(state, 'install', 'skipped: --site-url given')
        if not state.build:
            log("skipped: building is off (pass --build to install and build the repository)")
            return self.with_status(state, 'install', 'skipped: --build not given')
        installer = self.stage_workflow_factory.create_repository_dependency_installer()
        ok, install_log, limitations = installer.install(state.repo_path)
        for line in install_log + limitations:
            log("install: " + line)
        log("dependencies installed" if ok else "dependency install failed; exploration will be source-only")
        return self.with_status(state, 'install', 'ok' if ok else 'failed')

    def explore_repository(self, state):
        """explore: every exploration collector and the site model; writes JSON files under <out>/."""
        layout = self.layout(state)
        workflow = self.stage_workflow_factory.create_codebase_exploration_workflow(
            state.github_url, repo_path=state.repo_path, site_url=state.site_url, build=state.build,
            render=state.render, output_path=str(layout.repo_context_path), site_model_dir=str(layout.site_model_dir),
            snapshot_options=dict(state.snapshot_options or {}))
        site_stage = self.stage_workflow_factory.create_site_level_stage()
        site_stage.snapshot_previous_pages(layout.root)
        result = workflow.run()
        errors = self.site_level_checks(state, layout, site_stage)
        return self.with_status(state, 'explore', 'ok', errors=errors,
                                reports_dir=str(layout.reports_dir),
                                site_model_dir=result.get("site_model_dir") or str(layout.site_model_dir),
                                repo_context_path=result.get("repo_context_path"),
                                legacy_reports=result.get("artifacts") or {})

    def site_level_checks(self, state, layout, site_stage):
        """Site-level checks (performance, links, plumbing, facets, lifecycle) and the merged change list.

        Best effort: no credentials, no network; anything a client lacks is skipped and an error only recorded."""
        summary = site_stage.run_site_level_stage(state.repo_path, layout.root)
        errors = list(state.errors)
        if summary.get('error'):
            errors.append(summary['error'])
            log('site-level checks failed (run continued): ' + summary['error'])
        else:
            log('site-level checks: ' + str(summary.get('changes', 0)) + ' change(s)'
                + (' (' + summary['skipped'] + ')' if summary.get('skipped') else ''))
        self.merge_changes(layout, site_stage, errors)
        return errors

    def merge_changes(self, layout, site_stage, errors):
        """<out>/changes.json + report.json = on-page + site-level changes (by id); <out>/report.md."""
        try:
            site_stage.merge_change_lists(layout.root, provisional=pending_task_count() > 0)
        except Exception as error:  # noqa: BLE001 - the per-stage files stay; the run continues
            errors.append(log_failure('merge changes', error, limit=300))

    def reports_dir_of(self, state):
        return state.reports_dir or str(self.layout(state).reports_dir)

    def research_keywords(self, state):
        """keywords: generate, measure and judge keywords for every page -> <out>/keywords/."""
        if model_disabled():
            log("skipped: no model (SEO_LLM_PROVIDER=none)")
            return self.with_status(state, 'keywords', 'skipped: no model (SEO_LLM_PROVIDER=none)')
        try:
            result = self.stage_workflow_factory.create_keyword_research_workflow().run(self.reports_dir_of(state))
        except Exception as error:  # noqa: BLE001 - optional step: the run continues
            return self.with_status(state, 'keywords', 'error',
                                    errors=state.errors + [log_failure("keywords", error, limit=300)])
        result = result or {}
        keywords_dir = (result.get("written") or {}).get("out_dir") or result.get("out_dir")
        status = 'skipped' if result.get('skipped') else 'ok'
        return self.with_status(state, 'keywords', status, keywords_dir=keywords_dir)

    def propose_onpage_and_technical_seo_changes(self, state):
        """onpage: on-page content and technical SEO checks -> change proposals in <out>/onpage/.

        Nothing in the repository is edited; `seo-agents fix` applies approved changes on a new branch."""
        try:
            workflow = self.stage_workflow_factory.create_seo_optimization_workflow()
            result = workflow.run(self.reports_dir_of(state), site_url=state.site_url)
        except Exception as error:  # noqa: BLE001 - optional step: the run continues
            errors = state.errors + [log_failure("onpage", error, limit=300)]
            self.merge_changes(self.layout(state), self.stage_workflow_factory.create_site_level_stage(), errors)
            self.apply_learned_lessons(state, errors)
            return self.with_status(state, 'onpage', 'error', errors=errors)
        errors = list(state.errors)
        self.merge_changes(self.layout(state), self.stage_workflow_factory.create_site_level_stage(), errors)
        self.apply_learned_lessons(state, errors)
        return self.with_status(state, 'onpage', 'ok', errors=errors, onpage_dir=(result or {}).get("out_dir"))

    def apply_learned_lessons(self, state, errors):
        """E7 post-step over <out>/report.json and changes.json (after the site-level merge): drop the changes an
        active suppress / allowlist lesson matches, list them under report.json suppressed[] with the lesson id,
        and fire / age the lessons. A failure is recorded in `errors` and the report stays as written."""
        try:
            from seo_agents.shared.learnings.lesson_store import filter_report
            filter_report(state.repo_path, self.layout(state).root)
        except Exception as error:  # noqa: BLE001 - lessons are advisory
            errors.append(log_failure("lessons", error, limit=300))

    def find_and_track_off_page_opportunities(self, state):
        """offpage: off-page SEO -> <out>/offpage/ (opportunities, evidence, drafts awaiting approval, ledger).

        Nothing is sent, submitted or posted; a person approves and sends outreach with the off_page_seo CLI."""
        try:
            workflow = self.stage_workflow_factory.create_off_page_seo_workflow()
            result = workflow.run(self.reports_dir_of(state), site_url=state.site_url)
        except Exception as error:  # noqa: BLE001 - optional step: the run continues
            return self.with_status(state, 'offpage', 'error',
                                    errors=state.errors + [log_failure("offpage", error, limit=300)])
        return self.with_status(state, 'offpage', 'ok', offpage_dir=(result or {}).get("out_dir"))

    def evaluate_agent_run(self, state):
        """evaluate: evaluators + LLM judge on this run -> <run folder>/evaluation/evaluation_report.{json,md}.

        The evaluators read the run log written so far and the reports under <out>/. Without a run log
        (SEO_OBSERVABILITY=0) there is nothing to evaluate, so the step is skipped."""
        run_dir = get_agent_run_logger().run_dir
        if run_dir is None:
            log("skipped: the run log is off (SEO_OBSERVABILITY=0), so there is nothing to evaluate")
            return self.with_status(state, 'evaluate', 'skipped: run log is off')
        try:
            workflow = self.stage_workflow_factory.create_agent_evaluation_workflow()
            result = workflow.run(run_dir, reports_dir=self.reports_dir_of(state), pipeline_state=asdict(state))
        except Exception as error:  # noqa: BLE001 - optional step: a broken evaluation never fails the run
            return self.with_status(state, 'evaluate', 'error',
                                    errors=state.errors + [log_failure("evaluate", error, limit=300)])
        return self.with_status(state, 'evaluate', 'ok', evaluation_dir=(result or {}).get("out_dir"))

    # ------------------------------------------------------------ graph
    def steps(self):
        return {'prepare': self.prepare_checkout, 'install': self.install_dependencies,
                'explore': self.explore_repository, 'keywords': self.research_keywords,
                'onpage': self.propose_onpage_and_technical_seo_changes,
                'offpage': self.find_and_track_off_page_opportunities, 'evaluate': self.evaluate_agent_run}

    def build_graph(self):
        graph = StateGraph(SeoPipelineState)
        for name, step in self.steps().items():
            graph.add_node(name, logged_pipeline_step(name, step))
        graph.add_edge(START, 'prepare')
        for name in self.steps():
            targets = [stage for stage in ALL_STAGES if stage != name] + [END]
            graph.add_conditional_edges(name, next_stage(name), {target: target for target in targets})
        return graph.compile()

    def run(self, repo_path, *, site_url=None, build=False, render=False, stages=DEFAULT_STAGES, output_root=None,
            snapshot_options=None):
        """Run prepare + the requested stages and return the final SeoPipelineState."""
        clear_pending()
        first = SeoPipelineState(repo_path=str(repo_path), site_url=site_url, build=build, render=render,
                                 stages=ordered_stages(stages), output_root=None if output_root is None else str(output_root),
                                 snapshot_options=dict(snapshot_options or {}))
        final = self.build_graph().invoke(first)
        state = SeoPipelineState(**final)
        for error in state.errors:
            log("step failed (run continued): " + error)
        return state


# ---------------------------------------------------------------- small helpers
def logged_pipeline_step(step_name, step):
    """Wrap a step so the run log shows when it starts, how long it took and whether it failed.

    Two things are written for every step:
      - the terminal lines 'START step 3/5 keyword research' / 'DONE step ... (12.3s)';
      - a `pipeline_step` span named `step_name` in the agent run log. Everything logged while the step runs
        (workflow nodes, tool calls, model calls) is recorded as happening inside it.

    An optional step (keywords, onpage, offpage, evaluate) catches its own exception and returns it in `errors`.
    The span is then marked failed and a `step_error` point is logged, so the evaluators see the failure although no exception escaped.
    An exception of a required step escapes: the span records it and the run stops."""
    def run(state):
        logger = get_agent_run_logger()
        label = step_label(step_name, state.stages)
        attributes = {"label": label, "optional": step_name in OPTIONAL_PIPELINE_STEPS}
        with logger.span(SpanKind.PIPELINE_STEP, step_name, attributes=attributes) as span:
            begun = start("step " + label)
            changes = step(state)
            done("step " + label, begun)
            new_errors = (changes.get("errors") or [])[len(state.errors):]
            for error in new_errors:
                span.mark_error(error)
                logger.point(PointKind.STEP_ERROR, step_name, message=error, attributes={"error": error})
            span.set_output(sorted(changes))
        return changes
    run.__name__ = step.__name__
    return run

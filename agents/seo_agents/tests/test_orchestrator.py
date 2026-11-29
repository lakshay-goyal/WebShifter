"""The orchestrator runs prepare + the requested stages in order, carries state between them, survives optional-step
failures, stops when harness tasks are pending and records every step in the agent run log."""

import unittest
from unittest import mock

from seo_agents.seo_pipeline import seo_pipeline_orchestrator as orchestrator
from seo_agents.seo_pipeline.seo_pipeline_orchestrator import SeoPipelineOrchestrator, step_label
from seo_agents.seo_pipeline.seo_pipeline_state import DEFAULT_STAGES, SeoPipelineState
from seo_agents.shared.observability.agent_run_event import (EVENT_FINISHED, PIPELINE_STEP_NAMES, STATUS_ERROR, STATUS_OK,
                                                             PointKind, SpanKind)
from seo_agents.shared.observability.agent_run_log_sinks import InMemoryLogSink
from seo_agents.shared.observability.agent_run_logger import AgentRunLogger, reset_agent_run_logger, set_agent_run_logger

REPO = "/tmp/repo"
OUT = "/tmp/repo/context/seo"
ALL = ("install", "explore", "keywords", "onpage", "offpage", "evaluate")


class FakeStageWorkflowFactory:
    """Every collaborator records its call; the keyword workflow raises unless told otherwise."""

    def __init__(self, calls, *, keywords_error=True, evaluation=None):
        self.calls = calls
        self.keywords_error = keywords_error
        self.evaluation = evaluation

    def create_local_checkout(self):
        calls = self.calls

        class Checkout:
            def prepare(self, path):
                calls.append("prepare " + str(path))
                return {"repo_path": REPO, "commit_sha": "c" * 40, "branch": "main", "dirty": False}
        return Checkout()

    def create_repository_dependency_installer(self):
        calls = self.calls

        class Installer:
            def install(self, repo_path):
                calls.append("install " + repo_path)
                return True, [], []
        return Installer()

    def create_codebase_exploration_workflow(self, github_url, *, repo_path, site_url, build, render,
                                             output_path=None, site_model_dir=None, snapshot_options=None):
        calls = self.calls

        class Exploration:
            def run(self):
                calls.append("explore " + repo_path + " -> " + str(output_path))
                return {"site_model_dir": site_model_dir, "repo_context_path": output_path}
        return Exploration()

    def create_site_level_stage(self):
        """No-op site stage; what it was asked to do goes to `site_calls` (kept out of `calls`)."""
        site_calls = self.site_calls = getattr(self, 'site_calls', [])

        class SiteStage:
            @staticmethod
            def snapshot_previous_pages(root):
                site_calls.append('snapshot')

            @staticmethod
            def run_site_level_stage(repo_root, root):
                site_calls.append('site checks')
                return {'changes': 0}

            @staticmethod
            def merge_change_lists(root, provisional=False):
                site_calls.append('merge')
        return SiteStage

    def create_keyword_research_workflow(self):
        calls, error = self.calls, self.keywords_error

        class KeywordResearch:
            def run(self, reports_dir):
                calls.append("keywords " + reports_dir)
                if error:
                    raise RuntimeError("no API key")
                return {"written": {"out_dir": reports_dir + "/keywords"}}
        return KeywordResearch()

    def create_seo_optimization_workflow(self):
        calls = self.calls

        class SeoOptimization:
            def run(self, reports_dir, site_url=None):
                calls.append("onpage " + reports_dir)
                return {"out_dir": reports_dir + "/onpage"}
        return SeoOptimization()

    def create_off_page_seo_workflow(self):
        calls = self.calls

        class OffPage:
            def run(self, reports_dir, site_url=None):
                calls.append("offpage " + reports_dir)
                return {"out_dir": reports_dir + "/offpage"}
        return OffPage()

    def create_agent_evaluation_workflow(self):
        self.calls.append("evaluate")
        return self.evaluation or RecordingEvaluationWorkflow()


class RecordingEvaluationWorkflow:
    """Stands in for AgentEvaluationWorkflow: remembers what the evaluate step handed over."""

    def __init__(self, error=None):
        self.error = error
        self.received = None

    def run(self, run_dir, *, reports_dir=None, pipeline_state=None):
        self.received = {"run_dir": run_dir, "reports_dir": reports_dir, "pipeline_state": pipeline_state}
        if self.error:
            raise self.error
        return {"out_dir": str(run_dir) + "/evaluation"}


def names(calls):
    return [call.split(" ")[0] for call in calls]


class StageSelectionTests(unittest.TestCase):
    def run_stages(self, stages, **factory_options):
        calls = []
        state = SeoPipelineOrchestrator(FakeStageWorkflowFactory(calls, **factory_options)).run(
            REPO, stages=stages, output_root=OUT)
        return calls, state

    def test_requested_stages_run_exactly_in_order(self):
        calls, state = self.run_stages(("onpage", "explore"))
        self.assertEqual(names(calls), ["prepare", "explore", "onpage"])
        self.assertIsNone(state.keywords_dir)
        self.assertEqual(state.onpage_dir, OUT + "/onpage")
        self.assertEqual(state.commit_sha, "c" * 40)
        self.assertEqual(state.stage_status, {"prepare": "ok", "explore": "ok", "onpage": "ok"})

    def test_site_checks_run_after_explore_and_the_change_lists_merge_after_onpage(self):
        factory = FakeStageWorkflowFactory([])
        SeoPipelineOrchestrator(factory).run(REPO, stages=("explore", "onpage"), output_root=OUT)
        self.assertEqual(factory.site_calls, ["snapshot", "site checks", "merge", "merge"])

    def test_default_stages_exclude_offpage_and_install(self):
        self.assertEqual(DEFAULT_STAGES, ("explore", "keywords", "onpage", "evaluate"))
        calls, state = self.run_stages(DEFAULT_STAGES, keywords_error=False)
        self.assertEqual(names(calls), ["prepare", "explore", "keywords", "onpage"])  # no run log: evaluate skips
        self.assertNotIn("offpage", state.stage_status)
        self.assertEqual(state.keywords_dir, OUT + "/keywords")

    def test_explore_writes_under_the_output_root(self):
        calls, state = self.run_stages(("explore",))
        self.assertEqual(calls[1], "explore /tmp/repo -> " + OUT + "/repo_context.json")
        self.assertEqual(state.reports_dir, OUT)
        self.assertEqual(state.site_model_dir, OUT + "/site_model")

    def test_optional_step_failure_is_recorded_and_run_continues(self):
        calls, state = self.run_stages(("explore", "keywords", "onpage"))
        self.assertEqual(names(calls), ["prepare", "explore", "keywords", "onpage"])
        self.assertEqual(state.errors, ["keywords: RuntimeError: no API key"])
        self.assertEqual(state.stage_status["keywords"], "error")

    def test_install_runs_only_with_build(self):
        calls, state = self.run_stages(("install", "explore"))
        self.assertEqual(names(calls), ["prepare", "explore"])
        self.assertTrue(state.stage_status["install"].startswith("skipped"))
        calls = []
        SeoPipelineOrchestrator(FakeStageWorkflowFactory(calls)).run(REPO, stages=("install", "explore"), build=True,
                                                                     output_root=OUT)
        self.assertEqual(names(calls), ["prepare", "install", "explore"])

    def test_pending_harness_tasks_stop_the_run_after_the_stage(self):
        counts = iter([0, 0, 0, 2, 2, 2])  # routers after prepare and explore, the merge in explore (report.md provisional?)
        with mock.patch.object(orchestrator, "pending_task_count", lambda: next(counts, 2)):
            calls, _state = self.run_stages(("explore", "keywords", "onpage"), keywords_error=False)
        self.assertEqual(names(calls), ["prepare", "explore", "keywords"])

    def test_no_model_provider_skips_keywords(self):
        with mock.patch.dict("os.environ", {"SEO_LLM_PROVIDER": "none"}):
            calls, state = self.run_stages(("explore", "keywords"))
        self.assertEqual(names(calls), ["prepare", "explore"])
        self.assertEqual(state.stage_status["keywords"], "skipped: no model (SEO_LLM_PROVIDER=none)")

    def test_step_labels_count_the_requested_stages(self):
        self.assertEqual(step_label("prepare", ("explore", "onpage")), "1/3 prepare checkout")
        self.assertEqual(step_label("onpage", ("onpage", "explore")), "3/3 on-page + technical SEO")


class RunLogTests(unittest.TestCase):
    def setUp(self):
        self.sink = InMemoryLogSink()
        self.addCleanup(reset_agent_run_logger)
        set_agent_run_logger(AgentRunLogger("run-1", [self.sink], run_dir="/tmp/seo_agent_runs/run-1"))

    def finished_steps(self):
        return {event.name: event for event in self.sink.events
                if event.kind == SpanKind.PIPELINE_STEP and event.event_type == EVENT_FINISHED}

    def test_every_step_is_a_pipeline_step_span_and_an_optional_failure_marks_its_span(self):
        workflow = RecordingEvaluationWorkflow()
        state = SeoPipelineOrchestrator(FakeStageWorkflowFactory([], evaluation=workflow)).run(
            REPO, stages=ALL, build=True, output_root=OUT)
        self.assertEqual(state.evaluation_dir, "/tmp/seo_agent_runs/run-1/evaluation")
        finished = self.finished_steps()
        self.assertEqual(list(finished), list(PIPELINE_STEP_NAMES))
        self.assertEqual(finished["keywords"].status, STATUS_ERROR)
        self.assertEqual(finished["keywords"].error, "keywords: RuntimeError: no API key")
        self.assertTrue(finished["keywords"].attributes["optional"])
        self.assertEqual(finished["keywords"].attributes["label"], "4/7 keyword research")
        self.assertEqual({name: event.status for name, event in finished.items() if name != "keywords"},
                         {name: STATUS_OK for name in PIPELINE_STEP_NAMES if name != "keywords"})
        step_errors = [event for event in self.sink.events if event.kind == PointKind.STEP_ERROR]
        self.assertEqual([event.name for event in step_errors], ["keywords"])
        self.assertEqual(workflow.received["pipeline_state"]["errors"], ["keywords: RuntimeError: no API key"])
        self.assertEqual(workflow.received["reports_dir"], OUT)

    def test_a_broken_evaluation_is_recorded_and_never_raised(self):
        workflow = RecordingEvaluationWorkflow(error=RuntimeError("judge exploded"))
        state = SeoPipelineState(repo_path=REPO, reports_dir=OUT)
        changes = SeoPipelineOrchestrator(FakeStageWorkflowFactory([], evaluation=workflow)).evaluate_agent_run(state)
        self.assertEqual(changes["errors"], ["evaluate: RuntimeError: judge exploded"])
        self.assertEqual(changes["stage_status"], {"evaluate": "error"})

    def test_a_required_step_that_raises_is_recorded_as_a_failed_span(self):
        class BrokenCheckoutFactory(FakeStageWorkflowFactory):
            def create_local_checkout(self):
                raise RuntimeError("prepare failed")

        with self.assertRaises(RuntimeError):
            SeoPipelineOrchestrator(BrokenCheckoutFactory([])).run(REPO, stages=("explore",), output_root=OUT)
        finished = list(self.finished_steps().values())
        self.assertEqual([(event.name, event.status) for event in finished], [("prepare", STATUS_ERROR)])
        self.assertEqual(finished[0].error, "RuntimeError: prepare failed")


class EvaluationStepTests(unittest.TestCase):
    def test_skipped_without_a_run_log(self):
        reset_agent_run_logger()
        state = SeoPipelineState(repo_path=REPO, reports_dir=OUT)
        changes = SeoPipelineOrchestrator(FakeStageWorkflowFactory([])).evaluate_agent_run(state)
        self.assertEqual(changes, {"stage_status": {"evaluate": "skipped: run log is off"}})


if __name__ == "__main__":
    unittest.main()

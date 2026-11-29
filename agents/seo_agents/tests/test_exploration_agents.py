"""The exploration workflow's outer graph after the legacy LLM category extractors were removed (B12)."""

import io
import tempfile
import unittest
from contextlib import redirect_stderr
from unittest.mock import patch

from seo_agents.codebase_exploration import exploration_command_line
from seo_agents.codebase_exploration.codebase_exploration_workflow import CodebaseExplorationWorkflow
from seo_agents.codebase_exploration.seo_signal_collectors.seo_signal_collector_factory import SeoSignalCollectorFactory


class ExplorationWorkflowGraphTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)

    def test_graph_is_snapshot_collectors_repo_context_site_model_finish(self):
        workflow = CodebaseExplorationWorkflow(repo_path=self.temp.name)
        nodes = [name for name in workflow.build_graph().get_graph().nodes if not name.startswith('__')]
        collectors = [collector.name for collector in SeoSignalCollectorFactory().create_all_in_run_order()]
        self.assertEqual(nodes, ['capture_snapshot', *collectors, 'write_repo_context', 'build_site_model', 'finish'])
        self.assertFalse(any('deprecated' in name or 'llm_category' in name for name in nodes))

    def test_workflow_has_no_legacy_extractor_options(self):
        workflow = CodebaseExplorationWorkflow(repo_path=self.temp.name)
        self.assertFalse(hasattr(workflow, 'run_llm_category_extractors'))
        self.assertFalse(hasattr(workflow, 'element_index_builder'))
        with self.assertRaises(TypeError):
            CodebaseExplorationWorkflow(repo_path=self.temp.name, run_llm_category_extractors=True)

    def test_removed_cli_flag_is_accepted_and_reported_as_ignored(self):
        state = {'repo_context_path': 'repo_context.json', 'site_model_dir': None}
        with patch.object(exploration_command_line, 'run_codebase_exploration', return_value=state) as run, \
                redirect_stderr(io.StringIO()) as stderr, patch('sys.stdout', new=io.StringIO()):
            self.assertEqual(exploration_command_line.main([self.temp.name, '--with-llm-agents', '--no-site-model']), 0)
        self.assertIn('ignored: removed', stderr.getvalue())
        self.assertNotIn('run_llm_category_extractors', run.call_args.kwargs)


if __name__ == '__main__':
    unittest.main()

"""Harness provider: content-addressed task ids, miss -> task file + PendingLlmTask, hit -> cached answer, schema and
system-prompt handling, the per-round cap, provider selection and `seo-agents tasks check|list|prune`."""

import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from seo_agents.external_service_clients.llm_providers import harness_tasks_cli
from seo_agents.external_service_clients.llm_providers.harness_chat_model import HarnessChatModel, prompt_path_for_label
from seo_agents.external_service_clients.llm_providers.harness_task_protocol import (
    PENDING_REGISTRY, PROTOCOL_VERSION, RUN_REFERENCES, HarnessTask, HarnessTaskStore, PendingLlmTask, task_id)
from seo_agents.external_service_clients.llm_providers.llm_provider_selection import (
    llm_provider_ready, llm_provider_unready_reason, selected_provider)
from seo_agents.external_service_clients.openrouter_llm.chat_model_factory import ChatModelFactory
from seo_agents.external_service_clients.openrouter_llm.model_call_retry import call_with_backoff, classify_error
from seo_agents.external_service_clients.openrouter_llm.prompt_cache_and_json_schema import with_json_schema
from seo_agents.shared.errors.exit_codes import EXIT_PENDING

SCHEMA = {'type': 'object', 'required': ['title'], 'properties': {'title': {'type': 'string', 'minLength': 3}}}


class HarnessCase(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name) / 'context' / 'seo'
        self.store = HarnessTaskStore(self.root)
        PENDING_REGISTRY.clear()
        RUN_REFERENCES.clear()

    def tearDown(self):
        PENDING_REGISTRY.clear()
        RUN_REFERENCES.clear()
        self.temp.cleanup()

    def model(self, **fields):
        return HarnessChatModel(store=self.store, agent=fields.pop('agent', 'onpage:page-plan'), **fields)

    def answer(self, id, answer):
        self.store.answers_dir.mkdir(parents=True, exist_ok=True)
        self.store.answer_path(id).write_text(json.dumps({'id': id, 'answer': answer}))

    def pending_id(self, model, messages):
        with self.assertRaises(PendingLlmTask) as raised:
            model.invoke(messages)
        return raised.exception.task_id


class TaskIdTests(unittest.TestCase):
    def test_id_is_stable_and_changes_with_schema_history_and_variant(self):
        turns = [['human', '{"a": 1}']]
        base = task_id('onpage:x', 'system', turns, SCHEMA, 0)
        self.assertEqual(base, task_id('onpage:x', 'system', [['human', '{"a": 1}']], json.loads(json.dumps(SCHEMA)), 0))
        self.assertEqual(len(base), 32)
        self.assertNotEqual(base, task_id('onpage:x', 'system', turns, {'type': 'object'}, 0))
        self.assertNotEqual(base, task_id('onpage:x', 'system', turns + [['ai', '{}'], ['human', 'fix']], SCHEMA, 0))
        self.assertNotEqual(base, task_id('onpage:x', 'system', turns, SCHEMA, 1))
        self.assertNotEqual(base, task_id('onpage:x', 'other system', turns, SCHEMA, 0))

    def test_tier_and_temperature_are_hints_not_identity(self):
        one = HarnessTask.build(agent='a', system='s', turns=[('human', 'x')], tier_hint='small', temperature_hint=0)
        two = HarnessTask.build(agent='a', system='s', turns=[('human', 'x')], tier_hint='mid', temperature_hint=0.5)
        self.assertEqual(one.id, two.id)

    def test_pending_task_is_neither_repairable_nor_a_provider_failure(self):
        error = PendingLlmTask('abc')
        self.assertIsNone(classify_error(error))
        self.assertNotIsInstance(error, (ValueError, TypeError, KeyError, AttributeError))
        calls = []

        def pending():
            calls.append(1)
            raise error
        with self.assertRaises(PendingLlmTask):
            call_with_backoff(pending, sleep=lambda _: None)
        self.assertEqual(len(calls), 1)
        self.assertEqual(EXIT_PENDING, 3)


class HarnessModelTests(HarnessCase):
    def test_miss_writes_exactly_one_task_and_raises_pending(self):
        messages = [SystemMessage(content='You write titles.'), HumanMessage(content='{"page": "/rings"}')]
        id = self.pending_id(self.model(tier_hint='mid', temperature=0.3), messages)
        files = sorted(p.name for p in self.store.tasks_dir.glob('*.json'))
        self.assertEqual(files, [id + '.json'])
        task = json.loads(self.store.task_path(id).read_text())
        self.assertEqual((task['protocol'], task['agent'], task['tier_hint'], task['temperature_hint'], task['attempt']),
                         (PROTOCOL_VERSION, 'onpage:page-plan', 'mid', 0.3, 1))
        self.assertEqual(task['input'], {'packet': {'page': '/rings'}})
        self.assertEqual(task['prompt_path'], 'shared/config/prompts/onpage/page-plan/SKILL.md')
        self.assertEqual((self.root / 'tasks' / task['system_ref']).read_text(), 'You write titles.')
        self.assertEqual(PENDING_REGISTRY.ids(), [id])
        self.assertEqual(PENDING_REGISTRY.by_agent(), {'onpage:page-plan': [id]})
        # the same miss again is idempotent: still one file, one registry entry
        self.pending_id(self.model(), messages)
        self.assertEqual(len(list(self.store.tasks_dir.glob('*.json'))), 1)
        self.assertEqual(PENDING_REGISTRY.count(), 1)

    def test_hit_returns_the_answer_with_zero_usage(self):
        messages = [SystemMessage(content='s'), HumanMessage(content='{}')]
        id = self.pending_id(self.model(), messages)
        self.answer(id, {'title': 'Rings for every day'})
        reply = self.model().invoke(messages)
        self.assertEqual(json.loads(reply.content), {'title': 'Rings for every day'})
        self.assertEqual(reply.usage_metadata['total_tokens'], 0)
        self.assertEqual((reply.response_metadata['provider'], reply.response_metadata['cached']), ('harness', True))

    def test_plain_text_answers_and_bare_answer_files(self):
        self.store.answers_dir.mkdir(parents=True)
        self.store.answer_path('a').write_text(json.dumps({'id': 'a', 'answer': 'plain text'}))
        self.store.answer_path('b').write_text(json.dumps({'title': 'bare'}))
        self.assertEqual(self.store.read_answer('a'), 'plain text')
        self.assertEqual(json.loads(self.store.read_answer('b')), {'title': 'bare'})
        self.assertIsNone(self.store.read_answer('missing'))

    def test_with_json_schema_puts_the_schema_into_the_task(self):
        bound = with_json_schema(self.model(), SCHEMA, 'x')
        id = self.pending_id(bound, [SystemMessage(content='s'), HumanMessage(content='{}')])
        self.assertEqual(json.loads(self.store.task_path(id).read_text())['output_schema'], SCHEMA)

    def test_cache_control_system_blocks_are_flattened(self):
        blocks = SystemMessage(content=[{'type': 'text', 'text': 'Cached ', 'cache_control': {'type': 'ephemeral'}},
                                        {'type': 'text', 'text': 'skill'}])
        id = self.pending_id(self.model(), [blocks, HumanMessage(content='{}')])
        plain = self.pending_id(self.model(), [SystemMessage(content='Cached skill'), HumanMessage(content='{}')])
        self.assertEqual(id, plain)
        task = json.loads(self.store.task_path(id).read_text())
        self.assertEqual((self.root / 'tasks' / task['system_ref']).read_text(), 'Cached skill')

    def test_repair_turns_become_history_and_attempt(self):
        messages = [SystemMessage(content='s'), HumanMessage(content='{}'), AIMessage(content='{"title": "x"}'),
                    HumanMessage(content='title: too short')]
        id = self.pending_id(self.model(), messages)
        task = json.loads(self.store.task_path(id).read_text())
        self.assertEqual(task['attempt'], 2)
        self.assertEqual(task['history'], [{'answer': '{"title": "x"}', 'feedback': 'title: too short'}])

    def test_cap_defers_new_misses_without_writing_files(self):
        with patch.dict(os.environ, {'SEO_HARNESS_MAX_TASKS_PER_ROUND': '1'}):
            self.pending_id(self.model(), [SystemMessage(content='s'), HumanMessage(content='{"n": 1}')])
            with self.assertRaises(PendingLlmTask) as raised:
                self.model().invoke([SystemMessage(content='s'), HumanMessage(content='{"n": 2}')])
        self.assertTrue(raised.exception.deferred)
        self.assertEqual(len(list(self.store.tasks_dir.glob('*.json'))), 1)
        self.assertEqual((PENDING_REGISTRY.count(), PENDING_REGISTRY.deferred_count()), (1, 1))

    def test_index_groups_pending_ids_by_agent(self):
        first = self.pending_id(self.model(agent='topic_intent'), [SystemMessage(content='s'), HumanMessage(content='1')])
        second = self.pending_id(self.model(), [SystemMessage(content='s'), HumanMessage(content='2')])
        self.store.write_index()
        index = json.loads((self.store.tasks_dir / 'index.json').read_text())
        self.assertEqual(index['pending_tasks'], 2)
        self.assertEqual(index['agents'], [{'agent': 'topic_intent', 'ids': [first]},
                                           {'agent': 'onpage:page-plan', 'ids': [second]}])
        self.assertTrue(list(self.store.runs_dir.glob('*.json')))

    def test_store_root_defaults_to_seo_output_dir(self):
        with patch.dict(os.environ, {'SEO_OUTPUT_DIR': str(self.root)}):
            self.assertEqual(HarnessTaskStore().tasks_dir, self.root / 'tasks')

    def test_prompt_path_for_label(self):
        self.assertEqual(prompt_path_for_label('keyword_research:business-profile'),
                         'shared/config/prompts/keyword_research/business-profile/SKILL.md')
        self.assertEqual(prompt_path_for_label('topic_intent'), 'shared/config/prompts/gap_workers/topic-intent/SKILL.md')
        self.assertIsNone(prompt_path_for_label('mystery'))


class ProviderSelectionTests(unittest.TestCase):
    def test_default_follows_the_openrouter_key(self):
        self.assertEqual(selected_provider({'OPENROUTER_API_KEY': 'k'}), 'openrouter')
        self.assertEqual(selected_provider({}), 'harness')
        self.assertEqual(selected_provider({'SEO_LLM_PROVIDER': 'codex-cli'}), 'codex_cli')
        with self.assertRaises(ValueError):
            selected_provider({'SEO_LLM_PROVIDER': 'gpt'})

    def test_ready(self):
        self.assertEqual(llm_provider_ready({}), (True, 'harness'))
        self.assertFalse(llm_provider_ready({'SEO_LLM_PROVIDER': 'openrouter'})[0])
        self.assertEqual(llm_provider_unready_reason('custom', {'SEO_LLM_PROVIDER': 'openrouter'}), 'custom')
        self.assertFalse(llm_provider_ready({'SEO_LLM_PROVIDER': 'claude_cli', 'PATH': '/nonexistent'})[0])

    def test_factory_dispatches_without_an_api_key(self):
        with patch.dict(os.environ, {'SEO_LLM_PROVIDER': 'harness'}, clear=True):
            model = ChatModelFactory().create('mid', label='evals:x', max_tokens=100)
        self.assertEqual((type(model).__name__, model.agent, model.tier_hint, model.max_tokens, len(model.callbacks)),
                         ('HarnessChatModel', 'evals:x', 'mid', 100, 2))
        with patch.dict(os.environ, {'SEO_LLM_PROVIDER': 'claude_cli'}, clear=True):
            model = ChatModelFactory().create('small', label='onpage:x')
        self.assertEqual((type(model).__name__, model.model_name), ('ClaudeCliChatModel', 'haiku'))
        with patch.dict(os.environ, {'SEO_LLM_PROVIDER': 'openrouter'}, clear=True), self.assertRaises(RuntimeError):
            ChatModelFactory().create('mid')


class TasksCliTests(HarnessCase):
    def make_pending(self):
        bound = with_json_schema(self.model(), SCHEMA, 'x')
        id = self.pending_id(bound, [SystemMessage(content='s'), HumanMessage(content='{}')])
        self.store.write_index()
        return id

    def test_check_reports_missing_and_schema_errors_then_passes(self):
        id = self.make_pending()
        client = Path(self.temp.name)
        with patch('builtins.print') as printed:
            self.assertEqual(harness_tasks_cli.main(['check', str(client)]), 1)
        self.assertIn('missing', ' '.join(str(c) for c in printed.call_args_list))
        self.answer(id, {'title': 'ab'})
        with patch('builtins.print') as printed:
            self.assertEqual(harness_tasks_cli.main(['check', str(self.root)]), 1)
        self.assertIn('title', ' '.join(str(c) for c in printed.call_args_list))
        self.answer(id, {'title': 'Rings'})
        with patch('builtins.print'):
            self.assertEqual(harness_tasks_cli.main(['check', str(client)]), 0)
            self.assertEqual(harness_tasks_cli.main(['list', str(client)]), 0)

    def test_prune_keeps_answers_of_recent_runs(self):
        id = self.make_pending()
        self.answer(id, {'title': 'Rings'})
        self.answer('0' * 32, {'title': 'old answer'})
        runs = self.store.runs_dir
        (runs / '00000000-000000-0000.json').write_text(json.dumps({'ids': ['0' * 32]}))
        with patch('builtins.print'):
            self.assertEqual(harness_tasks_cli.main(['prune', str(self.root), '--keep-runs', '1']), 0)
        self.assertTrue(self.store.answer_path(id).exists())
        self.assertFalse(self.store.answer_path('0' * 32).exists())
        self.assertFalse((runs / '00000000-000000-0000.json').exists())
        self.assertTrue(list(self.store.prompts_dir.glob('*.md')))


if __name__ == '__main__':
    unittest.main()

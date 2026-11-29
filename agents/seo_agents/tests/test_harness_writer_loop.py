"""ValidatedSkillWriter under the harness provider: one task per round, repair attempts become new tasks with history."""

import json
from pathlib import Path
import tempfile
import unittest

from seo_agents.external_service_clients.llm_providers.harness_chat_model import HarnessChatModel
from seo_agents.external_service_clients.llm_providers.harness_task_protocol import (
    PENDING_REGISTRY, HarnessTaskStore, PendingLlmTask)
from seo_agents.external_service_clients.openrouter_llm.validated_skill_writer import ValidatedSkillWriter


class FakeWriter(ValidatedSkillWriter):
    label_prefix = 'onpage'

    def load_skill(self, name):
        return 'Write a page title.', {}

    def skill_ladder(self, name):
        return ['small', 'small', 'mid']

    def failure(self, skill, errors):
        return RuntimeError('rejected: ' + '; '.join(errors))


def validate(answer):
    if len(answer.get('title') or '') < 5:
        raise ValueError('title: ' + str(len(answer.get('title') or '')) + ' chars, needs 5+')
    return answer


class HarnessWriterLoopTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = HarnessTaskStore(Path(self.temp.name))
        PENDING_REGISTRY.clear()
        self.writer = FakeWriter(lambda tier, label: HarnessChatModel(store=self.store, agent=label, tier_hint=tier))

    def tearDown(self):
        PENDING_REGISTRY.clear()
        self.temp.cleanup()

    def round(self):
        PENDING_REGISTRY.clear()
        try:
            return self.writer.write('page-plan', {'page': '/rings'}, validate)
        except PendingLlmTask as pending:
            return pending

    def answer(self, id, answer):
        self.store.answers_dir.mkdir(parents=True, exist_ok=True)
        self.store.answer_path(id).write_text(json.dumps({'id': id, 'answer': answer}))

    def test_three_rounds_pending_repair_then_valid(self):
        first = self.round()
        self.assertIsInstance(first, PendingLlmTask)
        self.assertEqual(PENDING_REGISTRY.ids(), [first.task_id])
        self.assertEqual(len(list(self.store.tasks_dir.glob('*.json'))), 1)

        self.answer(first.task_id, {'title': 'Ring'})
        second = self.round()
        self.assertIsInstance(second, PendingLlmTask)
        self.assertNotEqual(second.task_id, first.task_id)
        task = json.loads(self.store.task_path(second.task_id).read_text())
        self.assertEqual(task['attempt'], 2)
        self.assertEqual(task['agent'], 'onpage:page-plan')
        self.assertEqual(json.loads(task['history'][0]['answer']), {'title': 'Ring'})
        self.assertIn('title: 4 chars', task['history'][0]['feedback'])

        self.answer(second.task_id, {'title': 'Rings for every day'})
        answer, meta = self.round()
        self.assertEqual(answer, {'title': 'Rings for every day'})
        self.assertEqual(meta['attempts'], 2)
        self.assertEqual(PENDING_REGISTRY.count(), 0)


if __name__ == '__main__':
    unittest.main()

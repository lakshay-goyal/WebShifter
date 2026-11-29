"""HarnessChatModel: a LangChain chat model whose answers come from the host agent through task files.

A hit (answers/<id>.json exists) returns the answer as an AIMessage with zero usage and
response_metadata {'provider': 'harness', 'cached': True}. A miss writes tasks/<id>.json, adds the id to
PENDING_REGISTRY and raises PendingLlmTask; past SEO_HARNESS_MAX_TASKS_PER_ROUND new misses raise without a file.
"""

from __future__ import annotations

import re
from typing import Any

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from pydantic import ConfigDict, Field

from seo_agents.external_service_clients.llm_providers.harness_task_protocol import (
    PENDING_REGISTRY, HarnessTask, HarnessTaskStore, PendingLlmTask)
from seo_agents.external_service_clients.openrouter_llm.model_reply_json_parsing import content_text
from seo_agents.shared.learnings.lesson_store import prompt_preamble
from seo_agents.utils.config import setting_int

ROLE_NAMES = {'human': 'human', 'ai': 'ai', 'system': 'system', 'tool': 'tool'}

# Label prefix -> prompt folder (relative to the seo_agents package).
LABEL_PROMPT_FOLDERS = {'onpage': 'onpage', 'keyword_research': 'keyword_research', 'offpage': 'offpage',
                        'evals': 'evals'}
PROMPTS_PACKAGE_PATH = 'shared/config/prompts'


def prompt_path_for_label(label):
    """'onpage:page-plan' -> 'shared/config/prompts/onpage/page-plan/SKILL.md'; a gap task name ('topic_intent')
    through TASK_SKILL -> the gap_workers SKILL.md; None for an unknown label."""
    if not label:
        return None
    prefix, _, skill = str(label).partition(':')
    if skill and prefix in LABEL_PROMPT_FOLDERS:
        return PROMPTS_PACKAGE_PATH + '/' + LABEL_PROMPT_FOLDERS[prefix] + '/' + skill + '/SKILL.md'
    # Gap task names map to their skill folder like TASK_SKILL in gap_task_prompts.py ('topic_intent' -> topic-intent);
    # external_service_clients may import only shared/, so the folder is looked up instead of imported.
    from seo_agents.shared.config.prompts import GAP_WORKER_PROMPTS_DIR
    name = str(label).replace('_', '-')
    if re.fullmatch(r'[a-z0-9-]+', name) and (GAP_WORKER_PROMPTS_DIR / name / 'SKILL.md').is_file():
        return PROMPTS_PACKAGE_PATH + '/gap_workers/' + name + '/SKILL.md'
    return None


def message_text(message):
    return str(content_text(message.content) or '')


def split_system(messages):
    """(system text, [[role, text], ...]) - the first SystemMessage (cache_control blocks flattened to text) and every
    other turn in order."""
    system, turns = None, []
    for message in messages:
        if system is None and isinstance(message, SystemMessage):
            system = message_text(message)
            continue
        turns.append([ROLE_NAMES.get(message.type, message.type), message_text(message)])
    return system or '', turns


def bound_schema(kwargs):
    response_format = kwargs.get('response_format') or {}
    if not isinstance(response_format, dict):
        return None
    return (response_format.get('json_schema') or {}).get('schema')


def max_tasks_per_round():
    try:
        return setting_int('SEO_HARNESS_MAX_TASKS_PER_ROUND', empty_means_default=True) or 0
    except ValueError:
        return 200


class HarnessChatModel(BaseChatModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)

    store: Any = Field(default_factory=HarnessTaskStore)
    agent: str = 'unknown'
    tier_hint: str = 'default'
    temperature: float = 0
    max_tokens: int | None = None
    variant: int = 0
    model_name: str = 'harness/host-agent'  # not anthropic/ or google/: cached_system_message sends plain text
    supports_sampled_votes: bool = False

    @property
    def _llm_type(self):
        return 'seo-harness'

    @property
    def _identifying_params(self):
        return {'model_name': self.model_name, 'agent': self.agent}

    def build_task(self, messages, **kwargs):
        system, turns = split_system(messages)
        system = prompt_preamble(self.agent, getattr(self.store, 'root', None)) + system   # E7 prompt lessons
        return HarnessTask.build(agent=self.agent, system=system, turns=turns, schema=bound_schema(kwargs),
                                 tier_hint=self.tier_hint, temperature_hint=self.temperature,
                                 prompt_path=prompt_path_for_label(self.agent), max_output_tokens=self.max_tokens,
                                 variant=self.variant)

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        task = self.build_task(messages, **kwargs)
        answer = self.store.read_answer(task.id)
        if answer is None:
            cap = max_tasks_per_round()
            if cap and PENDING_REGISTRY.count() >= cap and task.id not in PENDING_REGISTRY.ids():
                PENDING_REGISTRY.note_deferred()
                raise PendingLlmTask(task.id, deferred=True)
            self.store.write_task(task)
            PENDING_REGISTRY.add(task.id, task.agent)
            raise PendingLlmTask(task.id)
        message = AIMessage(content=answer,
                            usage_metadata={'input_tokens': 0, 'output_tokens': 0, 'total_tokens': 0},
                            response_metadata={'provider': 'harness', 'cached': True, 'task_id': task.id,
                                               'finish_reason': 'stop'})
        return ChatResult(generations=[ChatGeneration(message=message)])

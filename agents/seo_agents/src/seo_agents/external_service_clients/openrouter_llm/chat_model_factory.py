"""Build a LangChain chat model for a tier (OpenRouter, OpenAI-compatible) with usage tracking and run-log
recording attached (two LangChain callbacks: UsageTracker and ModelCallEventRecorder).

Settings (utils/config.py; an environment variable of the same name overrides each) and the credential:
  OPENROUTER_API_KEY (credential), OPENROUTER_BASE_URL, OPENROUTER_MAX_TOKENS
  OPENROUTER_MODEL / OPENROUTER_<TIER>_MODEL          model per tier
  OPENROUTER_REASONING_EFFORT                         global effort; never forces none/minimal on mid/large/escalation
  OPENROUTER_<TIER>_REASONING_EFFORT                  per-tier effort (SMALL, HAIKU, MID, LARGE, DEFAULT)
  SEO_LLM_PROVIDER                                    harness | claude_cli | codex_cli | openrouter (llm_providers/);
                                                      only the openrouter branch needs OPENROUTER_API_KEY
"""

from __future__ import annotations

from seo_agents.shared.config.llm_model_settings import DEFAULT_TIMEOUT_SECONDS, DEFAULT_TRANSPORT_RETRIES
from seo_agents.external_service_clients.llm_providers.llm_provider_selection import selected_provider
from seo_agents.external_service_clients.openrouter_llm.model_call_event_recorder import ModelCallEventRecorder
from seo_agents.external_service_clients.openrouter_llm.model_tier_selection import model_for_tier, reasoning_effort_for
from seo_agents.external_service_clients.openrouter_llm.token_usage_tracking import UsageTracker
from seo_agents.shared.precondition_verifiers.environment_verifier import EnvironmentVerifier
from seo_agents.utils.config import setting_text


class ChatModelFactory:
    """`ChatModelFactory().create('mid', label='onpage:page-plan')` -> a ready ChatOpenAI client."""

    def __init__(self, verifier=None, usage_tracker_factory=None, model_call_event_recorder_factory=None):
        """verifier: OPENROUTER_API_KEY / OPENROUTER_MAX_TOKENS checks (EnvironmentVerifier, stateless: it reads
        the environment at call time, so one instance serves every create()); usage_tracker_factory(model, tier, label):
        the callback that records token usage (UsageTracker), built anew for every model;
        model_call_event_recorder_factory(model, tier, label): the callback that writes each call to the agent run
        log as a 'model_call' span (ModelCallEventRecorder), also built anew for every model."""
        self.verifier = verifier or EnvironmentVerifier()
        self.usage_tracker_factory = usage_tracker_factory or UsageTracker
        self.model_call_event_recorder_factory = model_call_event_recorder_factory or ModelCallEventRecorder

    def create(self, tier='default', *, max_tokens=None, reasoning_effort=None, label=None, temperature=0,
               escalation=False, max_retries=DEFAULT_TRANSPORT_RETRIES, timeout=DEFAULT_TIMEOUT_SECONDS):
        provider = selected_provider()
        if provider != 'openrouter':
            return self.create_non_openrouter(provider, tier, max_tokens=max_tokens, label=label,
                                              temperature=temperature, timeout=timeout)
        # Plain RuntimeError: callers record 'RuntimeError: OPENROUTER_API_KEY not set' and classify it as 'auth'.
        api_key = self.verifier.require('OPENROUTER_API_KEY', 'OPENROUTER_API_KEY not set', error=RuntimeError)
        from langchain_openai import ChatOpenAI
        model = model_for_tier(tier)
        base_url = setting_text('OPENROUTER_BASE_URL')
        max_tokens = self.verifier.positive_int('OPENROUTER_MAX_TOKENS', max_tokens)
        effort = reasoning_effort_for(tier, model, explicit=reasoning_effort, escalation=escalation)
        options = {} if effort == 'default' else {'extra_body': {'reasoning': {'effort': effort}}}
        return ChatOpenAI(model=model, api_key=api_key, base_url=base_url, temperature=temperature,
                          timeout=timeout, max_retries=max_retries, max_tokens=max_tokens,
                          callbacks=[self.usage_tracker_factory(model, tier, label),
                                     self.model_call_event_recorder_factory(model, tier, label)], **options)

    def create_non_openrouter(self, provider, tier, *, max_tokens=None, label=None, temperature=0, timeout=None):
        """harness / claude_cli / codex_cli: a BaseChatModel with the same two callbacks, label, tier and max_tokens."""
        if provider == 'harness':
            from seo_agents.external_service_clients.llm_providers.harness_chat_model import HarnessChatModel
            model_cls, model = HarnessChatModel, 'harness/host-agent'
            options = {}
        else:
            from seo_agents.external_service_clients.llm_providers.cli_chat_models import (
                ClaudeCliChatModel, CodexCliChatModel, cli_model_for_tier)
            model_cls = ClaudeCliChatModel if provider == 'claude_cli' else CodexCliChatModel
            model = cli_model_for_tier(provider, tier)
            options = {'model_name': model}
        callbacks = [self.usage_tracker_factory(model or provider, tier, label),
                     self.model_call_event_recorder_factory(model or provider, tier, label)]
        return model_cls(agent=label or 'unknown', tier_hint=tier, temperature=temperature, max_tokens=max_tokens,
                         callbacks=callbacks, **options)


def get_chat_model(tier='default', *, max_tokens=None, reasoning_effort=None, label=None, temperature=0, escalation=False,
                   max_retries=DEFAULT_TRANSPORT_RETRIES, timeout=DEFAULT_TIMEOUT_SECONDS):
    """Function form of `ChatModelFactory().create(...)`."""
    return ChatModelFactory().create(tier, max_tokens=max_tokens, reasoning_effort=reasoning_effort, label=label,
                                     temperature=temperature, escalation=escalation, max_retries=max_retries,
                                     timeout=timeout)

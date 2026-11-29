"""Which model provider answers the model calls (setting SEO_LLM_PROVIDER).

    harness     every call becomes a task file the host agent answers (docs/harness-task-protocol.md); no key needed
    claude_cli  `claude -p` subprocess per call (unattended runs: cron, CI)
    codex_cli   `codex exec` subprocess per call
    openrouter  ChatOpenAI against OpenRouter (needs OPENROUTER_API_KEY)

Default (SEO_LLM_PROVIDER unset or empty): openrouter when OPENROUTER_API_KEY is set, else harness.
"""

from __future__ import annotations

import os
import shutil

from seo_agents.shared.errors.exceptions import ConfigurationError
from seo_agents.utils.config import setting_text
from seo_agents.utils.env_config import openrouter_api_key

PROVIDERS = ('harness', 'claude_cli', 'codex_cli', 'openrouter')
CLI_EXECUTABLES = {'claude_cli': 'claude', 'codex_cli': 'codex'}


class UnknownLlmProvider(ValueError):
    pass


def selected_provider(environment=None) -> str:
    """The configured provider name; ValueError (UnknownLlmProvider) for a value outside PROVIDERS."""
    environment = os.environ if environment is None else environment
    value = (setting_text('SEO_LLM_PROVIDER', empty_means_default=True, environment=environment) or '').strip().lower()
    if not value or value == 'auto':
        return 'openrouter' if (openrouter_api_key(environment) or '').strip() else 'harness'
    value = value.replace('-', '_')
    if value not in PROVIDERS:
        raise UnknownLlmProvider('SEO_LLM_PROVIDER must be one of ' + ', '.join(PROVIDERS) + ' (got ' + repr(value) + ')')
    return value


def llm_provider_ready(environment=None) -> tuple[bool, str]:
    """(True, provider) when model calls can be made; (False, reason) otherwise (replaces the OPENROUTER_API_KEY checks)."""
    environment = os.environ if environment is None else environment
    try:
        provider = selected_provider(environment)
    except UnknownLlmProvider as error:
        return False, str(error)
    if provider == 'openrouter':
        if not (openrouter_api_key(environment) or '').strip():
            return False, 'OPENROUTER_API_KEY is not set (SEO_LLM_PROVIDER=openrouter)'
        return True, provider
    if provider in CLI_EXECUTABLES:
        executable = CLI_EXECUTABLES[provider]
        if shutil.which(executable, path=environment.get('PATH')) is None:
            return False, executable + ' is not on PATH (SEO_LLM_PROVIDER=' + provider + ')'
        return True, provider
    return True, provider


def llm_provider_unready_reason(openrouter_reason=None, environment=None):
    """None when model calls can be made, else the reason; openrouter_reason replaces the missing-key reason so
    callers keep their own OPENROUTER_API_KEY message."""
    ready, reason = llm_provider_ready(environment)
    if ready:
        return None
    if openrouter_reason and reason.startswith('OPENROUTER_API_KEY'):
        return openrouter_reason
    return reason


def require_llm_provider(openrouter_reason=None, error=ConfigurationError):
    """Raise error(reason) unless a model provider is ready (the CLI form of llm_provider_unready_reason)."""
    reason = llm_provider_unready_reason(openrouter_reason)
    if reason:
        raise error(reason)


def is_harness(environment=None) -> bool:
    try:
        return selected_provider(environment) == 'harness'
    except UnknownLlmProvider:
        return False

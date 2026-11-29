"""What the pipeline needs to know about the model provider, without importing it at module load.

    llm_status()          (provider, ready, reason) of SEO_LLM_PROVIDER (external_service_clients/llm_providers)
    model_disabled()      True for SEO_LLM_PROVIDER=none: no model call is made anywhere
    pending_task_count()  harness tasks waiting for an answer in this process (0 without the harness provider)
    pending_by_agent()    {agent: [task ids]}
    clear_pending()       reset the registry at the start of a run
    write_task_index()    <output>/tasks/index.json + tasks/_runs/<run_id>.json, written at the end of EVERY run
                          (an empty index means nothing is pending; `tasks prune` relies on the run records)
"""

from __future__ import annotations

from seo_agents.utils.config import setting_text
from seo_agents.utils.env_config import openrouter_api_key

NO_MODEL_PROVIDER = 'none'


def configured_provider_text(environment=None):
    return (setting_text('SEO_LLM_PROVIDER', empty_means_default=True, environment=environment) or '').strip().lower()


def model_disabled(environment=None) -> bool:
    return configured_provider_text(environment) == NO_MODEL_PROVIDER


def llm_status(environment=None):
    """(provider, ready, reason). `reason` is the provider name when ready, else why no call can be made."""
    if model_disabled(environment):
        return NO_MODEL_PROVIDER, False, 'no model (SEO_LLM_PROVIDER=none)'
    try:
        from seo_agents.external_service_clients.llm_providers.llm_provider_selection import (llm_provider_ready,
                                                                                              selected_provider)
    except ImportError:
        has_key = bool((openrouter_api_key(environment) or '').strip())
        return 'openrouter', has_key, 'openrouter' if has_key else 'OPENROUTER_API_KEY is not set'
    ready, reason = llm_provider_ready(environment)
    try:
        provider = selected_provider(environment)
    except ValueError:
        provider = configured_provider_text(environment) or 'unknown'
    return provider, ready, reason


def pending_registry():
    try:
        from seo_agents.external_service_clients.llm_providers.harness_task_protocol import PENDING_REGISTRY
    except ImportError:
        return None
    return PENDING_REGISTRY


def clear_pending():
    """Forget the pending tasks of an earlier run in this process (called when a run starts)."""
    registry = pending_registry()
    if registry is not None:
        registry.clear()


def pending_task_count() -> int:
    registry = pending_registry()
    return registry.count() if registry is not None else 0


def pending_by_agent() -> dict:
    registry = pending_registry()
    return registry.by_agent() if registry is not None else {}


def write_task_index(output_root, tasks_dir):
    """tasks/index.json through the harness task store; None when the provider module is missing."""
    try:
        from seo_agents.external_service_clients.llm_providers.harness_task_protocol import HarnessTaskStore
    except ImportError:
        return None
    store = HarnessTaskStore(output_root)
    if not hasattr(store, 'write_index'):
        return None
    return store.write_index(tasks_dir)

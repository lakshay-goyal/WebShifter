"""Pluggable model providers (setting SEO_LLM_PROVIDER): harness | claude_cli | codex_cli | openrouter.

Files, in reading order:
    llm_provider_selection.py  selected_provider(), llm_provider_ready(), PROVIDERS
    harness_task_protocol.py   task-file protocol: HarnessTask, task_id(), HarnessTaskStore, PendingLlmTask,
                               PENDING_REGISTRY (docs/harness-task-protocol.md)
    harness_chat_model.py      HarnessChatModel: answers from answers/<id>.json, a miss becomes tasks/<id>.json
    cli_chat_models.py         ClaudeCliChatModel / CodexCliChatModel: one CLI subprocess per call
    harness_tasks_cli.py       `seo-agents tasks check|list|prune <path>`

openrouter_llm/chat_model_factory.py dispatches on selected_provider(); nothing is imported here on purpose.
"""

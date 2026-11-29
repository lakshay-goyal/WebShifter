# Harness task protocol (`SEO_LLM_PROVIDER=harness`)

With the harness provider the SEO agent makes no model calls itself. Each model call becomes a task file. The host
agent (Claude Code, Codex, OpenCode) answers the tasks and reruns the command. Answers are cached, so on each rerun
the stages that are already answered replay with no new work.

This is the default provider when `OPENROUTER_API_KEY` is not set. The code is in
`src/seo_agents/external_service_clients/llm_providers/`.

## The loop

1. Run the agent, for example `seo-agents local <client> --llm harness`.
2. Exit code `3` (`EXIT_PENDING`) means tasks are waiting. Exit `0` means the run finished, and
   `context/seo/run.json` then has `status: complete` and `pending_tasks: 0`. Reports from a pending round are
   provisional, so do not read them until `status` is `complete`.
3. Answer every task listed in `context/seo/tasks/index.json` (see below).
4. Run `seo-agents tasks check <client>` and fix every error it reports.
5. Rerun the same command. A run takes about 4-8 rounds: explore gaps, keyword business profile, ideation, repairs,
   on-page.

## Files (under `<client>/context/seo/`)

| Path | Written by | Content |
| --- | --- | --- |
| `tasks/index.json` | agent | the pending ids grouped by `agent`, in the order to answer them |
| `tasks/<id>.json` | agent | one task (schema below) |
| `tasks/_prompts/<sha256>.md` | agent | a shared system prompt, stored once and referenced by `system_ref` |
| `tasks/_runs/<run_id>.json` | agent | the ids a run used (read by `tasks prune`) |
| `answers/<id>.json` | **host agent** | `{"id": "<id>", "answer": {...}}` |

`index.json`:

```json
{"protocol": 1, "run_id": "20261129-141203-ab12", "pending_tasks": 2, "deferred_tasks": 0,
 "answers_dir": "../answers",
 "agents": [{"agent": "topic_intent", "ids": ["9f2c..."]}, {"agent": "onpage:page-plan", "ids": ["41aa..."]}]}
```

A task file:

```json
{"protocol": 1, "id": "9f2c...e1", "agent": "onpage:page-plan", "tier_hint": "mid", "temperature_hint": 0.3,
 "prompt_path": "shared/config/prompts/onpage/page-plan/SKILL.md", "system_ref": "_prompts/4be1...md",
 "input": {"packet": {"page": {"url": "/collections/rings"}}},
 "output_schema": {"type": "object", "required": ["title", "meta_description", "h1"], "properties": {}},
 "attempt": 2,
 "history": [{"answer": "{\"title\": \"Rings\"}", "feedback": "title: 5 chars, needs 30-60"}],
 "variant": 0, "max_output_tokens": 32768, "created_at": "2026-11-29T14:12:03Z", "run_id": "20261129-141203-ab12"}
```

## How to answer one task

For each id in `index.json`, in the order listed:

1. Read `tasks/<id>.json`.
2. Read the system prompt at `tasks/<system_ref>`. It is the skill text: the role, the rules and the output format.
   Follow it exactly. `prompt_path` names the source SKILL.md inside the package, for reference only.
3. Treat `input.packet` as the only evidence. Do not invent facts that are not in the packet.
4. When `history` is not empty, an earlier answer was rejected. Each entry gives the rejected `answer` and the
   validator `feedback`. Write a new answer that fixes every point in the feedback.
5. When `output_schema` is set, `answer` must be a JSON object that validates against it. When it is `null`,
   `answer` may be a string.
6. Write `answers/<id>.json` as `{"id": "<id>", "answer": <object or string>}`. Write only that file and never edit
   the task files.

`tier_hint` and `temperature_hint` are hints only: you answer as one model. A task with no answer is created again
on the next run. Answering a task changes nothing else in it.

## Rules

- Task ids are content addresses: `sha256(canonical_json([protocol, agent, system_sha, input_messages,
  output_schema, variant]))[:32]`. The same question always gets the same id, so an answer is reused on every later
  run. A repair attempt adds turns and therefore gets a new id.
- The answers folder is the cache and is never cleared automatically. `seo-agents tasks prune <client>
  [--keep-runs N] [--dry-run]` removes answers, tasks and prompts that none of the last N runs (default 5) used.
- One round writes at most `SEO_HARNESS_MAX_TASKS_PER_ROUND` (200) new tasks. Calls past the cap are counted as
  `deferred_tasks` and are created in the next round.
- Self-consistency votes are off under the harness provider: one host model answering three times proves nothing.
  The gap workers record `votes: 1, agreement: null`.

## Helper commands

- `seo-agents tasks list <client> [--json]`: the pending tasks, with attempt, prompt and answered state.
- `seo-agents tasks check <client> [--json]`: checks every pending answer against its `output_schema` with
  `jsonschema`. It exits 1 if any answer is missing or invalid and prints `<path>: <message>` for each error, so you
  can fix structural errors before rerunning. Semantic validator failures still cost one round each, and they come
  back as a new task with `history`.
- `seo-agents tasks prune <client> [--keep-runs N] [--dry-run]`.

`<client>` can also be the `context/seo` folder itself.

## Other providers

`SEO_LLM_PROVIDER=claude_cli` or `codex_cli` runs `claude -p` or `codex exec` once per call, for unattended runs such
as cron or CI. The settings are `SEO_LLM_CLI_TIMEOUT`, `SEO_LLM_CLI_CONCURRENCY`, `SEO_CLAUDE_CLI_MODELS` and
`SEO_CODEX_CLI_MODELS`. `openrouter` is the HTTP client and needs `OPENROUTER_API_KEY`. Inside a host agent use the
harness provider: a nested CLI session costs a full context load on every call.

---
name: ss-find-component
description: Find existing ecommerce design-system contracts by ID, name or alias. Use when locating or checking availability of a component; do not use for implementation or platform API questions.
---
# Find Component

Run commands from the design-system repository root. Read AGENTS.md and Home if not already loaded.

Inputs: A component name or task.

```sh
python3 tools/find.py "QUERY"
```

Return matched IDs and contract paths. Stop on ambiguity; report a missing contract honestly. Read only the chosen contract and its selected dependencies when needed.

Use guides/Agent Context Loading - Workflow.md for staged reads. Report selected IDs, source paths and unresolved facts. Do not read the whole vault or treat illustrative business data as live.

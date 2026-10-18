---
name: ss-validate-ui
description: Verify design-system UI states, accessibility and adoption. Use for testing changed components, page composition or theme behavior; no claim of live platform certification from static checks.
---
# Validate Ui

Run commands from the design-system repository root. Read AGENTS.md and Home if not already loaded.

Inputs: Changed IDs, theme and runtime surface.

```sh
python3 tools/context.py --id purchase-panel --stage verification --workflow validate-ui
```

Read the verification guide and selected contracts. Build and validate; run relevant browser and platform flows. Report exact evidence and pending manual/assistive technology work. Raw QA lookup is explicit through find.py --text --mode qa.

Use guides/Agent Context Loading - Workflow.md for staged reads. Report selected IDs, source paths and unresolved facts. Do not read the whole vault or treat illustrative business data as live.

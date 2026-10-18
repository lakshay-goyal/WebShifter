---
name: ss-modify-theme
description: Locate and change ecommerce theme tokens or CSS ownership. Use for client branding, colors, spacing, radius and density; exclude changes to interaction semantics.
---
# Modify Theme

Run commands from the design-system repository root. Read AGENTS.md and Home if not already loaded.

Inputs: Style property, brand, mode and density.

```sh
python3 tools/find_style.py "action color" --brand agency-default --mode dark
```

Read only returned canonical sources and the token/tenant guides from context.py --workflow modify-theme. Prefer semantic theme overrides. Preserve contrast and focus; build and run applicable visual checks. Never edit compiled CSS.

Use guides/Agent Context Loading - Workflow.md for staged reads. Report selected IDs, source paths and unresolved facts. Do not read the whole vault or treat illustrative business data as live.

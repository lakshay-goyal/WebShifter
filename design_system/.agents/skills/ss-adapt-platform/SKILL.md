---
name: ss-adapt-platform
description: Adapt selected ecommerce contracts to a known client platform and surface. Use for Shopify, WordPress, Odoo or React integration planning; do not invent runtime API compatibility from HTML.
---
# Adapt Platform

Run commands from the design-system repository root. Read AGENTS.md and Home if not already loaded.

Inputs: Platform/version/surface, selected IDs, client manifest and linked platform-vault notes.

```sh
python3 tools/context.py --id product-page --workflow adapt-platform --platform shopify --stage planning
```

Read the selected adapter and status plus linked platform-vault evidence. Resolve unspecified platforms and missing runtime facts before dependent implementation. Preserve native routing, authorization, persistence and accessibility. Document departures; guidance is not a shipped integration.

Use guides/Agent Context Loading - Workflow.md for staged reads. Report selected IDs, source paths and unresolved facts. Do not read the whole vault or treat illustrative business data as live.

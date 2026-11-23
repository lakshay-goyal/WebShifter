---
name: ss-build-page
description: Plan and assemble a client ecommerce page from this vault. Use when building storefront screens from reusable contracts, after the project platform and surface are known.
---
# Build Page

Run commands from the design-system repository root. Read AGENTS.md and Home if not already loaded.

Inputs: Client brief, screen inventory, platform/version/surface, system version and theme.

```sh
python3 tools/context.py --id product-page --stage planning --workflow build-page
```

Record reuse/variant/adapter/missing inventory. Read the listed contracts and shared guide. Then request implementation stage for the actual IDs or client manifest. Build reusable components before pages; integrate real data through the platform adapter.

Use guides/Agent Context Loading - Workflow.md for staged reads. Report selected IDs, source paths and unresolved facts. Do not read the whole vault or treat illustrative business data as live.

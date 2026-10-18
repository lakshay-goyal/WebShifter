---
name: ss-add-component
description: Add or improve reusable central design-system contracts and metadata. Use for contributions to this vault; exclude one-off client branding changes.
---
# Add Component

Run commands from the design-system repository root. Read AGENTS.md and Home if not already loaded.

Inputs: Repeated user need, proposed ID and existing alternatives.

```sh
python3 tools/context.py --workflow add-component --stage planning
```

Read the contribution guide and authoring template. Check existing IDs first. Preserve unique anatomy, behavior and accessibility requirements. Edit per-reference metadata, never generated catalogs. Update router, build, validate and changelog.

Use guides/Agent Context Loading - Workflow.md for staged reads. Report selected IDs, source paths and unresolved facts. Do not read the whole vault or treat illustrative business data as live.

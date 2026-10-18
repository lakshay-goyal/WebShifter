# Use a platform vault with the design system

[Guides](Agent%20Workflows%20-%20Overview.md) · [Adapter router](../adapters/Platform%20Adapters%20-%20Overview.md)

The two vaults answer different questions. This vault defines appearance, anatomy and interaction expectations. A Shopify or WordPress vault defines the version-specific platform APIs, editor structure, lifecycle and restrictions. The project brief decides what the client needs.

## Minimal context loading

1. Read the project manifest for version, surface and linked platform notes.
2. Read this vault’s router and the selected adapter.
3. Select IDs with `tools/find.py`; use `tools/context.py --stage planning --workflow adapt-platform` to load only their contracts and dependencies. See [staged loading](Agent%20Context%20Loading%20-%20Workflow.md).
4. Read only the platform notes required by those units: rendering, assets, editor settings, forms and the specific data API.
5. Record unresolved facts before implementation; confirm them against the actual runtime or official versioned documentation.

Use a configurable filesystem path in the project manifest. Avoid absolute paths tied to the agency computer inside reusable contracts. Markdown links to another vault are useful for humans, but agents should also receive explicit paths and note names. No Obsidian cross-vault plugin is required.

## Conflict resolution

| Conflict | Resolution |
| --- | --- |
| Platform cannot accept custom CSS | Map semantic intent into supported native properties; document visual limits. |
| Client font has no license | Use the approved fallback until a licensed asset is supplied. |
| Existing theme already implements a component | Inspect it; reuse or adapt when it meets the contract rather than replacing blindly. |
| Project requires different anatomy | Name and document a project variant; propose a core addition if broadly reusable. |
| Newer platform docs disagree with an old adapter note | Follow verified version-specific runtime behavior; update the adapter note and date. |

Neither vault automatically edits client projects. Keep platform facts, central design decisions and client exceptions in their respective authorities. The manifest links the three.

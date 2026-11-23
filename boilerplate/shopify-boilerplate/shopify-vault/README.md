---
title: "Open this Obsidian vault"
type: "hub"
updated: "2026-11-06"
status: "guidance"
summary: "Open shopify-vault as an Obsidian vault or read the Markdown directly."
sources: []
repo_paths: []
tags: ["shopify", "readme"]
api_versions: []
---

# Open this Obsidian vault

Open the **`shopify-vault` folder** using Obsidian's “Open folder as vault.” Start at [[00-Start/Home]] or [[index]]. The notes work as plain Markdown with wikilinks; no community plugins are required.

The service map is also available as `Shopify Service Map.canvas`. The source archive is excluded from normal Obsidian search/graph settings so implementation navigation stays useful. Read [[90-Sources/Source Registry]] to find exact archived pages.

From the repository root:

```sh
python3 shopify-vault/tools/wiki.py search "variant"
python3 shopify-vault/tools/wiki.py lint --strict
python3 shopify-vault/tools/wiki.py repo-audit
```

This is a dated, curated synthesis matched to the actual Shopify starter. It does not claim complete coverage of all Shopify documentation or replace live schema verification. The unresolved Typebot reference is recorded in [[01-Repository/Template Identity]].

For agent behavior and future ingestion, read [[AGENTS]] and [[00-Start/Maintenance]]. For what remains unimplemented/unactivated, read [[01-Repository/Capability Matrix]] and [[01-Repository/Consistency Register]].

## Related notes

[[00-Start/Home]] · [[00-Start/Maintenance]] · [[90-Sources/Source Registry]]

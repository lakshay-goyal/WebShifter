---
title: "Open this Obsidian vault"
type: "hub"
updated: "2026-11-08"
status: "guidance"
summary: "Open wordpress-vault as an Obsidian vault; begin at Home and use the task router."
sources: []
repo_paths: []
tags: ["wordpress", "readme"]
api_versions: []
---

# Open this Obsidian vault

Open **wordpress-vault/** through Obsidian's “Open folder as vault,” then read [[00-Start/Home]]. This layout takes inspiration from the existing sibling Shopify vault, including numbered folders, task routing, capability/version/consistency registers, a Canvas, provenance, and a standard-library CLI.

```sh
python3 wordpress-vault/tools/wiki.py search "checkout"
python3 wordpress-vault/tools/wiki.py lint --strict
python3 wordpress-vault/tools/wiki.py repo-audit
```

Read [[AGENTS]] for maintenance rules, [[index]] for all notes, and [[00-Start/Coverage and Freshness]] for research limits. All 26 real service modules are mapped; `_template` is a scaffold rather than a 27th service. The implementation baseline is native WordPress, with optional WooCommerce, headless, and AI integrations.

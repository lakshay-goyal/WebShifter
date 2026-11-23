---
title: "Maintain the persistent wiki"
type: "policy"
updated: "2026-11-06"
status: "guidance"
summary: "Dependency-free ingest, query, lint, source integrity, repository drift, and update workflows."
sources: []
repo_paths: []
tags: ["shopify", "start"]
api_versions: []
---

# Maintain the persistent wiki

## Commands from repository root

```sh
python3 shopify-vault/tools/wiki.py search "cart identity"
python3 shopify-vault/tools/wiki.py lint --strict
python3 shopify-vault/tools/wiki.py repo-audit
python3 shopify-vault/tools/wiki.py capture --ids hydrogen-data,hydrogen-account
```

The tool uses Python's standard library and needs no Obsidian plugin, embeddings, API key, or extra package install. Search ranks compiled notes, excluding raw content. Lint checks required frontmatter, wiki/Markdown links, source references, repo paths, Home reachability/orphans, and SHA-256 source integrity. `repo-audit` compares packages/scripts and tracked non-vault files with the dated baseline; drift is a review signal, not permission to rewrite the app.

## Ingest an official Shopify source

1. Identify a real official page from Shopify navigation/reference, assign a stable source ID in `source-catalog.json`, and record why it is relevant. Keep versioned URLs when available.
2. Run `capture --ids <id>`; the tool fetches the official `.md` response, validates host/content, records URL/date/hash, and writes a new immutable dated snapshot. Same-day successful captures are skipped; choose a new legitimate capture date for later refreshes.
3. Read the relevant content, inspect requested versus canonical/API version, and compare against existing notes/code. Downloaded does not mean fully reviewed. Keep `review_depth` and `review_scope` accurate in the manifest/source dossier.
4. Create/update the source dossier and affected topic/entity/playbook notes. State the exact rule, local consequence, activation, failure cases, and evidence. Contradictions go into the consistency register; unresolved details go into coverage gaps.
5. Update [[index]] and [[90-Sources/Source Registry]], append [[log]], and run strict lint.

Capture alone does **not** synthesize or update notes. An agent must perform steps 3–5. Do not overwrite raw bytes or “fix” a source snapshot. Keep failed-attempt metadata and record replacement captures; hashes verify successful artifacts. The source registry metadata is mutable bookkeeping; the source files are immutable evidence.

## Answer a query

Read index/task router, retrieve a small relevant note set, and inspect cited source sections for exact or stale details. Distinguish repo observation, Shopify contract, engineering recommendation, and open gap. Cite note/source evidence. File a reusable answer/decision in an appropriate folder, update backlinks/index, and append a query/decision entry to the log.

## Lint and refresh

Review contradictions, source API versions/redirects, stale notes, broken references, missing concepts, inaccurate activation claims, and unreviewed gaps. `repo-audit` detects drift but not semantic correctness, new untracked files, runtime behavior, live merchant settings, or URL availability. Strict lint does not validate every external link or parse every schema.

Refresh active topics monthly, before quarterly migrations/releases, and immediately when code/docs disagree. Read the changed source, update every dependent note, record supersession/decision, and keep prior snapshots. Never change historical dates to make knowledge look fresh.

After an intentional repo change, record a new dated baseline via `repo-audit --snapshot` only after reviewing the drift. The tool refuses to replace a different same-day baseline. Keep private client data outside this boilerplate vault.

## Related notes

[[AGENTS]] · [[00-Start/Coverage and Freshness]] · [[90-Sources/Source Registry]] · [[01-Repository/Consistency Register]] · [[log]]

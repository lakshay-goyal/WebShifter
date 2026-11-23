---
title: "Wiki maintenance workflows"
type: "policy"
updated: "2026-11-08"
status: "guidance"
summary: "Use the same ingest/query/lint loop as the Shopify vault, with WordPress-specific evidence."
sources: []
repo_paths: []
tags: ["wordpress", "00-start"]
api_versions: []
---

# Wiki maintenance workflows

## Read/search

```sh
python3 wordpress-vault/tools/wiki.py search "retention"
python3 wordpress-vault/tools/wiki.py search "checkout" --limit 8
python3 wordpress-vault/tools/wiki.py repo-audit
```

Search covers compiled Markdown, excluding raw/tool/settings directories. `repo-audit` compares current source hashes/dependency metadata with the newest immutable snapshot. It includes new source files under known source roots, not only Git-tracked files; unrelated runtime/vendor/uploads/dump content is excluded. New source roots need an explicit inventory-tool update.

## Ingest or refresh a web source

1. Add a stable ID and primary URL to `source-catalog.json` if new.
2. Capture selected IDs:

```sh
python3 wordpress-vault/tools/wiki.py capture --ids rest-auth,rest-routes
```

3. Read the exact relevant sections/current version. The optional direct capture flag `--cache /tmp/wp-vault-research` stores extracted research text outside the vault. It is not a durable archived body.
4. Compare with actual code and other notes. Update source review depth/scope in `raw/source-manifest.json`, dossier, registry, and all affected synthesis. Keep conflicts in the consistency register.
5. Update catalog/index/incoming links and append log. Captures do not automatically claim analysis or rewrite topic pages.

Allowed capture hosts are curated official WordPress/Woo/Action Scheduler/WordPress GitHub sources. Expand the allowlist deliberately for a real new primary vendor source rather than following arbitrary links.

## Reconcile code drift

Run `repo-audit`; inspect each changed/new/deleted source and update version/capability/service/settings/hooks/routes/block/consistency notes as relevant. After reconciliation:

```sh
python3 wordpress-vault/tools/wiki.py repo-audit --snapshot
python3 wordpress-vault/tools/wiki.py repo-audit
```

Snapshot filenames include UTC time and a content digest; earlier snapshots remain immutable. `raw` fingerprints are hashes/inventory, not copies of application secrets or full code. Source review metadata remains separately editable.

## Query → durable knowledge

Find the minimum relevant pages, verify unstable facts live, answer with references, then save reusable outcomes as a topic/decision update. Link owning service and adjacent notes, note resolved/open questions, append log. Use [[templates/Topic Note]], [[templates/Decision Record]], [[templates/Feature Brief]], and [[templates/Verification Record]].

## Lint

```sh
python3 wordpress-vault/tools/wiki.py lint --strict
```

Checks include note fields, source IDs, repo paths, wikilinks/Markdown paths, inbound/reachable navigation, index completeness, source record hashes, upstream hash metadata consistency, and Canvas references. Manually review semantic contradictions, stale dates/versions, security boundaries, unreviewed source scopes, and missing concepts. Lint does not fetch live URLs or run WordPress feature tests.

Obsidian portability: use core plugins only; templates are in `templates/`, attachments in `raw/assets/`. Keep per-user workspace state out of version control.

---
name: seo-audit
description: SEO audit of a local client checkout with the seo-agents engine; read-only on source, writes reports under context/seo/. Use for "SEO audit <path>", an SEO report, a periodic content re-check (stale pages, pages that miss search intent), or before seo-fix.
---

# seo-audit

Input: `<path>`, the client repository root (default `.`, this repository). Optional, only when the owner asks: `--site-url <url>` (measure the deployed site), `--render` (Playwright render and Lighthouse), `--build` (install and build the client on this machine; it runs the client's own scripts).

You are the language model for the `seo-agents` engine. The engine crawls, measures and checks; you answer the model tasks it writes to disk. The audit is **read-only** on source:

- Work only on the local `<path>`. Every file you write is under `<path>/context/seo/`.
- Shopify admin and WordPress admin stay untouched. Values that belong in the admin are written by the engine to `context/seo/admin-migration/`; its import scripts are for the owner, and you never run them.
- Leave git alone: no branch, no commit.

## 1. Preflight

1. Run `seo-agents doctor --json`. If the command is missing, tell the owner to run `uv tool install --editable /Users/lakshay/Desktop/agency/agents/seo_agents` and stop.
2. Note every provider in the doctor output whose `active` is false. DataForSEO and Search Console are expected to be missing: the run is then **degraded** (no search volumes, rankings or click data; keyword priorities come from the site's own content). Degraded is a note for the summary, never a reason to stop.
3. If `<path>/context/seo/report.json` exists, this is a re-run: note the time of the newest folder in `<path>/context/seo/runs/` so step 5 can compare against it.

<!-- platform:shopify -->
Platform: Shopify Hydrogen. The storefront is `apps/storefront`; the engine detects it, so pass `--site-root` only when the owner names a different folder.
<!-- /platform -->
<!-- platform:wordpress -->
Platform: WordPress. The engine detects the theme and plugin folders; pass `--site-root` only when the owner names a different folder.
<!-- /platform -->

## 2. Run the engine

`seo-agents local <path> --llm harness --json` plus the optional flags from the input line.

- Exit `0`: done. The printed manifest (also `context/seo/manifest.json`) has `status: complete`. Go to step 4.
- Exit `3`: model tasks are pending. Go to step 3.
- Exit `2`: bad input or a refused preflight. Show the message and stop.
- Any other exit: show the last 40 lines of the output and stop; partial outputs stay where they are.

## 3. Answer model tasks

Repeat this round until the engine exits `0`, at most 8 rounds:

1. Read `<path>/context/seo/tasks/index.json`. Answer every id it lists, in the order listed.
2. For one id, read `tasks/<id>.json`, then its system prompt at `tasks/<system_ref>` and follow that prompt exactly. `input.packet` is the only evidence: an answer holds only facts present in the packet, and a value the packet lacks gets the schema's null or "unknown" option. Product facts, prices, reviews and URLs come from the packet or stay out.
3. When `history` is not empty, an earlier answer was rejected: the new answer fixes every point in each `feedback`.
4. Write `<path>/context/seo/answers/<id>.json` as `{"id": "<id>", "answer": <value>}`; the answer validates against `output_schema` when that is set. Write only answer files; task files stay as the engine wrote them.
5. Run `seo-agents tasks check <path>` and fix every error it prints, until it exits `0`.
6. Rerun the step 2 command.

Reports from a pending round are provisional; read them only after `status: complete`. If the run is still pending after round 8, stop and report the ids left in `tasks/index.json`.

## 4. Present and stop

Read `context/seo/report.md` and `report.json`, then show:

1. Platform, pages audited, and the degraded-mode note from step 1.
2. The top 10 changes from `report.json` by severity: `id`, `requirement`, `severity`, `code.file` (or `admin` for admin values), and the `rationale` in one line.
3. Performance: the per-page summary in `context/seo/performance/index.md`, or say it was not measured (no `--render` or `--site-url`).
4. Content: from `context/seo/content/`, every page whose content is stale or does not answer its search intent, with the intent the engine expected. On a re-run, also what changed since the run noted in step 1.
5. Admin values the owner must enter by hand: the files in `context/seo/admin-migration/`.
6. The harness gate: run `python3 .agents/harness/cli.py validate-seo` and list its `failures`; they block `checkpoint --stage seo --status passed`. Only the owner can waive the gate (`"seo_waiver": true` in `approvals.json`).

End with: "Approve changes by id: `seo-fix <path> --only chg_…,chg_…`." Then stop; applying changes is the `seo-fix` skill.

When the owner rejects a change, record it: `seo-agents verdict <id> reject --reason <text> --root <path>` (use `accept` for a change they keep). Three rejections of the same check on the same file pattern become a client lesson in `context/seo/learnings.md` that suppresses that finding on the next run; the report lists it under `suppressed`. Show the active lessons with `seo-agents lessons list --root <path>`.

Content is maintained by re-running this skill: monthly, and after the owner edits pages or products. Each run keeps its own `context/seo/runs/<ts>/`.

## Outputs

`context/seo/report.md`, `report.json`, `changes.json`, `manifest.json`, `performance/index.md`, `content/`, `admin-migration/`, `runs/<ts>/`, and the `tasks/` and `answers/` cache. `git -C <path> status --porcelain` lists nothing outside `context/seo/`; finish with the paths written.

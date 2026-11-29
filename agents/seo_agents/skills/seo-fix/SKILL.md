---
name: seo-fix
description: Apply approved SEO changes from a seo-audit report to a local client checkout, on a new seo/enhancement-<ts> branch, leaving every edit uncommitted. Use for "SEO fix <path>", "apply the SEO changes" or "seo-fix --only <ids>".
---

# seo-fix

Input: `<path>`, the root of a local client checkout (required; for example `~/Desktop/agency/clients/heeman-shopify`). If the owner gave no path, ask for one. Optional: `--only chg_…,chg_…` (the change ids the owner approved), `--allow-dirty` (only when the owner says so).

Rules for the whole skill:

- Work only on the local `<path>`, and change code only. Shopify admin and WordPress admin stay untouched: admin values go to `context/seo/admin-migration/`, and its import scripts are for the owner; you never run them.
- The owner reviews and commits. The edits stay uncommitted in the working tree: you run no `git add`, commit, push, stash or reset, open no pull request, and suggest no commit command.
- A dirty tree is refused unless the owner passed `--allow-dirty`.

## 1. Preflight

1. `<path>/context/seo/report.json` exists and `context/seo/manifest.json` has `status: complete`. Otherwise run the [seo-audit](../seo-audit/SKILL.md) skill first and stop here.
2. Run `git -C <path> status --porcelain`. If any line is outside `context/seo/` and the owner did not pass `--allow-dirty`: show the lines, ask the owner to commit or stash them, and stop.

## 2. Select changes by id

The owner approves changes by id; the selection is exactly one of:

- The ids in `--only`, when given.
- Otherwise every change in `report.json` whose `status` is `approved`.

If both are empty, list the `proposed` changes (`id`, `requirement`, `severity`, `code.file` or `admin`, `rationale` in one line), ask the owner which ids to approve, and stop. A change with `applier: admin_migration` edits no code; it only produces a file in `context/seo/admin-migration/`.

## 3. Dry run

Run `seo-agents fix <path> --only <ids> --dry-run` (drop `--only` when the selection is the approved set; add `--allow-dirty` only when the owner gave it). It writes nothing outside `context/seo/`. Exit `2` is a refusal (dirty tree, unknown id, stale report): show the message and stop. Otherwise show which changes would apply and which are blocked.

## 4. Apply

Run the same command without `--dry-run`. The engine runs `git switch -c seo/enhancement-<ts>` from HEAD, applies each change only where its `code.old_snippet` and `code.file_sha256` still match, runs the client's own checks (typecheck and build), and rolls back a change whose checks fail. It writes `context/seo/fix-ledger.json` and `context/seo/fix-summary.md`.

- Exit `0`: every selected change applied.
- Exit `4`: partial. Some changes conflicted or were rolled back; `fix-ledger.json` gives each id's result and reason.
- Exit `2`: refused. Show the message and stop.

A change the engine did not apply stays unapplied: list it with its reason, and say that a fresh `seo-audit` regenerates its snippet against the current code. Only the owner hand-edits it.

## 5. Re-measure

Re-run the seo-audit engine on the new branch, steps 2 and 3 of [seo-audit](../seo-audit/SKILL.md) (`seo-agents local <path> --llm harness --json` and the task loop), so `report.json` and `runs/<ts>/` show the state after the changes.

## 6. Record and learn

Record the outcome of every selected change: `seo-agents verdict --from-fix-run latest --root <path>`. After the owner reviews the branch, record each change they reject with `seo-agents verdict <id> reject --reason <text> --root <path>`. The next audit infers `accepted`, `edited` or `reverted` for the rest from the code (`context/seo/feedback.jsonl`).

Periodically (monthly, or after several rejections) run `seo-agents retro <path>`. It proposes an engine patch from the feedback and tests it in a scratch worktree of the engine: the result is either a `seo-retro/<ts>` branch with a before/after benchmark table for a human to merge, or an entry in the engine's failed-patch log. It never touches the client and never merges. When it reports that no separate judge model is configured, it writes only the retro packet under `context/seo/retro/`; tell the owner and stop.

## 7. Finish

Show `context/seo/fix-summary.md`, then `git -C <path> status --short` and `git -C <path> diff --stat`. Tell the owner: the branch is `seo/enhancement-<ts>`, the changes are uncommitted for review, the admin values to enter are in `context/seo/admin-migration/`, and any change can be undone by restoring its file. End there.

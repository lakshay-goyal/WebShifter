---
name: ecom-visual-qa
description: Capture the real storefront in a browser, compare it with the references, get an independent vision-model judgment and fail starter look-alikes, then fix and repeat for up to three rounds before verify.
---

# ecom-visual-qa

Run this skill between `implement` and `verify`. It produces the signed visual evidence that
`validate-quality --phase review` requires. It replaces agent-typed visual scores with
measured, signed records. Read [QUALITY.md](../../harness/QUALITY.md) sections 4 and 5 and
[packages/verify/README.md](../../../packages/verify/README.md) first.

## Preconditions

- The storefront runs locally: Shopify with `bun run --cwd apps/storefront preview` (or the
  dev server), WordPress with the compose stack. Set `AGENCY_BASE_URL` when the URL differs
  from the default.
- The tools are installed (`node packages/verify/install-tools.mjs`) and a runner key exists
  (`cli.py runner-key --init`, or the `AGENCY_RUNNER_KEY` CI secret with `CI=true`). If the key
  is missing, stop and ask the operator. Never create, read or print the key yourself when the
  operator keeps it. A local run is tamper-evidence only; the proof of record is this loop in CI.
- The `quality_plan` section of `context/design/design-record.json` (legacy fallback:
  `quality-plan.json`) lists 390, 768 and 1440 px viewports, and
  `context/design/capture-recipes.json` covers every route template and non-default state.
- The judge uses the logged-in Claude CLI (`--backend api` + `ANTHROPIC_API_KEY` in CI). If it
  reports no login or key, stop at step 3 and report the judge blocked. Do not score the visuals yourself.

## The loop (at most 3 rounds)

1. **Capture**: `node packages/verify/capture.mjs`. Fix every failed interaction, serious axe
   violation, overflow or broken image it reports before you go on.
2. **Reference diff**: `node packages/verify/reference-diff.mjs`. Open the contact sheets in
   `context/evidence/quality/contact-sheets/` and look at them yourself.
3. **Judge**: `node packages/verify/visual-judge.mjs`. Three independent runs, median scores.
   Exit 2 means the visual bar was not cleared.
4. **Starter similarity**: `node packages/verify/starter-similarity.mjs`. Exit 2 means a page
   is still too close to the unmodified boilerplate.
5. **Fix**: work through the judge's `fixes` and template signs, and every too-similar page.
   Change composition, type scale, imagery treatment and section rhythm in the components and
   view models. A token or colour swap does not count as a fix. Record each fix in the
   issue-to-screen table (QUALITY.md, "Corrective iteration"). Then repeat from step 1.

Stop when the judge clears the bar (art direction, distinctiveness and reference translation
at 3/4 or more, brand fit at 2.5/4 or more, no template sign held by a majority of runs) and
starter similarity passes. If round 3 still fails, stop and do not start verify. Record the
remaining blockers in `context/evidence/quality/review.json` `open_blockers` and hand the
contact sheets to the human reviewer. Design passed before implement, so when the fix needs a
new direction or signature system, reopen it explicitly:
`python3 .agents/harness/cli.py checkpoint --stage design --status in_progress` marks design in
progress and every later passed stage stale. (Any edit under `context/design/` also invalidates
design onward at the next checkpoint.) Then rework the signature layer, rerun `stamp-design` and
stop for a new owner approval (`cli.py approve --design`, run by the owner) before design can
pass again. Never edit a signed record, lower a threshold or
re-run the judge until a run happens to pass.

## Outputs

- `context/evidence/quality/observations.json` and `key-states.json` (signed by `capture`)
- `context/evidence/quality/contact-sheets/*.html` and `contact-sheets.json`
- `context/evidence/quality/judge.json` (signed by `visual-judge`)
- `context/evidence/quality/starter-similarity.json` (signed by `starter-similarity`)

`review.json` still covers the non-visual categories and hard checks. It must not score
`art_direction`, `distinctiveness`, `references` or `brand`, because the gate reads those from
the judge.

## Complexity budget

Complex step: normally 1–2 supporting subfolders. Apply the shared folder and worker guidance
in WORKFLOW.md. One worker owns the capture and the judge. Fixes follow the normal
implement-slice ownership rules.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself. The
user reviews and commits.

```sh
git commit -m "ecom-visual-qa: <short imperative summary>"
```

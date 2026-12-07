# packages/verify: browser-based quality gates

> **Sync note.** This directory is shared code. It is byte-identical in
> `boilerplate/shopify-boilerplate/packages/verify` and
> `boilerplate/wordpress-boilerplate/packages/verify`. Change both copies in the same commit
> (`diff -r` the two directories before you push). Platform differences live only in
> runtime defaults (`projectInfo`, `defaultBaseUrl`, `STARTER_ROUTES`).

These runners turn "the UI looks right" from paperwork into evidence. They drive the real
storefront in Chromium, decode real pixels, ask a separate vision-model session to judge the
result, and sign every record with a runner key that lives outside `context/`. The harness
gate (`.agents/harness/quality.py`) rejects unsigned or edited records, fake or blank PNGs,
typed human approvals and self-scored visual categories.

The directory has no `package.json` on purpose: the tools are installed outside the bun
workspace, so `bun.lock` stays unchanged.

## Setup (once per machine or CI job)

```sh
node packages/verify/install-tools.mjs          # playwright, @axe-core/playwright, @anthropic-ai/sdk, @lhci/cli
python3 .agents/harness/cli.py runner-key --init  # ~/.config/agency/runner.key (0600); in CI use the AGENCY_RUNNER_KEY secret
```

Human approvals are not runner records. The owner signs them with their own SSH key
(`cli.py approve ... --key`), verified against `.agents/harness/approvers.allowed_signers`.

| Variable | Purpose |
| --- | --- |
| `AGENCY_RUNNER_KEY` / `AGENCY_RUNNER_KEY_FILE` | HMAC key shared by the runners and the gate, as a CI secret. Honoured only when `CI=true`; elsewhere the key file `~/.config/agency/runner.key` is used. |
| `AGENCY_BASE_URL` | Storefront URL. Defaults: Shopify `http://localhost:4173` (`vite preview`), WordPress `http://127.0.0.1:${AGENCY_HTTP_PORT:-8080}` (compose). |
| `AGENCY_JUDGE_BACKEND` | Judge backend: `claude-cli` (default, logged-in CLI) or `api`. |
| `ANTHROPIC_API_KEY` | `visual-judge.mjs --backend api` only. |
| `AGENCY_VERIFY_TOOLS` | Tool install directory (default `~/.cache/agency-verify`). |
| `AGENCY_CHROMIUM_PATH` | Optional Chromium executable override. |

## The loop (`ecom-visual-qa` skill)

```sh
node packages/verify/capture.mjs            # plan pages x viewports x states + key states, axe, signed observations
node packages/verify/reference-diff.mjs     # references at the same widths -> contact sheets per page type
node packages/verify/visual-judge.mjs       # 3 independent claude-opus-5-5 runs (+ agency exemplars) -> median -> signed judge.json
node packages/verify/starter-similarity.mjs # perceptual hash + DOM sections vs the unmodified starter
python3 .agents/harness/cli.py validate-quality --phase review
```

`capture.mjs` reads the `quality_plan` section of `context/design/design-record.json` (legacy
fallback: `quality-plan.json`) and signs `plan_sha256` as the same canonical section hash that
`quality.plan_hash()` checks (`node --test packages/verify/lib/plan-hash.test.mjs` proves the
JavaScript and Python hashes agree). Route templates (`/products/:handle`)
and states other than `default`, `focus`, `menu_open`, `cart_empty` and `cart_filled` need
`context/design/capture-recipes.json`:

```json
{
  "product_url": "/products/oak-chair",
  "cart_url": "/cart",
  "pages": {
    "/products/:handle": {
      "url": "/products/oak-chair",
      "states": {
        "unavailable": {"steps": [{"goto": "/products/sold-out-stool"}], "expect": {"text": "Sold out"}}
      }
    }
  },
  "key_states": {"menu_open": {"steps": [{"click": "[data-quality-action=menu]"}], "expect": {"selector": "nav[aria-label=Main]"}}}
}
```

Steps are `goto`, `click`, `fill: [selector, text]`, `select: [selector, value]`, `press` and
`wait`. A state whose `expect` is not visible is recorded as a failed interaction, and the gate
rejects it.

## Judge

`visual-judge.mjs` sends `claude-opus-5-5` one new stateless request per run. The default
backend, `claude-cli` (`lib/claude-cli.mjs`), uses the logged-in Claude Code CLI, so no API key
is needed: an isolated `claude -p` per run (empty temp dir, no tools, MCP, skills, settings or
session; `--json-schema`; API key stripped). `--backend api` (CI) uses the Messages API with
`ANTHROPIC_API_KEY` and the server-side refusal fallback. It sends only the contact-sheet panels, the agency exemplars, the client's industry,
positioning, locale and audience facts, and `judge-prompt.md`. It sends no plans, code or
builder transcript. The categories are distinctiveness, industry fit, reference translation,
typography, imagery and rhythm, plus a checklist of ten starter-template signs. The record
stores every run, the per-category median and the majority template signs. The gate derives:

- art direction = typography, imagery and rhythm averaged, rounded down to a half point
- starter distinctiveness = distinctiveness, capped at 2 when any template sign holds
- reference translation and brand (industry fit), taken directly

### Agency exemplars

Each run also sends the 12 quality-bar exemplars (ART-DIRECTION.md section 2) as a block
labelled `AGENCY QUALITY BAR EXEMPLARS`, one `EXEMPLAR | <id> | <brand>` image each. They set
the ambition bar; reference translation is still judged against the client's references only.
`findExemplars()` (`lib/common.mjs`, same rule as `.agents/harness/exemplars.py`) looks in
`.agents/harness/exemplars/`, then the boilerplate root's parent (the monorepo `boilerplate/`).
Override with `--exemplars <dir>`. Exemplars get a reserved 12 images / 3 MB inside a 22 MB raw
image cap (under the 32 MB request limit); images over 2000 px are downscaled in the runners'
Playwright Chromium, or skipped and listed without it. `judge.json` records
`exemplars: {source, dir, files: [{id, file, sha256, ...}], skipped}`. With none found the judge
warns and runs without them. Private study material: never copy them into `public/` or theme `assets/`.

Exit code 2 means the record was written but the bar (3/4 for art direction, distinctiveness
and references, 2.5 for brand) was not cleared. Use `--dry-run` to see the request without
calling the API.

## Starter similarity

The baseline is captured once from a clean boilerplate checkout with the starter running:

```sh
node packages/verify/starter-similarity.mjs --capture-baseline [--base-url URL] [--routes routes.json]
```

This writes `baselines/<platform>/baseline.json` with hashes and section sequences, not
screenshots, and pins its SHA-256 as `starter_baseline_sha256` in `.agents/harness/version.json`.
It runs only in the boilerplate (maintainers). Commit both files, and recapture whenever the
starter UI changes. Comparisons refuse a baseline outside `packages/verify/baselines/` or one
that does not match the pin; while the pin is null, the review gate fails. A build page is compared with the
baseline page of the same kind (home as the fallback) at the nearest width. The defaults fail
at visual similarity 0.88 or structure similarity 0.90. The gate refuses thresholds looser
than 0.90 / 0.92.

## Performance budgets

`lighthouserc.json` (mobile, three runs, median) sets these limits: LCP 2.5 s or less, CLS 0.05
or less, TBT 200 ms or less (the lab proxy for INP), script transfer 170 KB or less, CSS
transfer 50 KB or less, home-page images 1 MB or less, accessibility score 0.9 or more.

```sh
"$AGENCY_VERIFY_TOOLS/node_modules/.bin/lhci" autorun --config=packages/verify/lighthouserc.json \
  --collect.url=http://localhost:4173/ --collect.url=http://localhost:4173/collections/all
```

## Self-test

`node packages/verify/self-test.mjs [--lighthouse]` needs no storefront and no credentials. It
captures a fixture page at 390, 768 and 1440 px, checks that the Python gate decodes the real
Chromium PNGs, and checks that a record signed in JavaScript verifies in Python. CI runs it
on every pull request.

## Limits

Runner HMAC signatures are tamper-evidence only: they catch records edited after a run, but
whoever can run these runners (including the building agent) can sign. True proof means
running `ecom-visual-qa` in CI with the runner key as a CI secret. Human approvals are SSH
signatures from keys pinned in `.agents/harness/approvers.allowed_signers`, which an agent
cannot produce without the owner's private key.
The judge is a model and can be wrong. A human review of the contact sheets is still part of
acceptance.

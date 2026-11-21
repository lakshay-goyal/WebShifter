# Skills-based e-commerce email automation generator

A workspace in which an AI coding harness — Claude Code or OpenAI Codex — follows Agent Skills to turn a store URL
and a brief into a reviewed, static email automation package:

- a business profile in which every fact carries its evidence;
- email-safe design tokens extracted from the website;
- canonical, platform-agnostic workflow JSON;
- MJML sources, compiled HTML and plain-text emails, with previews;
- a validation report and an Excel review workbook;
- a handoff package for Klaviyo, Shopify, a custom storefront, or a generic target.

There is no application, no agent framework and no model API key. The harness is the only source of reasoning.
`kit/` is a deterministic toolkit: it validates, compiles, hashes and renders, and it computes which artifacts are
stale. Nothing here sends email or contacts a commerce or email platform.

The design and its reasoning are in [`docs/PRD.md`](docs/PRD.md) and [`docs/SKILLS_BLUEPRINT.md`](docs/SKILLS_BLUEPRINT.md).

## Setup

Requirements: Node.js 22.22 or later, npm, Python 3 (for the workbook), and network access for the first setup.

```bash
cd kit && npm ci && cd ..      # pinned dependencies
node kit/cli.mjs setup         # Chromium for Playwright, kit/.venv with XlsxWriter, skill links
node kit/cli.mjs setup --check # report only
```

`setup` links `skills/` into `.claude/skills` (Claude Code) and `.agents/skills` (Codex). If your harness does not
list the skills through a symbolic link, run `node kit/cli.mjs setup --copy-skills`; re-run it after editing a skill.

## Start

Open the workspace in the harness and ask, for example:

> Generate the email automation package for https://your-store.example. Brief: `brief.md`.

The harness follows `skills/ecommerce-email-automation/SKILL.md`, which sequences the ten stage skills, stops at
three approval gates (profile, plan, release), and resumes from `outputs/<store_id>/manifest.json` in any later
session. A brief template is in `skills/business-discovery/assets/brief-template.md`.

Other requests the orchestrator handles: "continue", "I changed X — update what's affected", "audit the package",
"rebuild the workbook", "prepare the Klaviyo handoff".

## Layout

| Path | Contents |
|---|---|
| `skills/` | Eleven skills: the orchestrator and ten stage skills. Each has `SKILL.md`, `references/`, `assets/`, `agents/openai.yaml`. |
| `kit/` | The toolkit. `cli.mjs` (entry point), `commands/` (one file per command), `lib/`, `schemas/`, `catalogue/`, `adapters/`, `workbook/`, `pipeline.json`, `test/`. Contracts between modules: [`kit/CONTRACTS.md`](kit/CONTRACTS.md). |
| `outputs/<store_id>/` | Everything generated for one store. Git-ignored: it contains business information. |
| `examples/` | One complete example package, produced by a full run on the local fixture store. |
| `evals/` | Evaluation cases and trigger queries per skill. |
| `docs/` | PRD, skills blueprint, handoff prompt. |

## Toolkit commands

`node kit/cli.mjs help` lists them. Every command prints a short summary, accepts `--json`, and exits with
0 (no critical finding), 1 (critical finding or refusal), 2 (environment problem) or 3 (usage error).

| Command | Purpose |
|---|---|
| `setup`, `init`, `migrate` | Environment, new store, schema migrations |
| `manifest plan \| status \| record \| approve` | What is missing or stale; stage readiness; record a validated stage; record a gate approval |
| `validate schema <file…>` / `validate <family> --store <id>` | JSON Schema, plus semantic rules per artifact family |
| `snapshot` | Bounded, read-only website capture (Playwright) |
| `tokens convert \| contrast \| check \| theme \| rasterize` | Colour maths, token checks, generated MJML theme and preview |
| `workflow summarize` | Derive `sequence_summary` |
| `content lint` | Claims, uncited facts, variables, footer, tier limits |
| `template build \| lint \| preview` | MJML strict compile, PRD §20 rules, fixture renders and screenshots |
| `audit`, `links check` | Read-only audit and validation report; link and image checks (network) |
| `workbook build \| import-review` | Excel review workbook; reviewer feedback back as data |
| `handoff check \| build` | Capability gaps and the target package |

## Harness notes

- **Claude Code** reads `AGENTS.md` (no `CLAUDE.md` is created) and skills from `.claude/skills`.
- **Codex** reads `AGENTS.md` and skills from `.agents/skills`. Shell network access is off by default, and the
  website snapshot needs it: either enable it in `.codex/config.toml` (this lets every command in the workspace reach
  the network) or run `node kit/cli.mjs snapshot --store <id> --url <url>` yourself and continue.
- Skills use only Agent Skills specification frontmatter and name no harness-specific tools, so the same folders
  work in both. Codex-only settings live in each skill's `agents/openai.yaml`.
- A run started in one harness can be finished in the other: all state is in files.

## Development

```bash
cd kit && npm test                 # node:test; every test uses its own temporary outputs directory
node kit/scripts/check-skills.mjs  # frontmatter keys, line limits, headings, referenced files
node kit/test/fixtures/store-b1/serve.mjs --port 4173   # local fixture store (variants: default, challenge, sparse)
```

Schemas are generated once by `kit/scripts/build-schemas.mjs`; the fixture package by `kit/scripts/build-fixture.mjs`.

## What this does not do

- It does not give legal advice. Consent bases and footer rules are recorded rules with their evidence labels;
  items needing human legal review are flagged.
- It does not reproduce Outlook's Word rendering engine locally; a test send is on every go-live checklist.
- It does not push anything to a platform. The handoff package is files for an integrator.
- It does not generate content at send time. Workflows are static.

## Agency boilerplate execution

The WordPress and Shopify boilerplates now have optional deterministic execution adapters. This workspace remains the authoring system. Read [`docs/BOILERPLATE_RUNTIME.md`](docs/BOILERPLATE_RUNTIME.md) before generating a package for those adapters; it defines their supported events, rendering syntax and queue policy. Complete the normal review gates before handing output to a client application.

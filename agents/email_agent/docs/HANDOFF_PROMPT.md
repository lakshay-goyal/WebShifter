# Handoff: implement the skills-based e-commerce email automation system

You are taking over implementation of a system that is fully specified but not yet built. The repository contains only two documents. Your job is to build what they describe, verify it, and report what works and what does not.

## What exists

- `docs/PRD.md` — requirements, research with sources, the canonical data model, schemas, template rules, orchestration design, roadmap and acceptance criteria. Sections are numbered 1–30.
- `docs/SKILLS_BLUEPRINT.md` — the implementation spec: shared conventions (§1), the toolkit command contract (§2), a specification with acceptance tests for each of the eleven skills (§3), two complete `SKILL.md` files to use as the pattern (§4, §5), supporting file examples (§6) and the build order (§7).

Read the blueprint in full and PRD §9, §11–§20 and §27 before writing anything. Read the rest of the PRD when a decision needs its reasoning. These documents are the source of truth; where they are silent, choose the simplest thing consistent with them and record the choice.

## What you are building

A workspace in which an AI coding harness (Claude Code or OpenAI Codex) follows Agent Skills to turn a store URL and brief into: a business profile, email design tokens, canonical workflow JSON, MJML/HTML email templates, an Excel review workbook and a platform handoff package. Three parts:

1. **Eleven skills** under `skills/`, each a folder with `SKILL.md`, `references/`, `assets/` and `agents/openai.yaml` as specified.
2. **A deterministic toolkit** under `kit/` (Node.js, one Python script for the workbook): schemas, validators, snapshot, token tools, MJML build and lint, placeholder transpiler, manifest and hashing, workbook writer, adapters.
3. **Workspace files**: `AGENTS.md`, `README.md`, skill links, fixtures, evaluation cases, one complete example package.

Scope is roadmap Phases 2 to 5 in full, plus the parts of Phase 6 that can be done locally: a full run on a local fixture store, and the evaluation case files. Tests that need real platform accounts, real inboxes or the second harness are out of your reach; list them as remaining work.

## Constraints that are not negotiable

- No agent framework, no standalone agent runtime, no model API keys, and no model calls anywhere in `kit/`. The harness is the only source of reasoning. The toolkit reports facts and performs mechanical transforms; it never decides what to do next beyond computing which artifacts are stale.
- `SKILL.md` frontmatter uses only the keys in the Agent Skills specification (blueprint §1.1). No harness-specific substitutions or tool names in skill bodies (blueprint §1.3). This is what keeps the same folders working in both harnesses.
- Skills and toolkit write only under `outputs/<store_id>/`. Nothing sends email or calls a commerce or email platform API.
- Reference files inside skills must carry over the evidence tags from the PRD. Do not turn an unverified compliance rule or an assumed timing into a plain statement, and do not add business rules, timings or legal claims that the PRD does not contain.
- Static workflows only. Do not design anything for the dynamic, AI-at-send-time category.

## Decisions already taken

These are the documented defaults for the PRD's open questions (§30.1). The owner has not overridden them; treat them as settled unless told otherwise.

- Primary harness: Claude Code. Codex compatibility is preserved by construction and verified later by the owner.
- First handoff targets: Klaviyo and Shopify native, plus the generic and custom-storefront packages.
- Workbook writer: a single-file Python script using XlsxWriter, behind `workbook-model.json`.
- Compliance matrix at launch: US, UK, Canada, Germany. Every other market produces a review flag.
- `outputs/` is git-ignored, except the example package under `examples/`.

## How to run the work: a lead with two or three subagents

This is too large for one context. Act as the lead: own the shared contracts and the final integration yourself, and delegate the bulk of the building to subagents, at most three at a time. The point is threefold: each subagent starts with a clean context holding only its slice of the spec, independent slices proceed in parallel, and your own context stays free for integration rather than filling with file contents.

Parallel work fails when two agents edit the same file or build against different assumptions. Prevent both before delegating anything.

**Wave 0 — you alone. Freeze the contracts.**

- Repository skeleton exactly as in PRD §27, `AGENTS.md`, `.gitignore`, skill links.
- `kit/package.json` with every dependency the whole toolkit will need, installed and pinned, so that no subagent edits it. Use the versions that resolve today and record them.
- The CLI entry point with commands discovered from one file per command (for example `kit/commands/<name>.mjs`), so that subagents add files and never edit a shared one.
- `manifest` commands, `pipeline.json`, `validate schema`, exit-code conventions (blueprint §1.5).
- **All JSON Schemas** — profile, snapshot, tokens profile, plan, workflow, content, manifest, validation report — and the event catalogue. These are the interfaces between tracks; every later conflict traces back to a schema that was still moving.
- One small hand-written fixture package that validates against those schemas (profile, tokens, plan, two workflows, three content files). Subagents build and test against it instead of waiting for each other.

Do not start Wave 1 until the fixture validates and the manifest commands work on it.

**Wave 1 — three subagents in parallel, disjoint files.**

- *Track A, site and design:* the `snapshot` command and a local fixture store to run it against; `tokens` commands and theme generator; skills `website-analyzer`, `business-discovery`, `design-system-extractor`.
- *Track B, plan and workflows:* semantic validators for plan, workflows and content; `workflow summarize`; `content lint`; scenario library, classification rules and compliance matrix as reference files; workflow skeletons; skills `email-strategy-planner`, `email-workflow-generator`, `email-copywriter`.
- *Track C, templates:* MJML build in strict mode, tier skeletons, snippet library, placeholder linter, compatibility lint, fixture renders and previews; skill `email-template-builder`.

**Wave 2 — two subagents in parallel, while you write the orchestrator.**

- *Track D, audit and workbook:* the `audit` command and check catalogue; workbook model builder, XlsxWriter script and review import; skills `email-quality-auditor`, `excel-report-builder`.
- *Track E, handoff:* the adapter interface, placeholder transpiler targets, Klaviyo, Shopify, custom-storefront and generic adapters; skill `integration-handoff`.
- *You:* skill `ecommerce-email-automation` with gates, modes and resume, using blueprint §4 as written.

**Wave 3 — you alone. Integrate and prove it.** See "Verification" below.

If your environment offers isolated working copies for subagents, use them and merge per wave; otherwise the disjoint file ownership above is sufficient. If a track turns out to need a schema change, the subagent stops and reports it; you make the change, update the fixture, and tell the affected tracks. Subagents never edit schemas, `package.json`, `pipeline.json` or another track's files.

**Briefing a subagent.** It knows nothing you do not tell it. Each brief should state: the goal of its track and how it fits the whole; the exact blueprint and PRD sections to read (by number, not retyped); the files and directories it owns and the ones it must not touch; the fixture to test against; the constraints from the section above; what done means, namely the acceptance tests for its skills in blueprint §3 and unit tests for its commands; and what to send back — a short report of what was built, the commands it ran with their results, anything it could not verify, and any deviation from the spec with the reason. Ask for that report rather than file contents.

Read each report critically before accepting it. Re-run the track's tests yourself; a subagent's claim that something passes is not evidence that it does.

## Verification

Build is not done until these are shown, with command output, in your final report:

- Toolkit unit tests pass (`node --test` or equivalent), including: the fifteen seeded invalid workflows each rejected with the expected rule ID; placeholder transpiler fixtures per target; adversarial-data render showing no unescaped markup.
- Determinism: building the workbook twice from unchanged data gives identical hashes; the auditor changes no file other than its reports.
- Incremental behaviour (PRD §17.4): changing an email token rebuilds every `email.html` and no model-authored file; changing one workflow delay marks no content or template stale.
- Every `SKILL.md` is under 500 lines, uses only specification frontmatter keys, and every reference file it names exists.
- One full run on the local fixture store, performed by following the orchestrator skill yourself from URL to handoff package, ending with a validation report and no critical findings — or with the specific findings listed.
- A grep of `kit/` showing no model-provider SDK or API endpoint.

Three things in the PRD are marked unverified and affect the build; check them early and adapt: whether skills are discovered through a symlinked `.claude/skills` directory (fall back to copying in `setup`), whether headless Chromium launches in your environment, and the exact MJML 5 options for strict validation, includes and template delimiters.

## When to stop and ask

Carry on through ordinary obstacles. Stop for the owner only if: a constraint above cannot be met; a schema in the PRD is internally inconsistent in a way that changes the data model; or something would require credentials, a paid service or network access to a real store.

## Version control

The repository has no commits yet. Work on a branch, commit at the end of each wave with a message describing what the wave delivered, and do not push.

## Final report

Lead with whether the system works end to end. Then: what was built, by wave; verification results with the commands run; deviations from the PRD or blueprint and why; what could not be verified and what the owner must do to verify it (Codex run, real-client test sends, platform test accounts); and any open decisions. Say plainly where something is partial or failing.

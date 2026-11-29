# Local client delivery harness

Version 2.3: follow [the three-input build contract](THREE-INPUTS.md) for the reusable
`guidelines.md`, generated asset/readiness plan, architecture choice and prototype/launch gates.

Read [the version 2 workflow](WORKFLOW.md) for six milestones, immutable slice history, current acceptance records and required output contracts.

This repository includes 19 executable-agent skill workflows and a dependency-free Python CLI for context, inventory, validation, evidence gates and worker accounting. The agent executes the skills; the CLI does not spawn language models, automatically choose providers, run a browser or deploy a client on its own. No client-specific application or provider is installed until its PRD and target environment are supplied.

## Start a new client

Use Python 3.10+ on macOS/Linux (the state lock uses flock), Bun and the platform prerequisites. Keep each client in an isolated repository, database and credential set. From the template:

```sh
<!-- platform:shopify -->
python3 .agents/harness/scaffold.py --client acme --out ../clients/acme
<!-- /platform -->
<!-- platform:wordpress -->
bun run agency plan --config config/clients/acme.json
bun run agency scaffold --config config/clients/acme.json --out ../clients/acme
<!-- /platform -->
cd ../clients/acme
python3 .agents/harness/cli.py resume
python3 .agents/harness/install_skills.py --runner claude
# Or: --runner opencode, --runner codex (writes the skills index into AGENTS.md), or --runner all
```

Shopify retains the full workspace dependency graph; activate only selected surfaces. WordPress uses its resolved selected modules; create acme.json first. Neither scaffolder copies the template's context/ or credentials. Shopify copies its reusable vault; WordPress exports fresh selected-source context and uses copied docs because its template vault is not copied. A curated client vault can be added by the agent after reconciling selected modules. Both initialization paths preserve independent client identity.

<!-- platform:shopify -->
For an existing client repository without context: `python3 .agents/harness/cli.py init --client acme --platform shopify`. Initialization is idempotent for the same identity and refuses another client's existing context. Do not turn the shared template context into a live client workspace.
<!-- /platform -->
<!-- platform:wordpress -->
For an existing client repository without context: `python3 .agents/harness/cli.py init --client acme --platform wordpress`. Initialization is idempotent for the same identity and refuses another client's existing context. Do not turn the shared template context into a live client workspace.
<!-- /platform -->

Skills remain canonical in `.agents/skills/`. The installer creates project-local symlinks for runner discovery, plus a harness-reference symlink, and refuses to overwrite existing unrelated paths. It does not change global agent settings. For systems without symlink support, copy the skill directories and shared harness together, preserving relative references. Claude supports `.claude/skills`; OpenCode supports `.opencode/skills` and compatibility locations. Verify skill discovery in your installed runner. [Claude docs](https://code.claude.com/docs/en/skills) · [OpenCode docs](https://opencode.ai/docs/skills).

## One context folder

```text
context/
  project.json                   identity, platform, worker policy
  intake/                        complete PRD/toolbook inputs
  questions.md                   preserved answers and unresolved questions
  assets/moodboard/               URL references; optional images/wireframes
  assets/brand/                   approved logos/fonts/imagery
  data/products/<id>/metadata.json
  data/products/<id>/images/      product media, mockups in separate subfolder
  knowledge/                     generated compact source catalog
  requirements.json              all PRD requirements, not just storefront
  tasks.json                     dependency graph and acceptance evidence
  services/                      marketplace comparison and integration contracts
  catalog/                       normalized/import plans and ID ledger
  design/editability.json         admin editor -> persistence -> runtime bindings
  design/reference-observations.json  teardowns of supplied images and crawled pages
  design/reference-research.json   required for supplied reference URLs
  design/reference-design-system.html  compiled live reference study
  decisions/                     rationale and supersession
  state/run.json                 recoverable snapshot
  state/events.jsonl             authoritative append-only progress events
  session-notes.md                agent-authored blockers, decisions, next task
  handoff.md                      machine-generated session pointer
  evidence/                      sanitized tests, review, browser/provider proofs
```

The supplied template context is an unstarted baseline, not a pretend client. Inputs stay private to the client's repository. Full transcripts/secrets/customer exports do not belong in inventories. Empty input subfolders are created by init; the skill reads actual documents before generating requirements. Product input shape is demonstrated in `.agents/harness/templates/product.metadata.json`; its sample image is illustrative and must be supplied in a real catalog.

## Sequential skills and branching

| CLI stage | Skill | Output / condition | Suggested supporting folders |
|---|---|---|---|
| explore | ecom-explode | Source-indexed architecture, components, features, services, tests | 1–2 |
| intake | ecom-intake | Full-document coverage, requirements and missing questions | 1–2 |
| (after intake, before concept) | ecom-research | Company, ≥5 direct + 3 aspirational competitors (crawled), category conventions, brand sprint; `validate-research`, enforced by design | 1–2 |
| catalog | ecom-catalog | Product/media validation and import plan | 1–2 |
| scope | ecom-scope | All services mapped to platform capabilities and dependencies | 1–2 |
| marketplace | ecom-marketplace | Current official options, total cost, fit and selection | 2–3 |
| scaffold | ecom-scaffold | Isolated client code, runtime and context | 1–2 |
| (precondition of design) | ecom-concept | Three previewed directions in the client theme; owner pick with human approval | 1–2 |
| design | ecom-design | Responsive page/section map, moodboard rationale and tokens | 2–3 |
| assets (after design approval, before implement) | ecom-assets | Art-directed hero/category/card/room-scene imagery via agents/image_agent; asset manifest with factual/art_directed roles | 1–2 |
| admin-model | ecom-admin-model | Dashboard field contracts and implementation tasks | 2–3 |
| plan | ecom-plan | Vertical slices, ownership and complete scenario plan | 1–2 |
| test | ecom-test | Expected red tests for the next slice | 1–2 |
| implement | ecom-implement | Reused components, wired services, green tests | 2–3 |
| (after implement, before review/verify) | ecom-visual-qa | Signed browser capture, reference contact sheets, independent vision judge, starter-similarity check; up to 3 fix rounds | 1–2 |
| review | ecom-review | Independent requirement/design/code review | 1–2 |
| verify | ecom-verify | Integrated customer/service/admin/mobile proofs | 2–3 |
| release | ecom-release | Authorized release, activation, rollback and handoff | 2–3 |
| task branch | ecom-service | Custom app/plugin/module/connector when justified | 2–3 |
| task branch | ecom-mobile | Responsive web and requested native applications | 2–3 |
| new session | ecom-resume | Freshness check and smallest next-task packet | 0–1 |
| drift | ecom-reconcile | Changed-source knowledge and stale-output reconciliation | 1–2 |

Folder counts are guidelines, not limits imposed by agents. The four useful folder types are references/, scripts/, assets/, agents/; create only those needed. Shared executable scripts live in `.agents/harness/` rather than being copied into every skill. Each skill records its own complexity/budget.

Use `/ecom-intake`, etc. after Claude discovers the installed skills. In OpenCode ask it to load the named skill; do not assume identical slash syntax. Every new session can start: “Use ecom-resume, read context, and continue the next ready task.” Repeat test -> implement -> review per slice. Service/mobile work participates in those same tasks and evidence gates. Bootstrap creates the client before intake; the scaffold stage subsequently validates the selected composition and records its evidence. Where intake is first collected in a temporary client workspace, transfer only that client's inputs after scaffolding; never copy template/client-private context indiscriminately.

## Discover components without re-reading the repository

```sh
bun run harness:scan
python3 .agents/harness/inventory.py --find hero --limit 3
python3 .agents/harness/inventory.py --find cart --limit 5
python3 .agents/harness/inventory.py --check
```

Read knowledge/index.json first. components.json includes source paths, hashes, prop/slot contracts where manifests exist, and export/prop excerpts for TS. sections.json and features.json index sections and commerce classes/helpers. services.json records module manifests or extension metadata; repo-map.json has workspace commands and routes; test-map.json identifies tests; dependency-map.json records lexical imports. Presence is not activation. TS extraction is heuristic, not a substitute for the type checker. Always inspect the chosen source before changing it.

The scanner sees untracked first-party source, excludes vendor/core/generated/private inputs, and runs without network or a model. Scanning does not magically reconcile narrative vault facts. Existing vaults remain authoritative reusable documentation after code comparison; update affected notes/index/log and run their lint when findings change.

## Current marketplace and custom service decisions

Use official Shopify App Store, WordPress Plugin Directory or WooCommerce Marketplace plus provider documentation. Record retrieval date and actual plan/renewal/usage/transaction fees, required features, mobile/headless/checkout compatibility and admin controls. Compare native/existing options before third parties. Pick the minimum total cost among fully qualifying solutions, not simply the lowest advertised install fee. Missing pricing/compatibility blocks that recommendation. Purchases, terms and production activation require actual authorization.

Every PRD service gets requirements and tasks even if it is not ecommerce. When no marketplace option qualifies, ecom-service designs and implements the owning app/plugin/module/API with TDD, role boundaries, settings UI, persistence, migrations, retry/idempotency, activation and operational verification. Responsive web is always tested; native iOS/Android is separately built and device-tested when requested. See [PLATFORM.md](PLATFORM.md) for the actual platform differences and missing baseline capabilities.

## Three layers against hardcoded client values

1. **Source and binding audit:** every client-controlled content/design/media/navigation/business setting has an admin surface, persistence authority and runtime reader. The scanner reports candidate colors, URLs, display text and explicitly forbidden client literals. Review false positives; only precise engineering invariants get documented exceptions.
2. **Admin persistence:** authorized role edits/saves/reloads; invalid/unauthorized writes fail; evidence belongs to the specific field and environment.
3. **Runtime propagation:** changes appear on all affected web/native surfaces after documented cache invalidation, without source edits/redeploy where promised. Capture before/after/revert evidence, responsive screenshots and computed values as appropriate.

`validate-editability-plan` checks planned bindings before code exists. `audit-editability --strict` requires all three layers for final delivery. Existing boilerplate copy/style literals are expected findings until the generated client's implementation replaces them. A clean regex scan alone is never a zero-hardcoding guarantee. Technical protocol constants and component algorithms remain code; clients edit their properties through validated admin controls.

## State, evidence and parallel workers

```sh
bun run harness validate
bun run harness fingerprint
bun run harness validate-editability-plan
bun run harness audit-editability --strict
bun run harness checkpoint --stage test --status in_progress
bun run harness checkpoint --stage test --status passed --evidence context/evidence/run-001/test.json
bun run harness workers acquire --id worker-1 --task checkout-tests --slots 4 --complexity medium
bun run harness workers release --id worker-1
```

`--slots` is total actual runner capacity including the coordinator. Default coordination uses 2–3 workers, usually at most five, exceptionally ten; the runtime cap can be lower (four total slots means three workers). No uncontrolled nested spawning. Worker leases are cooperative accounting, not process spawning or a security sandbox. The coordinator owns shared files/state and integrates workers sequentially. Release stale worker leases only after confirming the corresponding worker is no longer active.

The writer holds a nonblocking OS lock, appends full recoverable state events and atomically replaces the snapshot. A torn final journal write is recovered; earlier corruption is rejected. Read-only status does not reconcile drift; resume does. Checkpoints detect raw input and semantic contract changes even when a stage is only in progress: PRD changes invalidate intake onward, requirement changes scope onward, task changes plan onward, composition changes scaffold onward, and design changes design onward. Planned implementation source changes invalidate downstream review/verification/release. Resume uses the same domain boundaries as checkpoints; legacy approvals without evidence hashes are marked stale. Lexical dependency-map imports are not yet used for file-level invalidation. Evidence remains attached to the source and input/contract fingerprints it tested. Keep hand-written session details in session-notes.md because checkpoints regenerate handoff.md.

Evidence JSON format (use real values; never label missing external checks passed):

```json
{
  "schema_version": 2,
  "project_id": "actual UUID from context/project.json",
  "client_id": "acme",
  "environment_id": "acme-local",
  "task_ids": ["T1"],
  "requirement_ids": ["R1"],
  "stage": "test",
  "outcome": "passed",
  "source_fingerprint": "current value from fingerprint command",
  "input_fingerprint": "current raw-input and semantic-contract value from fingerprint command",
  "recorded_at": "ISO timestamp",
  "environment": "isolated client test environment identity",
  "checks": [{
    "name": "Expected missing behavior fails the new checkout test",
    "outcome": "passed",
    "artifact": "context/evidence/run-001/red.log",
    "sha256": "actual SHA-256 of the log"
  }]
}
```

The test stage passes because the expected red behavior was observed; its test process should still have the expected failing result recorded in the log. Evidence for editable fields additionally contains field_id and verification_kind (admin_roundtrip or visual_regression); the editability contract links these files. Tasks keep historical evidence and separately name current acceptance_evidence; selected tasks must all pass before verify/release. Exclusions require rationale. Schema documents under schemas/ describe portable records; CLI validation enforces the critical stage/identity/reference/evidence/product constraints with standard-library code, not a general JSON Schema engine.

## Validation and limits

```sh
bun run harness:check
bun run harness:test
bun run harness validate
```

CI runs pack and harness regression checks. Platform application checks remain in place. The skills require browser/provider/device evidence for selected client services; no supplied client means those checks cannot honestly be pre-certified here. This workflow does not install an actual provider, create a client database/store, import paid products or deploy a native app merely by being present. It makes those implementation tasks explicit, executable by the agent, and gated on evidence.

## Client-specific parametric design

Read [ART-DIRECTION.md](ART-DIRECTION.md) first. It is the positive quality bar:
annotated exemplars, a checkable definition of bold, the generic anti-pattern fail
rule and a required concrete `signature_system` in `design-record.json` `design`.

Follow [the client design contract](DESIGN.md). Design approval requires the stamped
`design-record.json` (legacy per-section files are a read-only fallback), component/state
mappings and named design review evidence.
When the moodboard contains supported images or URL research crawled storefront pages,
`reference-observations.json` (schema version 2) must cover every image by exact
path/hash and the step-6 crawled pages with structured teardowns, plus intended use
and rights/provenance; with neither it may be omitted or empty. Use the schema and worked
example under `schemas/` and `templates/`. Select one primary direction and obtain
human approval of desktop/mobile hero and product/collection grid previews before
generating the remaining pages. Run `bun run harness:design`; later design checkpoints
repeat reference validation, and verification/release must prove the implementation
matches the approved client direction and responsive/state rules.

## Live reference URLs

Follow [REFERENCE-RESEARCH.md](REFERENCE-RESEARCH.md). Supply website/citation URLs
in `context/assets/moodboard/references/urls.json`; the agent visits every entry,
collects dated page/HTML/CSS/rendered evidence and compiles an HTML design-system
study. `harness:design` also validates URL research, exact coverage and artifact
hashes. The CLI does not browse automatically. Optional image input remains valid.


## Output quality acceptance (2.5)

Follow [QUALITY.md](QUALITY.md) for source-to-screen catalog/media coverage,
industry/audience color and typography preflight, route-specific anatomy and states,
closed parameter contracts, current browser geometry/contrast/content evidence and
independent scored review. Run `inventory-content` before deriving the catalog
adapter, `validate-quality --phase design` before full page generation and
`validate-quality --phase implementation` / `--phase review` before acceptance.
Passed checkpoints enforce these outputs; hashes and unit passes alone cannot
certify the design. Keep prototype progress, genuine design approval, observed UI
quality and real commercial launch as separate claims. Existing clients must
reconcile these new contracts; do not copy template/client-private evidence.

### Corrective self-review

When a user or benchmark reports layout or shopping-flow defects, follow the
corrective-iteration protocol in [QUALITY.md](QUALITY.md). Bind each finding to a
route, viewport, state and measured before/after observation before calling the
revision complete. Keep a running prototype or passing build explicitly provisional
until the existing design, implementation and independent review gates pass.

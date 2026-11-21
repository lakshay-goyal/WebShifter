---
title: "Client generation harness"
type: "repository"
updated: "2026-11-21"
status: "guidance"
summary: "Local stage skills, source inventories, isolated client context and evidence-gated delivery."
sources: []
repo_paths: [".agents/harness/cli.py", ".agents/harness/README.md", ".agents/harness/inventory.py", "context/knowledge/index.json"]
tags: ["harness", "client-delivery"]
api_versions: []
---

# Client generation harness

The platform now includes 18 stage/task skills under `.agents/skills/ecom-*/SKILL.md`, shared local tooling under `.agents/harness`, and one `context/` directory for PRD/toolbook, questions, moodboard, product input, inventory, decisions, state and evidence. Start at the harness README and version 2 WORKFLOW. Client repositories get their own identity and context; template client inputs are not copied.

`cli.py` supports initialization, source scan, resume, validation, staged evidence checkpoints, editable-field plan/audit and bounded worker leases. `inventory.py` generates searchable component, section, feature, service, route/test and lexical dependency catalogs. It hashes untracked first-party runtime files, assets and deployment files while excluding vendor/core/generated/private data; lexical extraction is narrower than fingerprint coverage. Static presence does not prove live service activation, semantic understanding or admin editability.

All PRD services are in scope for planning, including non-commerce integrations and requested native mobile. Platform marketplace research compares current qualifying options and total costs before bespoke implementation. Client-controlled content/design/assets/business settings require actual admin persistence and runtime consumers. Delivery uses three evidence layers: source/bindings, admin roundtrip and runtime propagation on selected surfaces. The existing application has not been retroactively certified free of client literals.

The CLI validates artifact hashes and recorded outcomes; the executing agent performs browser/provider/device tests and authorized deployments. Initial template state is pending. No client PRD, live store or provider was supplied for harness implementation.

## Reading and maintenance

Use `python3 .agents/harness/inventory.py --find hero --limit 3` before opening a large catalog. Reconcile affected knowledge on source drift, then regenerate inventory. Keep durable shared engineering findings in this vault, client-private requirements in context, and evidence tied to its tested revision.

[[00-Start/Home]] · [[00-Start/Task Router]] · [[01-Repository/Consistency Register]]

## Version 2 reliability changes (2026-11-11)

Evidence binds client and environment identities, named task/requirement subjects and check IDs. Slice test/implement/review history remains immutable at its tested revision; tasks separately require current integrated acceptance evidence. Passed prerequisite records and artifacts are integrity-checked, with current review/verification and output contracts required for release. Provider/device truth still requires observed tests. Missing metadata folders, malformed middle journals, schema-invalid traceability and changed literal exceptions fail validation.

Resume uses domain-aware invalidation and produces a bounded next-task packet. Initialization repairs missing defaults after interruption without overwriting answers. Marketplace, import/profile/solution decisions and test plans are tracked contracts. Inventory publication/search is locked, checks freshness and ranks exact matches. Scaffolding uses reviewed first-party exports and output checks; runtime updates are versioned and conflict-aware. See `.agents/harness/WORKFLOW.md` and `runtime_pack.py`.

The template remains an unstarted client baseline: neither generated context nor a passing protocol simulation certifies a live dashboard/provider/native release. Changes must be verified in an isolated client with its own runtime identity.

## Client-specific design gate (2026-11-11)

Harness v2.1.1 requires `.agents/harness/DESIGN.md` and the client-bound design
contract before approval. Audience evidence, gender relevance (separate from product
genre), non-color brand choices, actual adapter parameters and responsive/state
proof participate in design and delivery gates. See `docs/architecture/design-system-audit.md`
for closure of the adapter/token-hook findings and scoped runtime/browser evidence.
Client-specific approval and live provider acceptance remain per-project gates.

## Moodboard coverage and expressive-library handoff (2026-11-15)

Harness version 2.2 requires every supported moodboard image to have an exact
repository-relative observation record, current SHA-256, actual observations,
intended use, rights status and provenance. Missing/stale/duplicate/path-escape or
hash-mismatched entries fail design and design-dependent checkpoints; empty boards
may omit the manifest or explicitly contain no images. The design skill requires a
primary direction and human-approved desktop/mobile Hero + product/collection grid
before remaining page generation. The design handoff links the expanded contracts
and four recipes without presenting them as aesthetic approval.

Both packs pass 85 local regressions (two Shopify-specific assertions skip in the
WordPress pack). Client runtime/design/provider approval remains unclaimed.

## Component audit closure (2026-11-11)

Resolved the audited Hero layout/tone differences through a tested shared intent
contract and native slot mappings; exposed the fixed Hero/Button values as tokens;
documented consumed hooks across all WordPress families; and added explicit
ProductGrid request states. See `docs/architecture/design-system-audit.md` and the
component package README for regression commands and browser fixture scope.

## Three-input builds and asset readiness (2026-11-20)

Harness v2.3 adds [.agents/harness/THREE-INPUTS.md](../../.agents/harness/THREE-INPUTS.md)
and a reusable [guidelines.md template](../../.agents/harness/templates/guidelines.md).
The three human-authored groups are business intake, references/wireframes and
guidelines. The agent compiles the asset production plan, questions, requirements,
client design and `context/design/build-readiness.json`; these are generated outputs.

The new `validate-readiness` command checks exact input/source hashes, client and
architecture identity, declared asset rights/approval records, assumptions and
commercial/access/integration dependencies. Planning can continue with missing
assets. `--launch` rejects prototype targets and unresolved declared essentials;
passed verify/release checkpoints invoke it. Design requires the readiness and
asset-plan artifacts. Existing clients must supply them and revalidate; no old
approval or live provider behavior is inferred.

The reusable Hero primitive and saved section adapter expose different capabilities.
Layered campaign artwork or unusual typography may require a scoped section plus
schema, editor/persistence and runtime changes. Follow the approved direction rather
than silently replacing it with a default. Reference screenshots do not supply
publishable product photography, legal policies, payment setup or manufacturing rules.
Native WordPress remains PHP/Gutenberg/WooCommerce; a headless TypeScript consumer
is separate work. Shopify remains Hydrogen/TypeScript with Shopify-owned commerce.

The CLI validates record integrity and declared blockers; scope completeness, visual
quality, genuine approval and real provider success still need review and observed
evidence. A protocol test suite does not prove reference-level UI generation.


## Output quality acceptance (2026-11-21)

Harness 2.5 implements the executable contracts in `.agents/harness/QUALITY.md`.
`inventory-content` accounts for every supplied metadata leaf and actual media
file with exact hashes, retains custom category attributes and refreshes existing
dispositions without silently dropping changed inputs. Design completion requires
a client-specific preflight and page/component/state plan, bounded parameter
contracts, concrete viewport previews and a dated exact-subject human approval
record. Implementation/review/verify/release acceptance adds current projection/
render evidence, browser geometry/contrast/type/content/state measurements and
independent weighted quality review. Existing editability/provider/launch gates
remain separate and mandatory.

The dependency-free runtime does not browse, generate UI, infer aesthetic truth or
authenticate the claimed reviewer. Real observations and independent review remain
necessary; missing proof stays pending. The controlled regression and browser
fixture checks in `docs/architecture/output-quality-upgrade.md` establish detection
of known failure modes across multiple product genres, not an automatic design
quality guarantee or a measured model-generation improvement. Existing clients
must migrate tooling conflict-safely and regenerate their own evidence. Shared
contracts do not imply identical React/PHP adapters.

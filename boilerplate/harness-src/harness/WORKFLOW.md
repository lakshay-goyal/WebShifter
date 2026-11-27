# Delivery workflow, version 2

Version 2.3: follow [the three-input build contract](THREE-INPUTS.md) for the reusable
`guidelines.md`, generated asset/readiness plan, architecture choice and prototype/launch gates.

Use Python 3.10+ on macOS/Linux. Canonical skills remain in `.agents/skills`; all client artifacts live in `context`. The CLI is cooperative local tooling. Do not record provider, browser or device success without observing it.

## Six milestones

1. Bootstrap: export a clean isolated client, allocate runtime identity, install its locked dependencies, validate and boot it. Record `context/bootstrap.json` with template/export provenance and checks. Then explore/reconcile its inventory.
2. Intake/scope: read every document and image; preserve questions/answers; validate catalog, classify all requirements and evaluate official marketplace/native/custom choices. Unanswered facts block only dependent work. Do not drop a named provider. Then run ecom-research between intake and design: research the company online (site, socials, marketplaces, reviews/press), at least 5 direct and 3 aspirational competitors (always including every competitor named in intake), category conventions per page type, and a brand sprint when brand inputs are missing or need help. Crawl every competitor and reference with `bun run crawl:references`.
3. Editable solution: create responsive design and a complete client-field model with editors, persisted keys, consumers, permissions, publication and cache behavior. After the design direction is approved and before implement, run `ecom-assets` to produce art-directed imagery in that direction (see below). Plan all selected services and web/native surfaces.
4. Slices: execute task test → implement → independent review. Use `slice` for immutable per-task history; global test/implement/review checkpoints describe the final integrated candidate. Workers need disjoint owned paths and one coordinator. After the integrated implement checkpoint, run `ecom-visual-qa` (capture → reference-diff → judge → starter-similarity → fix, at most 3 rounds) before `verify`.
5. Staging acceptance: current evidence for every selected task/service/surface, complete admin save/reload/denied-role/invalid-value and render/cache/revert checks; resolve blocking review findings.
6. Authorized release: deploy the tested candidate, verify target identity and post-deploy behavior, demonstrate rollback/restore and operational handoff. Staging readiness is not `released`.

The existing fourteen stage names remain compatible callable checkpoints within these milestones. Do not replay intake for each slice. Source drift invalidates review/verify/release; contract drift invalidates its consumers. `resume` applies the same rules and writes `context/state/next-task.json`. Read that packet, questions and session notes, then retrieve only relevant inventory/source. Supporting-folder budgets are maintenance guidance, independent of runtime concurrency.

## Evidence protocol

Version 2 evidence requires `schema_version: 2`, `project_id` (persisted repository UUID), `client_id`, `environment_id`, source/input fingerprints, stage, timestamp/environment, and named passing checks with artifact hashes. Current proof must have an ISO timestamp within acceptance_max_age_seconds (default 86400); historical proof retains its original environment/revision and is integrity-checked without being relabeled at staging/production transitions. The default environment identity is `<client_id>-local`; configure `context/project.json.environment_id` for staging before collecting evidence. Record separate target identities for separate deployments. Never copy another client's evidence.

For a single observed check (the tool hashes the existing log, it does not run or certify it):

```sh
python3 .agents/harness/cli.py record-evidence --stage test --task T1 --requirement R1 --artifact context/evidence/run/T1-red.log --check expected-red --test-mode expected_red --command "bun test path/to/test" --exit-code 1 --expected-failure "Required behavior missing" --out context/evidence/run/T1-red.json
python3 .agents/harness/cli.py slice --task T1 --phase test --evidence context/evidence/run/T1-red.json
```

Use phases implement/review with their respective logs. Test records require test_result with mode expected_red or regression, the actual command and exit_code, and expected_failure for red. Expected-red means the test process failed for the intended missing behavior; tooling/credential failures are blocked. Existing correct behavior needs honest regression proof. Multi-check records use the same schema with one check per observed assertion. Evidence paths must be new; preserve historical red/green/review artifacts unchanged.

Tasks retain historical `evidence` references (implementation/review records naming that task and its requirements), plus `acceptance_evidence` for the CURRENT integrated candidate. Set `acceptance_checks` to the required stable scenario IDs. An integrated record may name several tasks and requirements, but must contain all their acceptance check IDs. Historic evidence is integrity-checked against its original snapshot; current acceptance is checked against current source and inputs. Generic architecture proof cannot satisfy a task. Each selected task must finish a test/implement/review slice history. Tasks declare nonempty owned_paths, acceptance_checks and surfaces by plan; current acceptance uses stage verify and covers every declared surface. The union of completed task surfaces must cover every selected requirement, including native.

Field verification additionally requires `field_id`, `verification_kind`, `surfaces`, and check IDs: admin_roundtrip needs save/reload/denied_role/invalid_input; visual_regression needs before/after/revert/cache/source_unchanged. Map every client-owned field and selected surface. A screenshot alone is insufficient. Hash exceptions use sha256 of the exact source line (without newline); changed lines must be reviewed again. Explicit forbidden values are searched in JSON/theme/token/SVG as well as code. A clean heuristic scan never establishes exhaustive field coverage.

Prerequisite record/artifact integrity is checked before consuming a passed checkpoint. Review/verification outputs and current evidence must match the release candidate. Resume marks legacy passed approvals without evidence hashes stale, retaining files. Repair interrupted init by rerunning the same identity; it fills missing defaults without overwriting answers. A corrupt middle journal fails closed: preserve it, restore a trusted backup or reconstruct a NEW run from reviewed evidence; never delete lines to force green.

## Required output contracts

All paths below are relative to `context`. Empty placeholder files do not establish behavioral proof. The CLI validates required shapes and identifiers; reviewers validate meaning.

| Stage | Outputs |
|---|---|
| explore | knowledge/index.json (fresh scan) |
| intake | client-profile.json, questions.md, intake-coverage.json with sources [{path,sha256,status:"read",sections:[...]}] covering every actual intake document |
| catalog | catalog/validation.json with scope `product` or `non-product`; `outcome:"passed"` for production, or `outcome:"prototype"`, `prototype_only:true`, `harness_product_schema_outcome:"passed"` and explicit `blocking_reasons` for a product prototype; catalog/import-plan.json. Non-product needs rationale. Prototype catalog cannot pass verify/release. |
| scope | feature-matrix.json {requirements:[{requirement_id,approach,acceptance}]}; composition.json {services:[{id,requirement_ids,acceptance_checks}]}; service checks include activate, positive, negative; classify every requirement |
| marketplace | services/marketplace-decisions.json {decisions:[{requirement_ids,selected,rationale,checked_at}]}; third-party selections also need official_sources, mandatory_coverage, cost_model, compatibility; cover every selected requirement, including native-only rationale; preserve explicit requirement.provider_id |
| scaffold | bootstrap.json: isolated runtime, dependency and startup checks |
| research (ecom-research, before design; enforced by the design checkpoint and `validate-research`) | research/company.md (dated sources, every intake company link), research/competitors.json (schema; >=5 direct, >=3 aspirational, every intake-named competitor, page_types_captured matching crawler captures), research/category-conventions.md (home/collection/product/cart citing competitors), research/brand-sprint.md when brand inputs are missing or need help; uncaptured sites need a named human waiver in research/waivers.json |
| concept (ecom-concept, between research and design; precondition of the design checkpoint) | design/concept.json: three directions rendered as home + PDP variants of the design preview in the client theme, each naming its seven-axis signature system, pairwise different on 4+ axes; owner pick with human approval; `cli.py validate-concept` |
| design | Passed research; crawler captures of every discovered page type at 390 + 1440 px plus URL research + reference-design-system.html under REFERENCE-RESEARCH.md when URLs are supplied; client signature layer + design preview in theme code; design/design-record.json (design, quality_plan, readiness) stamped by `cli.py stamp-design`; design/brief.md, tokens.json, page-map.json; design/reference-observations.json v2 structured teardowns covering exactly every supported moodboard image and crawled storefront screenshot (optional or explicit empty when neither exists); one primary direction, real variant/slot/token mappings, desktop/mobile hero and product/collection grid approval before full page generation, responsive states |
| assets (ecom-assets; after design approval, before implement) | media/asset-brief.json (approved direction + factual sources by hash), media/asset-manifest.json (every storefront image with role `factual` or `art_directed`, source hash, brief hash, image_agent QA, non-visible provenance), media/art-directed/, media/qa/; `validate-assets --require` passes |
| admin-model | design/editability.json; each merchant field has id, requirement_id, kind, source_of_truth, admin_surface, read_paths, surfaces; planned readers may be absent; agency_owned entries have id, owner "agency", category, signature-layer paths, rationale |
| plan | test-plan.md and schema-valid tasks.json with requirement_ids, depends_on, status, owned_paths, scenario IDs |
| review | review.json {reviewer_id,independent:true,findings:[{severity,status,...}]}; unresolved P0/P1/critical/high blocks delivery |
| verify | acceptance.json {requirement_ids,surfaces,services:[{id,status:"verified",environment_id,evidence}]}; all selected scope and responsive web |
| release | release-manifest.json {status:"released",environment_id,deployment_id,operator,rollback_evidence,postdeploy_evidence}; both proof references must be current release evidence naming that deployment_id and check ID rollback or postdeploy respectively |

For native-only marketplace decisions use selected:"native" plus rationale; custom needs justification. Non-product scope still needs catalog rationale. Mark a third-party service installed/configured/activated/verified separately in its contract. Native apps remain separate deliverables with signing, account/payment/deep-link/device acceptance. A responsive browser is not native proof.

Run `harness:check`, `harness:test`, validate, inventory --check and affected platform checks. Complete a generated-client clean install/validate/start check. Live credentials, purchases, installation consent, test payments and production activation follow actual session authorization. Retain costs, renewals, recovery objectives and operator ownership in the handoff.

Operational bookkeeping in services/lifecycle.json, services/activation-evidence.json, catalog import results and platform ID ledgers does not invalidate solution scope. Marketplace decision installation_status/activation_status/verification_evidence are outcomes; provider/fit/cost decisions remain contracts. Decisions that change declared behavior intentionally invalidate consumers. Nested business status remains meaningful. Final verification rechecks scope/marketplace consistency, so unsupported selected scope or an excluded still-required service cannot be hidden by progress status changes.

Release integrity requires separate named rollback/postdeploy checks bound to deployment_id. Template checks and local simulated evidence cannot stand in for a linked store, sandbox provider or native device. Global stage approvals refer to the integrated candidate; task slice history is the mandatory TDD/regression trail.

Leases require a declared pending/in-progress task with owned_paths and passed dependencies. Active leases cannot change runtime slot capacity or overlap another worker's path ownership. Confirm worker termination before release; lease metadata does not observe or kill processes.

Each fresh client repository gets an independent project_id UUID, even if its client slug is reused. Repository clones preserve that identity; a new scaffold does not. Resume upgrades legacy identity without discarding history. Evidence from another new repository cannot pass by reusing the same slug.

Resume also revalidates passed evidence record/artifact integrity and current review/verification output integrity. Evidence-only corruption or expired current acceptance marks affected stages stale even when source and inputs have not changed.

## Client-specific parametric design

Read [ART-DIRECTION.md](ART-DIRECTION.md) first. It is the positive quality bar:
annotated exemplars, a checkable definition of bold, the generic anti-pattern fail
rule and a required concrete `signature_system` in the design record (`design-record.json`).

<!-- platform:shopify -->
Follow [the client design contract](DESIGN.md). Order: URL reference research ->
<!-- /platform -->
<!-- platform:wordpress -->
Follow Follow Follow [the client design contract](DESIGN.md). Order: URL reference research ->
<!-- /platform -->
`ecom-concept` (three previewed directions, owner pick) -> `ecom-design` (signature
layer + preview in theme code, then `cli.py stamp-design`). Design approval requires
the stamped `design-record.json` (legacy `client-design.json` is read for one version),
a signature layer that differs from the boilerplate baseline, component/state mappings, conditional reference observations
and named design review evidence. `bun run harness:design` enforces exact moodboard
coverage, hashes and safe paths; reviewers judge observation/provenance truth and
human approval. Verification and release must prove the implementation matches the
approved primary direction and responsive/state rules.


## Art-directed asset production (ecom-assets)

Imagery sets the visual ceiling. A catalog in one neutral studio style forces a neutral
site. Once the primary direction and key previews are approved, and before `implement`,
run [ecom-assets](../skills/ecom-assets/SKILL.md). It reads the approved signature system
(colour fields, plinths, crop, room-scene style, treatment) and writes
`context/media/asset-brief.json`. `agents/image_agent/scripts/harness_bridge.py prepare`
turns the brief into Product Studio jobs (an image_agent global design plus a per-product
`design.json` with one mockup per role). The agent runs `/product-studio` per job. After
that, `qa-text` checks for baked-in text and `collect` writes
`context/media/asset-manifest.json`.

Truth rules, enforced by `validate-assets` and by every checkpoint from `implement` on:
- PDP primary and gallery images are `factual` client originals.
- `art_directed` derivatives trace to a hashed factual photo of the same product and to the
  current brief.
- They carry a passing image_agent fidelity gate: geometry, colour and materials unchanged.
- No image carries baked-in text (shot labels such as "1 Hero", spec callouts,
  "Estimated").
- Provenance lives in admin media metadata or alt context, never as a visible caption.
- Rendered source and design previews must not show internal provenance wording such as
  "generated room concept".

`context/media/` is outside the input-drift domains, so producing assets does not reset
intake or design. Pixel fidelity remains a recorded judgement, not something code can
prove.

## Browser-based visual and performance gates

`ecom-visual-qa` sits between implement and verify. `packages/verify/capture.mjs` drives the real
storefront in Chromium and signs `observations.json` with the runner key (kept outside `context/`).
`visual-judge.mjs` scores art direction and distinctiveness in a separate vision-model session,
and `starter-similarity.mjs` fails pages that still match the unmodified boilerplate. The review
gate reads those signed records, not agent-typed scores. Design approval is recorded only through
`cli.py approve`, using a token from outside the run. `ecom-verify` also runs the Lighthouse CI
budgets in `packages/verify/lighthouserc.json`. See [QUALITY.md](QUALITY.md) sections 4 to 6.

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

### Revising an existing generated storefront

Start with the user's reported defect and prior benchmark evidence. Record a
source-linked issue-to-screen acceptance table, then fix the responsible adapter,
layout, interaction or media treatment. Validate the affected route/state/viewport
set in a real browser and update current evidence; do not replace a layout request
with a theme-only change or treat passing tests as visual acceptance. See
[QUALITY.md](QUALITY.md) for the corrective-iteration contract.

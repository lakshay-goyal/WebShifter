---
name: ecom-implement
<!-- platform:shopify -->
description: Implement a tested Shopify client feature with existing components, admin-bound settings and bounded workers.
<!-- /platform -->
<!-- platform:wordpress -->
description: Implement WordPress client slices with component reuse and bounded parallel work.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-implement — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Require task ownership, contracts, design and red/regression baseline. Read the named inventory entries then their actual source. Reuse packages/components, storefront sections and commerce-core before adding duplicate behavior. Pass client values from verified admin-backed models; never introduce client copy/assets/rules as component defaults. Route selected custom service/mobile work to their skills.

Parallelize independent owned paths with coordinator leases; default 2–3 workers, normal cap 5, exceptional cap 10, effective cap limited by runtime. No uncontrolled nested workers. Preserve Shopify auth/webhook helpers, server-only credentials and buyer/request isolation; Oxygen consumers must remain Web API compatible. Check GraphQL errors and mutation userErrors. Implement provider configuration and activation tasks separately from code completion.

Run tests green, refactor, review new literals and update affected knowledge. Merge workers sequentially, then rerun integrated tests. Workers return scoped results; coordinator alone updates shared state and handoff. Never weaken assertions or claim live success from mocked tests.
<!-- /platform -->
<!-- platform:wordpress -->
# WordPress implement

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Require trustworthy red evidence, contracts and owned paths. Query registry entries before reading relevant source. Reuse component renderers, live sections and commerce classes; business behavior lives in owning modules and presentation in theme. Preserve native Woo session/checkout/variation behavior, use Woo CRUD/HPOS and server-only credentials. Generate the MU loader with agency sync; never hand edit it.

Delegate only independent tasks with path ownership and bounded worker leases. Workers must not recursively exceed the global cap. Serialize shared files/state and integrate patches one at a time. Use ecom-service for custom plugins/integrations and ecom-mobile for native apps; satisfy all selected PRD services. Wire merchant fields to the agreed admin store and runtime readers, including assets and palette values.

Run red tests to green, refactor and execute affected integration/regression checks after merge. Capture evidence and update inventory for new components/classes/services. Record actual provider activation separately; no placeholder newsletter/payment/CRM success. Run editability checks before review and report remaining blockers honestly.
<!-- /platform -->

## Client theme ownership

<!-- platform:shopify -->
This stage owns and builds the client storefront's theme and style layer, including the signature layer in `apps/storefront/app/signature/` and `apps/storefront/public/signature/`. Build signature sections there as bespoke components that take merchant content as props; keep the `agency_owned` paths in editability.json in step with the files.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
This stage owns and builds the client theme `wordpress/themes/<theme>/`, including its signature layer `signature/`. Build signature sections, fonts, motifs and decorative layers there; signature sections render merchant content from blocks, Woo or settings. Keep the `agency_owned` paths in editability.json in step with the files.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Preserve art direction through the real adapter

Read [the three-input contract](../../harness/THREE-INPUTS.md) and the approved
asset/component plan. A primitive's flexible media slot does not imply the saved
page-composition schema exposes that slot. If the direction needs multiple layers,
oversized type or a new section, extend its typed schema, server validation, admin
editor/persistence and runtime consumer together, or implement a bounded client
composition with the same editable fields. Do not silently reduce it to the starter
hero. On WordPress, native PHP/Gutenberg remains the default; a requested headless
TypeScript consumer is explicit additional implementation scope.

Bind media slots by role from `context/media/asset-manifest.json` (written by
[ecom-assets](../ecom-assets/SKILL.md)). PDP primary and gallery slots take only
`factual` images. Hero, category, card and room-scene slots take the `art_directed`
derivatives. Store each derivative's provenance in admin media metadata (or alt
context) and never render it as a caption, badge or overlay. Set oversized type,
prices and specs in HTML/CSS, never in pixels. `validate-assets` runs at this
checkpoint.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-implement: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Use a common product-detail view model/presentation for fixture and live adapters. Preserve supplied fields/media with verification and publication status; expose missing facts as review dependencies. Render full approved article bodies/structured blocks, never an API summary as the full page. Derive relevant filters from approved attributes. Keep explicit bounded parameter contracts and successful typed/native contract proof tied to the source. Add semantic data-quality-* hooks where measurements need them; use the read-only browser observer and real interaction/screenshot evidence. Run implementation quality acceptance after integrating the actual page set.

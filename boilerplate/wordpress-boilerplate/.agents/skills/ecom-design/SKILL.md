---
name: ecom-design
description: Create responsive WordPress page compositions and editable brand tokens from client assets.
---

# WordPress design

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Visually inspect all images in `context/assets/moodboard/` in bounded batches, recording file hashes, source/rights if supplied, observations and intended influence. Use PRD audience/genre and actual product assets; reference artwork is not automatically licensed to publish. Produce `context/design/brief.md`, `tokens.json`, `page-map.json`, `component-map.json` and `state-matrix.md`.

Retrieve matching component and section entries from the generated registry before inspecting owning code. Compose `agency-ui/*` and live `agency-storefront/*` blocks; preserve native Woo cart/checkout. Define mobile/tablet/desktop layouts, fluid text/image behavior, keyboard/touch interactions and loading/empty/error/validation/out-of-stock states. Identify editable copy, media, layout, typography, spacing and palette controls through Site Editor or custom inspector/settings UI.

Generate client token fragments with packages/design-tokens, pass the client fragment explicitly via --tokens to apply-theme.mjs, and inspect actual Site Editor overrides. Static tokens are defaults; client-editable changes must persist and propagate at runtime. A redesign cannot require a code deployment for routine content or brand edits. Validate in a concrete preview; use Figma when requested, with review status recorded.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-design: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.

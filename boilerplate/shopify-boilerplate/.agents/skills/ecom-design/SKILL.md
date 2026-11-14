---
name: ecom-design
description: Create a responsive Shopify design system from client facts and moodboard using existing components.
---

# ecom-design — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Visually inspect every context/assets/moodboard image in batches. Record source/hash, actual observations, intended inspiration and publishable rights separately. Combine client audience/genre with approved brand and actual catalog imagery. Read context/knowledge component/section entries; choose reuse before extension before new implementation.

Write context/design/brief.md, tokens.json, page-map.json, component-map.json and state-matrix.md. Cover all selected web/admin/mobile surfaces with responsive layouts, keyboard/touch use, zoom, long content and loading/empty/error/stock/variant states. Define client-editable typography, colors, spacing/density, images, labels, section order/visibility and merchandising through ecom-admin-model. Do not bake moodboard pixels or client copy into JSX/CSS. Tokens in files are design specifications, not a substitute for dashboard-editable runtime values. Produce a concrete preview; record selected direction and unresolved choices. Figma is optional unless requested.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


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

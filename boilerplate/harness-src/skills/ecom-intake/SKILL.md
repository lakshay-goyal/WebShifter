---
name: ecom-intake
<!-- platform:shopify -->
description: Read all client PRD and toolbook requirements, including services and mobile deliverables, and generate questions.
<!-- /platform -->
<!-- platform:wordpress -->
description: Read the entire client PRD and toolbook and capture all WordPress project requirements.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-intake — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read every document under context/intake, using a coverage ledger for long documents. Extract company/audience/genre, positioning, markets, locale/currency, product types, design constraints, workflows, integrations, budget, launch scope and operating owner. Treat responsive web as required; distinguish native iOS/Android, PWA and responsive web. Include non-storefront services such as CRM, fulfillment, ERP, booking, support, email, analytics, automations, reporting and custom apps whenever the PRD requires them.

Write context/client-profile.json, requirements.json and intake-coverage.json. Give each requirement a stable ID, provenance, measurable criteria, target surface and dependencies. Generate context/questions.md only for missing/conflicting information; preserve existing answers. Each question explains why it matters and which task it blocks. Explicit client provider choices constrain marketplace research; never silently substitute. Continue independent work while questions are pending. Exit with every PRD section accounted for and no omitted service hidden behind a generic ecommerce label.

## Packaging and completion

Complexity: **medium**. Suggested supporting subfolders: **1–2**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress intake

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read every document in `context/intake/` with a section-level coverage ledger; record unreadable files instead of silently ignoring them. Extract business, audience, positioning, markets, language, content, visual direction, products and ALL requested services. Include bookings, memberships, learning, events, forms, CRM, email, analytics, integrations, automation, administrative tools, custom plugins and mobile when stated; ecommerce is not the only scope.

Write `context/requirements.json`, `client-profile.json`, `intake-coverage.json` and `questions.md`. Give requirements stable IDs, source references and observable acceptance criteria. Questions need ID, rationale, dependent requirement, blocking stage and preserved answer. Distinguish native mobile from responsive web; responsive is required in either case. Ask about operating costs, expected traffic/order volume, editor roles and what clients must change themselves. Continue unrelated tasks while missing answers block dependent work.

## Complexity budget

Medium step: normally 1–2 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Three-input compilation

Follow [THREE-INPUTS.md](../../harness/THREE-INPUTS.md). Read the original business
intake and `context/intake/guidelines.md`, then reconcile references without turning
visual motifs into functional requirements. Separate confirmed facts, proposed
defaults and unresolved launch rules. Derive the build-readiness record with design;
the client supplies three input groups, not the harness JSON. Preserve all requested
services while distinguishing agreed launch scope from exploratory checkboxes.
Record the actual native/headless architecture and explicit TypeScript expectations.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-intake: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.

## Reference URLs

Capture every supplied website and substantive research citation in
`context/assets/moodboard/references/urls.json` using the harness template. Record
every competitor the client names (name and URL) as `client-profile.json.competitors`.
Record the client's own store, social, marketplace and review links as
`client-profile.json.company_links`. ecom-research must research all of them, and
`validate-research` also extracts them from intake answers. Record brand inputs that
are marked missing or "needs help" as such. They trigger ecom-research's brand sprint,
not a neutral default. Prefer
canonical source pages over image proxies, favicons and tracking links. Clients
need not supply screenshots. Preserve each source's study focus and hand live
inspection to ecom-design under [REFERENCE-RESEARCH.md](../../harness/REFERENCE-RESEARCH.md).


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Derive industry, customer jobs, positioning, locale/languages, must-show facts, reference priorities and keep/avoid preferences from the actual intake. Preserve conflicting or missing facts. Do not assign fonts/colors from industry or gender stereotypes. The agent creates internal contracts; do not require the client to author JSON.

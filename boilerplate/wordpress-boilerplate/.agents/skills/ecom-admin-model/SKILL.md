---
name: ecom-admin-model
description: Define and verify client-editable WordPress content, design and service settings.
---

# WordPress admin-model

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read [editability mapping and three verification layers](references/editability.md). Enumerate every merchant-content copy, image, product field, link, section order/visibility choice, small palette and business/service setting in `context/design/editability.json` `fields`. Record agency-owned art direction (fonts, motifs, shape language, signature sections, decorative layers in `wordpress/themes/<theme>/signature/`) under `agency_owned` instead; it needs no admin editor. Each merchant field needs id, requirement_id, kind, source_of_truth, admin_surface, read_paths and verification.admin_roundtrip / verification.visual_regression evidence references.

Choose native products/categories/orders, pages/patterns/navigation/media, Site Editor global styles/block attributes, registered CPT/meta, or Settings/Options API with actual UI. Add a custom module/admin interface only for missing controls. Establish permissions, sanitization, defaults, migrations, preview/publish, reset/export and cache invalidation. Read through WordPress/Woo APIs; do not leave an unused setting or replace a code literal with an inaccessible config file.

At this pre-implementation stage, run `python3 .agents/harness/cli.py validate-editability-plan` to validate the planned field contracts. Missing future controls/readers become explicit implementation and test tasks, never claims of completion. During implementation and final verification, run static audit, persist/reload an admin edit, then observe changed web/native output without rebuilding. Cover every mapped field through automated or recorded manual evidence. Developer constants/protocol identifiers may remain with documented rationale; client-specific business/presentation literals may not. Reject delivery if any required field lacks a real editor, connected runtime reader and evidence.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-admin-model: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.

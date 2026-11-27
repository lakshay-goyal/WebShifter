---
name: ecom-admin-model
description: Model Shopify content, design and business settings so clients can edit them through dashboards without code changes.
---

# ecom-admin-model — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read [editability contract](references/editability.md). Enumerate every merchant-content value used by selected surfaces, including text, imagery, URLs, navigation, a small palette, section order/visibility/variants, locale, merchandising and service rules. Record agency-owned art direction (fonts, motifs, shape language, signature sections, decorative layers in `apps/storefront/app/signature/`) under `agency_owned` instead; it needs no admin editor. Map each to a real Shopify admin surface or planned authenticated embedded-admin control, persisted resource, runtime reader and cache invalidation behavior.

Write context/design/editability.json and admin-model.md. Use native products/collections/pages/menus where suitable; use verified metafield/metaobject definitions or app-backed settings for remaining structured content. Plan both editor and reader as downstream ecom-test/ecom-implement tasks; do not implement them during this pre-plan stage. A local JSON config is not client-admin editability. Validate types, ranges, media references and permissions; preserve drafts/revisions where needed. Design tokens must flow from persisted settings into web CSS variables and selected native consumers. Prevent arbitrary executable CSS/HTML inputs.

Run `python3 .agents/harness/cli.py validate-editability-plan` to validate this stage; planned read_paths may refer to files not yet created. Plan three later evidence layers: source/manifest audit, admin-to-runtime integration tests, and real dashboard edit/publish/refresh/revert checks without code rebuild. They become mandatory at ecom-verify/release, not a prerequisite to planning implementation. Track unresolved bindings as explicit downstream tasks or blocking scope decisions.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-admin-model: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.

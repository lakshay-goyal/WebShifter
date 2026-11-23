---
name: ecom-mobile
description: Deliver responsive Shopify web experiences and, when requested, a native mobile application.
---

# ecom-mobile — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read [surface verification](references/mobile.md). All web pages must work at representative phone/tablet/desktop widths, keyboard and touch, zoom and long content. A responsive site does not fulfill an explicit native iOS/Android requirement. Route PWA/native/web scope separately in requirements.

For native scope, inspect apps/mobile/AGENTS.md and installed Expo major, then current matching official docs before API work. Reuse public commerce client and pure commerce rules. Current source is App.tsx; an Expo Router requirement needs an explicit migration task, not an assumption it already exists. Add needed navigation, accounts, cart/Checkout Kit, deep links, offline/error handling and notifications only as scoped. Brand/content/settings must read the same admin-owned source with validated public projection.

Record device/build matrix, responsive screenshots, native test evidence, signing/distribution prerequisites and store-submission tasks under context/mobile and evidence. Never expose Admin/private tokens. Build/sign/submit only within actual authorization. Web screenshots or typechecks cannot replace native device checkout evidence.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-mobile: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.

---
name: ecom-mobile
description: Deliver responsive WordPress web and a native mobile application when selected.
---

# WordPress mobile

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read [surface verification](references/mobile.md). Responsive web is mandatory regardless of native scope: test actual pages and states at representative phone/tablet/desktop widths, long content, zoom, keyboard, focus, touch and image behavior. Reuse semantic design tokens and responsive components; hiding overflow does not prove usability.

If the PRD requires a native app, plan and build a separate client app; this WordPress baseline has no completed native app. Evaluate a compatible mobile builder/plugin via ecom-marketplace or implement the chosen frontend through supported APIs. Specify identity/session/token storage, public versus private API boundaries, cart/checkout, deep links, offline/error states, notifications and admin-managed content/design feeds. Never embed Woo admin consumer secrets in a mobile bundle.

Write integration/device tests before custom behavior. Verify login/logout, entitlement/customer isolation, product changes, checkout return and admin content/design propagation on actual selected platforms. Record signing/store-account/provider dependencies and device evidence. A responsive site, a headless module or a successful JS build does not satisfy a native-app requirement.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-mobile: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.

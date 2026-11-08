---
aliases: [Agency Design System, Design System Home, Starter Shifter UI]
tags: [design-system, ecommerce, router]
version: 0.5.0
---
# Starter Shifter ecommerce system

Shared UX contracts for storefront, marketplace, grocery and delivery applications. **Client themes vary; trustworthy information, accessible behavior and predictable tasks remain consistent.** Version 0.5.0 is a product-first storefront refresh: warm neutral surfaces, near-black typography, accessible two-tier borders, shared gold rating versus rating text, and redesigned product cards, header, purchase panel, PLP, PDP and cart examples. All 45 components keep their variant APIs, and every reference page is checked in light/dark and narrow widths. It is a reference library; live platform acceptance belongs to each client.

## Read only what the task needs

| Task | Start here |
| --- | --- |
| Build a store | [Ecommerce UX](guides/Ecommerce%20UX%20-%20Core%20Rules.md) → [workflow](guides/Component%20First%20Development%20-%20Agent%20Workflow.md) |
| Pick a variant and tweak values | [Commerce variant playbook](guides/Commerce%20Variant%20Library%20-%20Authoring%20Playbook.md) |
| Find a component | [Vault map](Vault%20Map%20-%20Navigation.md) → [compact index](agent-index.json) → [staged context](guides/Agent%20Context%20Loading%20-%20Workflow.md) |
| Inspect HTML and Tailwind | [Browser catalog](previews/index.html) → component `reference/` |
| Brand a client | [Token guide](tokens/Design%20Tokens%20-%20Guide.md) → [tenant architecture](guides/Client%20Tenants%20-%20Architecture.md) |
| Design a journey or state | [Commerce journeys](guides/Commerce%20Journeys%20-%20Guide.md) → [state matrix](foundations/Interaction%20States%20-%20Foundation.md) |
| Approve and hand off | [Client deliverables](guides/Client%20Deliverables%20-%20Presentation%20and%20Implementation.md) → [project setup](guides/Client%20Project%20Setup%20-%20Guide.md) |
| Open editable designs | [Figma library](figma/Figma%20Library%20-%20Index.md) |
| Integrate platform data | [Adapters](adapters/Platform%20Adapters%20-%20Overview.md), exact platform/version/surface |
| Change the system | [Agent rules](AGENTS.md), [contribution template](governance/Component%20Documentation%20-%20Authoring%20Template.md), [release rules](governance/Releases%20and%20Client%20Upgrades%20-%20Guide.md) |

## Source of truth

Per-reference metadata JSON owns IDs, paths, dependencies and status; build generates the catalog and discovery projections. JSON in `tokens/` and `themes/` owns values. Component Markdown owns anatomy, inputs and behavior. HTML plus Tailwind `@apply` styles owns runnable web examples. Figma mirrors the recorded reference states. Platform adapters own actual cart, checkout, authorization and fulfilment.

The ecommerce profile is the default. Optional legacy marketing/dashboard IDs remain discoverable for existing consumers; load them only for an explicit project need. Do not read the entire vault.

```sh
npm ci
python3 tools/build.py
python3 tools/validate.py
npm run preview
npm run test:browser
```

Preview at `http://127.0.0.1:4173/previews/`. Generated CSS works offline. Export only the selected dependency closure and record version/hashes. Client releases are explicit; central edits never silently change deployed stores.

[Status](governance/Design%20System%20Status%20and%20Roadmap.md) · [Evidence](references/Ecommerce%20UX%20-%20Research.md) · [Release](releases/Version%200.5.0%20-%20Release%20Notes.md)

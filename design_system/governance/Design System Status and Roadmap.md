# Current status and boundaries

[Governance](Design%20System%20Maintenance%20-%20Overview.md) · [Release](../releases/Version%200.1.0%20-%20Release%20Notes.md)

## Status vocabulary

| Status | Meaning |
| --- | --- |
| draft | Incomplete contract or implementation |
| reference | Runnable canonical example; project acceptance still required |
| guide | Adaptation instructions or illustrative snippet without runtime validation |
| validated | Named runtime/version and recorded acceptance evidence exist |
| deprecated | Existing use has a documented migration path |

0.5.0 contains 45 component references — each a multi-variant commerce library with documented sizes, tones, states and customization hooks — six layout references, 17 pattern references and 12 page recipes. The default ecommerce profile resolves 53 IDs; 27 remain optional. Tailwind compiles the web references; Figma mirrors recorded states. Tenant-scoped theme export is implemented; production tenant data isolation is an application responsibility. Shopify, WordPress, Odoo and React adapters are guides. No adapter is marked runtime-validated. Automated reference checks and outstanding manual checks are recorded in [the QA report](../previews/qa/Design%20System%20-%20Validation%20Report.md).

## Priority next work

1. Adopt collection → product → cart in an actual Shopify theme. Record editor reloads, real variant/cart outcomes and accessibility acceptance.
2. Reproduce that slice in a WordPress/WooCommerce installation. Refine contracts where the second platform exposes assumptions.
3. Add complex widgets only for a real need: combobox, command menu, date-range picker, data grid, chart, tree view, rich text and robust file-upload queue. Prefer maintained accessible implementations where appropriate.
4. Add approved brand themes, actual font assets and licensed icon family choices after ownership is established.
5. Consider a framework registry/package after at least two real adoptions show stable distribution requirements.

No background sync, remote deployment, production authentication, payments, tracking, real cart API or platform installation is included. The consent UI is a reference only. “Kumas” remains unidentified.

## Maintenance cadence

When touching a component, review its source date, limitations and adoption feedback. Review releases against client version inventories before upgrades. A periodic maintainer review is recommended, but no scheduled automation is configured.

Navigation tooling: generated hierarchical maps and compact discovery, selective dependency/context manifests, CSS ownership and six repository skills are implemented. [Audit](Notion%20Navigation%20-%20Audit.md) distinguishes offline retrieval measurements from pending live model usage and fresh-session skill activation. Reference sources and the local Figma import snapshot are 0.5.0. The manifest maps 73 native nodes and lists seven local-only references in `pendingNative`; the audited native file still shows the 0.2.0 button family. Run `figma/import-library.js` in an empty Design file, save the ledger it shows, then run `python3 tools/figma_nodeids.py --ledger figma/import-ledger.json` to record the real IDs and refresh the Button family mapping. Variant authoring follows the [commerce variant playbook](../guides/Commerce%20Variant%20Library%20-%20Authoring%20Playbook.md).

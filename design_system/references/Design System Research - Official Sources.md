# Research sources and provenance

Checked 2026-10-16. The user-supplied conversation is the requirements source; these official documents informed format, interaction and adaptation choices. Agency styling, directory layout, token names and workflow are authored here. No third-party component code or design screenshots were copied.

| Source | What it informs | Boundary |
| --- | --- | --- |
| [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/) | Token types and alias representation | Community Group report; this builder supports a documented subset |
| [WAI-ARIA APG patterns](https://www.w3.org/WAI/ARIA/apg/patterns/) | Interaction research | Guidance requires implementation testing |
| [Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) | Panel relationships and keyboard behavior | Reference uses horizontal manual activation |
| [Modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Focus and dismissal expectations | Native dialog chosen for the reference |
| [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) | Show/hide interaction | Native details/summary used where practical |
| [Tooltip](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/) | Supplemental noninteractive descriptions | Not for essential or interactive content |
| [WCAG quick reference](https://www.w3.org/WAI/WCAG22/quickref/) | Accessibility acceptance targets | Automated checks do not certify conformance |
| [MDN dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog) | Native dialog behavior | Support and actual flows need project verification |
| [Shopify theme architecture](https://shopify.dev/docs/storefronts/themes/architecture) | Snippet/section/template adaptation | Storefront themes only |
| [Shopify checkout extensions](https://shopify.dev/docs/api/checkout-ui-extensions/latest) | Restricted-surface boundary | Verify selected API version and target |
| [WordPress global styles](https://developer.wordpress.org/themes/global-settings-and-styles/) | theme.json mapping | Merge into the actual theme |
| [WordPress theme.json v3](https://developer.wordpress.org/block-editor/reference-guides/theme-json-reference/theme-json-living/) | Generated example version | Match schema to installed WordPress |
| [Odoo Owl](https://www.odoo.com/documentation/19.0/developer/reference/frontend/owl_components.html) | Web-client component mapping | Indexed official excerpt checked; direct retrieval failed |
| [Odoo QWeb](https://www.odoo.com/documentation/19.0/developer/reference/frontend/qweb.html) | Template adaptation reference | Indexed official excerpt checked; direct retrieval failed |
| [shadcn registry](https://ui.shadcn.com/docs/registry) | File distribution inspiration | Local registry is not schema-compatible |

When a platform version or behavior matters to implementation, recheck its official versioned documentation and the actual runtime. A source-check date is evidence of research, not a guarantee of future compatibility.

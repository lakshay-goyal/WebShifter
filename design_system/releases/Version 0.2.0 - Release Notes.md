# Ecommerce reference release 0.2.0

2026-10-18. [Home](../Design%20System%20-%20Home.md) · [QA](../previews/qa/Design%20System%20-%20Validation%20Report.md)

Ecommerce-first discovery: 41 core IDs and 32 optional IDs, with stable dependencies. Two new references cover unknown delivery terms and confirmed order status. Shared ecommerce UX rules define information priority, purchase actions, honest totals/ETAs and recovery. They are testable defaults, not a retention guarantee.

All reference styles now compile through pinned Tailwind 4.1.14 using `@apply` and semantic CSS-variable utilities. HTML and interaction hooks stay portable. Component role aliases augment primitive/semantic JSON. A tenant theme exporter scopes validated overrides to an independent document root. Editable Figma representations and a local importer complement the web references.

## Migration

Run `npm ci` before Python build/export; a Tailwind compiler is now required. Import compiled `assets/design-system-bundle.generated.css` in the browser; raw component `.css` and the generated import bundle are Tailwind build inputs. Preview catalog CSS is compiled too. Exports include compiled CSS and portable Tailwind source. Do not serve `@apply` source directly.

The purchase panel's sample action is now Add to cart; the clearly labeled sample still only announces a selection. Review downstream label-dependent tests. Default catalog discovery filters to ecommerce; optional IDs remain available under All references. Preserve local customizations through three-way adoption review.

## Boundaries

Tenant data isolation is an application architecture contract, not a shipped backend. Checkout, authentication, delivery estimates and order events require actual platform integrations. Figma mirrors the recorded reference state; application states, browser semantics and lifecycle remain code contracts. Manual assistive technology, zoom/RTL and platform acceptance remain pending.

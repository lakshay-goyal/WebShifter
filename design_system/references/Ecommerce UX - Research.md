# Ecommerce evidence and decisions

Reviewed 2026-10-18. Public web content; no authenticated checkout or live native-app audit. Search snapshots may be older than this review. No copied logos, product photos or proprietary Figma kits are included.

0.5.0 visual direction: [storefront visual direction](Storefront%20Visual%20Direction%20-%202026.md) records the product-first palette, card, PDP, PLP and header evidence used for the default theme.

Deeper 0.4.0 research: [Ecommerce pattern research](Ecommerce%20Pattern%20Research%20-%202026.md) (marketplace/POD/electronics variant catalog), [Skill component requirements](Skill%20Component%20Requirements%20-%20Brief.md) (storefront-best-practices distilled to per-component musts) and [shadcn API pattern research](Shadcn%20API%20Pattern%20Research%20-%202026.md) (variant-API conventions for the `ss-` model).

| Primary reference | Observation | Agency inference |
| --- | --- | --- |
| [Amazon India](https://www.amazon.in/) and [listing](https://www.amazon.in/online-shopping/s?k=online+shopping) | Listings group product identity, price, options and delivery information | Keep decision-critical information together; do not reproduce promotional density |
| [Flipkart](https://www.flipkart.com/) | Public homepage emphasizes search and category-led discovery | Keep search and navigation easy to find; homepage is not evidence of checkout behavior |
| [Meesho](https://www.meesho.com/) | Public page surfaces search, returns and cash-on-delivery reassurance | Show only policies/payment methods applicable to the selected product and location |
| [Blinkit FAQ](https://blinkit.com/faq) | Fees, timing, cancellation and issue handling depend on context | Resolve location before a promise; expose fees and changes; link order support |
| [Zomato](https://www.zomato.com/) | Public entry point organizes discovery around location and food | Delivery applications need serviceability and fulfilment context before ordering |

These observations inform [agency UX rules](../guides/Ecommerce%20UX%20-%20Core%20Rules.md); they do not establish a universal layout or causal retention benefit. Treat all sample policies, prices and timestamps in references as illustrative.

Implementation references: [Tailwind CLI](https://tailwindcss.com/docs/installation/tailwind-cli), [directives](https://tailwindcss.com/docs/functions-and-directives), [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Repository Tailwind version is pinned in package-lock.json; current online docs may describe a newer minor version.

Compression: read [Caveman Compress](https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman-compress/SKILL.md). Its CLI is not installed and sends document contents to another model provider. This revision applies concise editing locally, preserves technical contracts and measures word counts; no external compression service ran.

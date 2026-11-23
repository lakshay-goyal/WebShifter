# Platform adapter router

[Home](../Design%20System%20-%20Home.md) · [Two-vault workflow](../guides/Platform%20and%20Design%20Vaults%20-%20Agent%20Workflow.md)

All included adapters are **guides with illustrative source**, not installed or validated platform packages. Their job is to preserve component intent through each platform’s native structure. Read the exact platform version and surface in the separate platform vault before integration.

| Target surface | Read | Reusable units | Status |
| --- | --- | --- | --- |
| Shopify online-store theme | [Shopify](shopify-theme/Shopify%20Storefront%20Theme%20-%20Adapter.md) | Liquid snippets, sections, blocks, theme assets | Guide + sample snippets |
| WordPress block theme / WooCommerce | [WordPress](wordpress-block-theme/WordPress%20and%20WooCommerce%20-%20Adapter.md) | theme.json, block styles, patterns, dynamic blocks as needed | Guide + generated token mapping |
| Odoo website / Odoo web client | [Odoo](odoo/Odoo%20Website%20and%20Web%20Client%20-%20Adapter.md) | QWeb / Owl and appropriate assets | Guide + illustrative QWeb |
| React or similar framework | [React](react/React%20-%20Adapter.md) | Shared props/components and lifecycle-aware hooks | Guide + small JSX example |
| Other or restricted surfaces | [Generic](generic/Other%20Platforms%20-%20Adapter%20Guide.md) | Platform-native equivalents | Evaluation checklist |

A Shopify checkout extension, embedded admin application and storefront theme are different surfaces. Do not assume a theme CSS file can style every surface. The same distinction applies to WordPress editor/front-end and Odoo website/web client.

## Adapter responsibilities

Map slots and variants, bind tokens, escape untrusted content, use native localization/money/date formatting, bind authoritative business data, preserve labels and keyboard behavior, initialize/dispose scripts, and expose allowed editor settings. Record unsupported features and validation evidence.

The flattened [system bundle](../assets/design-system-bundle.generated.css) is a convenient reference artifact. Production should export the required dependency closure and reconcile the base/reset with the host theme. Avoid loading the import-based development stylesheet into a platform that cannot resolve the vault folder structure.

# WordPress block theme and WooCommerce adapter

[Adapters](../Platform%20Adapters%20-%20Overview.md)

**Status:** guide, illustrative PHP, and generated theme token mapping; no WordPress/WooCommerce installation is part of this vault. Confirm the actual core, theme and plugin versions.

WordPress exposes global settings and styles through `theme.json`, including editor controls and front-end styling. Register presets from the central tokens and map native blocks into the same semantic decisions. [Global settings and styles](https://developer.wordpress.org/themes/global-settings-and-styles/)

## Mapping and source

`tools/build.py` generates [wordpress-theme.generated.json](reference/wordpress-theme.generated.json) from the agency-default light token snapshot. It uses theme.json version 3, introduced in WordPress 6.6; choose the schema matching the target WordPress version and merge the fragment into the existing theme rather than replacing it. [Version 3 reference](https://developer.wordpress.org/block-editor/reference-guides/theme-json-reference/theme-json-living/)

The generated palette, font families, font sizes, spacing and layout values are an initial mapping. They do not map every block-specific property or install a full theme. Generated values are snapshots; rerun the build and review updates when token values change.

| Contract | Native implementation |
| --- | --- |
| Primitive/semantic values | theme.json presets and generated CSS variables |
| Button or card variation | Block styles where existing block anatomy suffices |
| Hero, features and footer | Reusable block patterns with editable slots |
| Application-specific interaction | Custom block or plugin component only when needed |
| Product data and purchase behavior | Supported WooCommerce blocks/hooks/API for the installed version |

## Integrate safely

Use a child theme or owned custom theme/plugin and enqueue the exported CSS through the supported theme setup. The [PHP example](reference/wordpress-enqueue-design-system.php) is illustrative, not a complete plugin or theme. Reconcile global reset rules and match editor/front-end styles. Prefer native blocks when they meet the contract; avoid duplicating WooCommerce’s transactional logic.

Keep user text escaped and use appropriate sanitization for saved attributes. Render trusted platform-generated price markup through the supported sanitization path rather than escaping the markup into visible text. Preserve nonces, permissions and server validation for actual actions.

## Client controls

Expose a curated set of presets and supported block controls. A merchant can choose an approved radius or spacing variant without obtaining unrestricted styling authority over every nested element. Document intentional editor restrictions in the project.

## Acceptance

Verify editor/front-end parity, responsive block patterns, actual product/variant/cart behavior, plugin CSS conflicts, dynamic rendering, persisted values, keyboard operation and real error recovery. Record installed versions and any unsupported contracts.

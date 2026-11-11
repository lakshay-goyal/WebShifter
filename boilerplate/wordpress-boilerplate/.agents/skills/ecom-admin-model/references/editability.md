# Client-editable data and design

The client must change business/content/design values from administration without editing source or redeploying. Local PRD/product files are intake; runtime data must be connected to the appropriate managed store.

| Value | Preferred WordPress owner |
|---|---|
| Products, variants, prices, stock | WooCommerce product/inventory administration |
| Pages, article content, sections | Block Editor/Site Editor with real attributes |
| Header/footer/navigation | Site Editor and navigation blocks |
| Logos, product/site imagery | Media Library attachment references |
| Global palette, typography, spacing | Global Styles with exposed controls; custom UI for missing tokens |
| Reusable structured records | Registered CPT/taxonomy/meta plus editor fields |
| Service/business settings | Native plugin screens or Settings/Options API UI |
| Secrets | Server environment/secured provider settings, never public readers |

`agency.config.json` is developer composition, not a merchant dashboard. `theme.json` provides defaults, not proof every design property has an editor. Register custom controls when required and implement their runtime readers. Keep permission checks and sanitization server-side. Never reset merchant edits during a seed/deploy/import.

Three layers are required:

1. Static: inventory client-controlled fields, trace their source and reader, scan relevant source for literals/asset URLs, and review exceptions. Structural/protocol constants and safe documented design constraints are allowed; client-specific data must be managed. A scanner is a heuristic and cannot prove absence by itself.
2. Admin persistence: as an allowed editor change each mapped field, save, reload and verify storage; denied roles must fail. Cover invalid values, defaults/reset and migration persistence. Record evidence in `verification.admin_roundtrip`.
3. Runtime propagation: fresh web/browser/native views display saved values after intended cache invalidation, with no code rebuild. Check narrow/wide screens and web/native consistency as applicable. Record evidence in `verification.visual_regression`; use actual screenshots/data and restore fixture values afterward.

An editability record: id, requirement_id, kind, source_of_truth, admin_surface, read_paths, validation, permissions, defaults, cache_policy, verification:{admin_roundtrip,visual_regression}. Evidence references must resolve to this project's records. Blank evidence is pending, not passed.

Consult current [Settings and Options APIs](https://developer.wordpress.org/plugins/settings/) and [Global Settings & Styles](https://developer.wordpress.org/block-editor/how-to-guides/themes/global-settings-and-styles/) for exact implementation contracts. These provide building blocks; custom client controls still need implementation and tests.

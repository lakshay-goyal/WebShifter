<!-- harness-src platforms=wordpress -->
---
name: wp-block-development
description: Add or change a WordPress service module under modules/<id>/ (module.json settings, agency_config(), README, lint and plan checks). The blocks CLI scripts call a module a block; it is not a Gutenberg block. Use when creating or editing a module.
---

# Skill — adding or changing a service module

A service module is a `modules/<id>/` directory; the `blocks:*` CLI scripts call it a
"block". It is not a Gutenberg block.

1. Read `docs/architecture/module-contract.md`.
2. Decide whether the behaviour belongs in the module or the theme.
3. Add settings to `module.json` with type, default, label, description and
   optional enum/min/max/sensitive/env.
4. Implement in the PHP entry file using `agency_config()`.
5. Update the README settings table and operational notes.
6. Add the module to a client config only if that client needs it.
7. Verify:

```bash
bun run agency lint <id>
bun run agency show <id>
bun run agency plan --config config/clients/<client>.json
php -l modules/<id>/<id>.php
```

8. If the module needs a plugin, declare `requiresPlugins`; if it needs a
   Composer package, declare `composer`.
9. Do not add a setting the code never reads. Do not silently change another
   module's defaults.

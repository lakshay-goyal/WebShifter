---
title: "Options, metadata, and settings APIs"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Keep deployment settings separate from mutable application state and editor metadata."
sources: ["options", "settings", "metadata", "transients"]
repo_paths: ["docs/architecture/module-contract.md", "modules/redirects/redirects.php", "modules/email/email.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Options, metadata, and settings APIs

The Options API persists site-wide configuration/state. The Settings API provides WordPress-admin registration/forms around settings; it is not a replacement for capability checks and validation. Metadata belongs to a specific content/user/term/comment object. A transient is temporary derived state, not permanent configuration.

## Repository decision

The source of deployable service policy is typed manifests plus resolved client configuration. Do not introduce a second wp-admin option with a different default for the same policy unless precedence and ownership are intentional. Runtime artifacts such as capped logs and promoted redirects may legitimately live in options; see the exact module implementation for merge order.

When adding a field, decide whether it is a presentation attribute, durable content metadata, service setting, or private runtime state. Give public fields a defined schema and an allowlisted representation; do not serialize all post meta because a headless or AI client asks for more context.

## Performance and migration

Avoid storing large unbounded logs in a repeatedly read option. Review autoload behavior for rarely used or large values. Use stable prefixed names, explicit defaults, capped collections, and migrations for shape changes. Never run a full scan or repeated option migration on every page view. Concurrent read-modify-write updates need a race analysis.

Test a missing option, legacy shape, invalid input, disable/re-enable, and two writes close together. Separate secret storage from these ordinary settings: declarations and environment variable names belong in docs; secret values do not.

## Official sources

- [options](https://developer.wordpress.org/plugins/settings/options-api/) · [[90-Sources/options]]
- [settings](https://developer.wordpress.org/plugins/settings/settings-api/) · [[90-Sources/settings]]
- [metadata](https://developer.wordpress.org/plugins/metadata/) · [[90-Sources/metadata]]
- [transients](https://developer.wordpress.org/apis/transients/) · [[90-Sources/transients]]

## Repository evidence

- [docs/architecture/module-contract.md](<../../docs/architecture/module-contract.md>)
- [modules/redirects/redirects.php](<../../modules/redirects/redirects.php>)
- [modules/email/email.php](<../../modules/email/email.php>)

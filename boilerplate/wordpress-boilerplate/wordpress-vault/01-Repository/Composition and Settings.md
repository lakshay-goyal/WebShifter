---
title: "Composition and settings resolution"
type: "repository"
updated: "2026-11-08"
status: "guidance"
summary: "Keep client selection, typed settings, runtime environment reads, and generated output consistent."
sources: []
repo_paths: ["docs/architecture/module-contract.md", "bin/agency.mjs", "agency.config.json", "config/clients"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Composition and settings resolution

## Resolution

The CLI resolves the parent composition, applies client selections/includes/excludes, adds always-on modules and transitive `requires`, rejects conflicts, and validates settings. A catalogue entry can be present without being selected; a selected module can still have `enabled: false`.

For each setting: manifest default → selected preset → parent settings → client settings. Environment values take priority **only when the PHP call uses `agency_setting()` or `agency_env()`**. `agency_config()` reads the generated PHP configuration; it does not inspect environment variables. The helper derives `AGENCY_<MODULE>_<KEY>` names, converts boolean-like strings, and otherwise returns a string. It does not implement full integer/array/object schema coercion at read time. Check the actual consuming call rather than assuming every documented env field works.

```sh
bun run blocks:list
bun run agency show forms
bun run blocks:plan --config config/clients/example-store.json
bun run blocks:validate
bun run agency lint --all
```

## Implementation contract

Read the module contract, manifest, README, and consuming code. Add a typed, documented setting with a real reader. Mark secrets sensitive, declare an env name, read them through the environment-aware helper, and keep the actual value outside the repo. Manifest validation catches unknown keys/types but does not prove runtime integrations.

Use `requires` for hard module dependencies and optional guards for optional collaborators. `requiresPlugins` tells setup which WordPress.org plugin to install. `composer` declares package constraints; actual installation/version evidence comes from the installer and lock/plugin list.

## Regeneration and verification

Run `sync` after source/config changes. The generated helpers/config/manifest/loader are disposable outputs. Inspect the resolved plan for secrets and accidental modules, then check health and the affected user path. A declaration in a manifest cannot establish that email credentials, a CDN rule, a job scheduler, or a payment gateway is configured.

## Repository evidence

- [docs/architecture/module-contract.md](<../../docs/architecture/module-contract.md>)
- [bin/agency.mjs](<../../bin/agency.mjs>)
- [agency.config.json](<../../agency.config.json>)
- [config/clients](<../../config/clients>)

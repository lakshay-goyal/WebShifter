---
title: "Build a REST route"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Ship the route, its access policy, schema, response, and negative tests together."
sources: ["rest-routes", "rest-schema", "rest-auth"]
repo_paths: ["modules", "docs/architecture/module-contract.md"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Build a REST route

1. Read [[06-Integrations/REST Contracts]], [[02-Architecture/Identity and Permissions]], and the owning module.
2. Define consumer, method/path, capability/object access, argument schema/limits, output allowlist, failure statuses, rate policy, and cache behavior.
3. Register on `rest_api_init` with a real permission callback. Public reads must be limited; intended anonymous submissions need a form-specific abuse/validation policy. Privileged writes require identity and capabilities.
4. Validate input, use supported data APIs, encode output, and avoid raw meta/options/user serialization. Keep CORS independent.
5. Test authorized success plus anonymous/underprivileged/wrong-object denial, invalid input and no forbidden side effect. Check private/draft/password-protected objects and error envelopes.
6. Sync/boot, inspect route registration, test the actual consumer and browser if relevant. Update the REST inventory/owner note/source evidence, append log and lint.

A route appearing in discovery is weaker evidence than a correctly authorized round trip.

## Official sources

- [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/) · [[90-Sources/rest-routes]]
- [rest-schema](https://developer.wordpress.org/rest-api/extending-the-rest-api/schema/) · [[90-Sources/rest-schema]]
- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]

## Repository evidence

- [modules](<../../modules>)
- [docs/architecture/module-contract.md](<../../docs/architecture/module-contract.md>)

---
title: "REST contracts and permission tests"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Design routes with explicit schemas, object visibility, errors, and positive/negative evidence."
sources: ["rest-handbook", "rest-routes", "rest-schema", "rest-auth"]
repo_paths: ["modules/core/core.php", "modules/forms/forms.php", "modules/diagnostics/diagnostics.php", "modules/headless/headless.php"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# REST contracts and permission tests

Use a versioned namespace and register routes on `rest_api_init`. Define methods, arguments, validation/sanitization, permission callback, response shape, and stable error semantics. Return `WP_REST_Response`/`WP_Error` as appropriate; do not serialize an arbitrary object or echo JSON into the REST lifecycle.

A public read route may deliberately allow anonymous access to non-sensitive data. A mutating route needs an actual authorization policy. For privileged actions, authenticate and check capabilities/object permissions. The forms workflow is an intentionally public submission surface protected by form-specific controls, not a privileged admin API.

## Local surface

[[01-Repository/REST Inventory]] identifies literal route registrations and callback references. Read the owning service code for settings and dynamic routes. Health, diagnostics, form submission, webhook test, headless reads, AI routes, and MCP discovery have different policies; one shared “allow everything” callback would erase those distinctions.

## Contract review

Validate IDs, enums, lengths, collection sizes, unknown fields, and status transitions. Explicitly allowlist response fields. Keep private meta, raw settings, credentials, unpublished content, and personal logs out of public responses. Treat CORS as browser policy, separate from endpoint permission. Make integrations handle validation errors, transport failures, and non-2xx results honestly.

## Required tests

For each route: authorized success, anonymous denial where applicable, authenticated-but-forbidden denial, wrong object/status, invalid/missing inputs, and an unchanged forbidden side effect. Public readers need unpublished/private/password-protected probes too. For submission endpoints, test invalid/expired signature or nonce, malformed data, rate limits, honeypot, storage, and actual mail behavior.

## Official sources

- [rest-handbook](https://developer.wordpress.org/rest-api/) · [[90-Sources/rest-handbook]]
- [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/) · [[90-Sources/rest-routes]]
- [rest-schema](https://developer.wordpress.org/rest-api/extending-the-rest-api/schema/) · [[90-Sources/rest-schema]]
- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]

## Repository evidence

- [modules/core/core.php](<../../modules/core/core.php>)
- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/diagnostics/diagnostics.php](<../../modules/diagnostics/diagnostics.php>)
- [modules/headless/headless.php](<../../modules/headless/headless.php>)

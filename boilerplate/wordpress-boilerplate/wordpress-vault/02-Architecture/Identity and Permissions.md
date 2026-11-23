---
title: "Identity and permission boundaries"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Separate authentication, object authorization, CSRF protection, public submission controls, and browser policy."
sources: ["capabilities", "nonces", "rest-auth", "plugin-security", "security-api"]
repo_paths: ["modules/forms/forms.php", "modules/ai-abilities/ai-abilities.php", "modules/headless/headless.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Identity and permission boundaries

Authenticate who is calling, then authorize what that identity may do to this object. Capabilities should express actions; checking only role labels misses custom roles and object ownership. Use contextual checks such as `current_user_can('edit_post', $id)` where the permission depends on a post.

For same-origin authenticated REST calls, cookie authentication and the REST nonce work together. Application Passwords suit dedicated HTTPS server integrations; keep them server-side and revoke/rotate them independently. Nonces provide CSRF protection, not identity or a one-time transaction guarantee. Anonymous nonces do not turn a public form into a private privileged operation.

## Local boundaries

- Health is public and limited. Module inspection and diagnostics require `manage_options`.
- Forms accept intended anonymous submissions using a nonce or a server-signed form token plus spam/rate/validation controls. This exception is specific to the public form workflow; it is not a pattern for privileged admin mutations.
- AI reads use the configured capability and per-object guards; optional draft creation has additional checks.
- Headless CORS only affects browser access. It does not authenticate direct clients. Preview query parameters do not authorize access to drafts.
- MCP needs a dedicated least-privilege identity and actual transport-level authentication, beyond a discovery response.

## Verification

Test anonymous, authenticated-but-underprivileged, authorized, wrong-object, invalid/expired token, and malformed input cases. Check both status and absence of the forbidden side effect. Public does not mean all statuses/meta are safe to serialize. A successful authenticated request cannot establish that an unauthenticated request was denied.

Read [[06-Integrations/REST Contracts]] and the owning service page before adding a route. Keep rate limits as abuse controls, separate from authorization.

## Official sources

- [capabilities](https://developer.wordpress.org/plugins/users/roles-and-capabilities/) · [[90-Sources/capabilities]]
- [nonces](https://developer.wordpress.org/apis/security/nonces/) · [[90-Sources/nonces]]
- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]
- [plugin-security](https://developer.wordpress.org/plugins/security/) · [[90-Sources/plugin-security]]
- [security-api](https://developer.wordpress.org/apis/security/) · [[90-Sources/security-api]]

## Repository evidence

- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/ai-abilities/ai-abilities.php](<../../modules/ai-abilities/ai-abilities.php>)
- [modules/headless/headless.php](<../../modules/headless/headless.php>)

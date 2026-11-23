---
title: "Security and input boundaries"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Validate at entry, authorize each action, escape at output, and minimize secrets/logging."
sources: ["validation", "sanitization", "escaping", "hardening", "safe-http"]
repo_paths: ["modules/security/security.php", "bin/agency.mjs", ".agents/instructions/security.md"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Security and input boundaries

Validate specific types/enums/ranges/lengths before processing; sanitize accepted text appropriately, and escape for the output context at the last responsible point. HTML text, attributes, URLs, allowed rich HTML, and JSON have different encoders. A value read from the database is not automatically trustworthy.

Use prepared SQL values and allowlisted identifiers. Check object permissions separately from a nonce. Verify outbound destinations and redirects; URL syntax alone does not establish a safe integration target. Do not serialize all settings/meta or log credential-bearing payloads.

## Local safeguards and limits

The security service applies headers, XML-RPC/pingback restrictions, login throttling, enumeration controls, file-editor policy, and optional HTTPS enforcement. Confirm proxy/TLS behavior before enabling strict HTTPS rules. Header policy must be coordinated with hosting, CDN, embeds, and headless browser access. Do not assume hiding versions secures an outdated install.

`agency_client_ip()` uses `REMOTE_ADDR`; all visitors can share a proxy address unless infrastructure is configured correctly. The transient limiter is not an atomic distributed abuse-prevention system. Its current implementation renews expiry on accepted requests despite a “fixed-window” comment; see the consistency register.

Keep .env, salts, API tokens, SMTP passwords, consumer secrets, private exports, and dumps out of Git/vault. Use `agency_log` and sanitized operational context. Test malformed input, denied identities, invalid object IDs, unexpected markup, unsafe URLs, secret redaction, and header behavior. Keep updates, dependency review, backups, and least privilege alongside code hardening.

## Official sources

- [validation](https://developer.wordpress.org/apis/security/data-validation/) · [[90-Sources/validation]]
- [sanitization](https://developer.wordpress.org/apis/security/sanitizing/) · [[90-Sources/sanitization]]
- [escaping](https://developer.wordpress.org/apis/security/escaping/) · [[90-Sources/escaping]]
- [hardening](https://developer.wordpress.org/advanced-administration/security/hardening/) · [[90-Sources/hardening]]
- [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/) · [[90-Sources/safe-http]]

## Repository evidence

- [modules/security/security.php](<../../modules/security/security.php>)
- [bin/agency.mjs](<../../bin/agency.mjs>)
- [.agents/instructions/security.md](<../../.agents/instructions/security.md>)

---
title: "Email automation runtime"
type: "repository"
updated: "2026-11-21"
status: "implemented"
summary: "Optional execution of a reviewed static email package for customers verified at event time, with client activation and live acceptance still required."
sources: []
repo_paths: ["modules/email-automation/README.md", "docs/email-runtime-profile.md", "modules/email-automation/email-automation.php"]
tags: ["email", "repository"]
api_versions: []
---

# Email automation runtime

The owner requested reusable deterministic email marketing for future client builds with a one-time agency integration fee. The email agent authors canonical workflow JSON and compiled HTML/text; the client application verifies events, persists delayed steps and sends through its configured provider. No AI runs at send time. Each client needs its own reviewed package, repository/deployment, provider credentials and operational configuration. Authentication is verified at entry; delayed jobs retain that identity and recheck current account/consent before sending.

The supported profile is intentionally bounded: linear wait/send/exit sequences, scalar placeholders, current consent and customer-wide purchase cancellation for recovery. Unsupported branches, timing windows, frequency caps and richer rendering are rejected. The runtime is inactive until selected/configured. See [the integration guide](../../modules/email-automation/README.md) and [authoring profile](../../docs/email-runtime-profile.md) for event wiring, permission checks, configuration and failure/recovery behavior.

Local queue/renderer checks and source builds are evidence of implementation, not a live client launch. Actual platform authentication, every client checkout surface, provider/domain setup, reliable scheduling, mailbox rendering and delivery must be verified in that client deployment. Native transactional notifications need explicit ownership to avoid duplicates. The agency's one-time fee does not remove provider/hosting operating costs.

## Related notes

[[01-Repository/Capability Matrix]] · [[01-Repository/Consistency Register]]

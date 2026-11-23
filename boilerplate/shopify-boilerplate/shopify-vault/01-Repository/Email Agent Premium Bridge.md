---
title: "Email Agent Premium Bridge"
type: "repository"
updated: "2026-11-22"
status: "guidance"
summary: "Optional client-bound plugin connects the hosted Python premium email agent to the native dashboard and retained marketing records."
sources: []
repo_paths: ["apps/admin/app/features/email-agent-premium", "apps/admin/app/routes/app.email-agent-premium.tsx", "docs/email-agent-premium.md"]
tags: ["shopify", "email", "premium", "integration"]
api_versions: ["2026-10"]
---

# Email Agent Premium Bridge

The optional `email_agent_premium` integration uses the platform folder/module ID `email-agent-premium`. The Python service owns OpenAI, recurring analysis, generated campaign approvals, experiments and delivery. The plugin owns the authenticated client dashboard, normalized source feed, local connection/schedule preferences, feedback synchronization and privacy propagation.

The static authoring agent and native transactional notifications retain their existing ownership. Enable only for the intended verified shop/site, configure independent server-side service/feed credentials, and choose exactly one scheduler owner. Default selection/activation does not imply live provider or OpenAI configuration.

Read [the integration guide](../../docs/email-agent-premium.md) for settings, source identity/coverage, routes, activation and verification. Local fixtures and mocked tests establish implementation behavior only; real tenant deployment, sender authentication, provider callbacks and live recipient acceptance remain external configuration steps.

Keep full customer and variant IDs consistent with the Python adapter. Incomplete send history or unknown tracking remains explicit; a successful queue job is not evidence of delivery or a human read. Remote opt-outs update native suppression, and lifecycle/privacy jobs preserve tenant isolation.

## Related notes

[[01-Repository/Marketing History]] · [[01-Repository/Email Automation Runtime]] · [[01-Repository/Code Navigation and Naming]]

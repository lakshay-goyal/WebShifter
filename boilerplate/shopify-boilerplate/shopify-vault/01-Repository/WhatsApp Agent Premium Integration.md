---
title: "WhatsApp Agent Premium Integration"
type: "repository"
updated: "2026-11-22"
status: "implemented; external activation pending"
summary: "Optional store dashboard and tenant-bound evidence feed connect to the separate managed Python Premium service."
sources: []
repo_paths: ["docs/whatsapp-agent-premium.md", "apps/admin/app/features/whatsapp-agent-premium/README.md"]
tags: ["whatsapp", "premium", "integration"]
api_versions: []
---

# WhatsApp Agent Premium Integration

The optional feature provides daily/weekly/monthly reports, operator-reviewed outreach, customer assistance, experiments and privacy controls through the existing Premium API. The store remains the owner of its local deterministic support runtime and retained evidence. New outbound campaign queuing moves to Premium while enabled; unresolved native campaign outboxes prevent enablement.

The verified Shopify shop must match its server configuration. All Premium actions require an online owner, while existing marketing grants can view connection setup. The feature is an embedded-admin integration, not a theme plugin or published App Store application.

API URL, tenant and tokens come from server configuration. The browser never selects another tenant or arbitrary upstream path. Feed fields omit provider secrets and message bodies. Consent and authenticated account-code links are exported separately. Missing telemetry stays unknown; account identity does not imply marketing permission.

The Python service runs OpenAI/LangGraph, scheduling, reports, approved outbox and final send checks. Source integration does not deploy or activate live accounts, credentials, callbacks, cron or messages. Read [the activation guide](../../docs/whatsapp-agent-premium.md) and the feature README.

Local checks cover source contracts, feed redaction, tenant binding and builds/module validation. Live store installation, public callback subscription and actual provider delivery remain client acceptance.

[[01-Repository/WhatsApp Support Runtime]] · [[01-Repository/Code Navigation and Naming]]

---
title: "WhatsApp support runtime"
type: "repository"
updated: "2026-11-22"
status: "implemented"
summary: "Client-owned Cloud API support with persisted visual workflow editing, versioned conversations and an admin inbox; external activation remains client-specific."
sources: []
repo_paths: ["docs/whatsapp-automation.md", "docs/whatsapp-runtime-profile.md", "apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server.ts", "apps/admin/app/features/whatsapp-support/WhatsAppSupportDashboardPage.tsx"]
tags: ["whatsapp", "support", "repository"]
api_versions: ["v27.0"]
---

# WhatsApp support runtime

The requested owned integration uses the client’s Meta app and Cloud API credentials inside a separate client deployment. The shared editor imports agent-generated runtime bundles, persists client changes, validates branches, previews interactions and publishes versions. Active conversations retain their pinned version. See [setup](../../docs/whatsapp-automation.md), [contract](../../docs/whatsapp-runtime-profile.md) and [current source review](../../docs/whatsapp-connection-research.md).

The inbox retains customer, bot and human messages plus queries, delivery history and assignments. Authentication/authorization is platform-native; webhook signatures and account/phone scope are checked. Lookups/actions are unavailable-to-human boundaries, and outbound templates remain draft-only. Local evidence does not prove public Meta registration, Shopify installation or real delivery; see [verification](../../docs/whatsapp-verification.md).

Status: implemented and locally verified; client credentials, HTTPS, scheduler and live acceptance pending. Existing email behavior and the template’s default WordPress composition are preserved.

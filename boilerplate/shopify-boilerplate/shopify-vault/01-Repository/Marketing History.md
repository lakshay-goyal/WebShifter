---
title: "Customer marketing history"
type: "repository"
updated: "2026-11-22"
status: "guidance"
summary: "Persisted marketing edits, engagement records, verified contact linking and explicit staff access."
sources: []
repo_paths: ["docs/marketing-history.md", "apps/admin/app/features/marketing-history/MarketingHistoryDashboardPage.tsx", "apps/admin/app/features/marketing-history/email-message-history-ledger.server.ts"]
tags: ["marketing", "email", "whatsapp"]
api_versions: []
---

# Customer marketing history

The current implementation is documented in `docs/marketing-history.md`. Email snapshots and signed events, WhatsApp selections/transitions, customer/campaign reporting, exports, lifecycle controls and explicit staff delegation are implemented locally. WhatsApp campaigns fetch provider approval and require consent, a reviewed template and explicit queueing. Reading duration is unavailable in ordinary email clients. Provider setup, real installations and client-specific acceptance remain required.

Detailed records live in the app database; optional app-owned Shopify customer summaries require deployed definitions and customer write scopes.

Local synthetic tests are evidence for their exercised boundaries, not proof of live provider activation. See the guide for exact checks and limits.

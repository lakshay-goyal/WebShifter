---
title: "Pinterest Agent Integrations"
type: "repository"
updated: "2026-11-22"
status: "guidance"
summary: "Optional setup and premium Pinterest plugins, fixed tenant APIs, native feeds and exact approvals."
sources: []
repo_paths: ["docs/pinterest-agent-integration.md"]
tags: ["pinterest", "marketing", "agents"]
api_versions: []
---

# Pinterest Agent integrations

The separate normal and premium Python repositories now expose authenticated HTTP adapters used by two optional boilerplate plugins. Read [activation and contracts](../../docs/pinterest-agent-integration.md) and the code map before changing a boundary. This is implemented source with synthetic verification; it does not establish live merchant activation.

Catalog facts are native reads. Merchant rights, destination checks and category board IDs are saved locally and consumed by future agent runs. Claims/native app/tracking installation remain evidence tasks. Each Pin requires exact selection and approval; models cannot grant approval. Cached ZIP handoff remains downloadable after disconnecting the agent.

Premium adds recurring reviews, saved reports, descriptive experiments and approved due jobs. Live Pinterest account reporting can wrap the native feed; store-side attribution remains an explicit input/source integration. Advertising is a proposal and images use owned photography plus editable templates. No live publication, spending or scheduler installation was performed during development.

[[01-Repository/Code Navigation and Naming]] · [[00-Start/Task Router]]

---
name: whatsapp-quality-auditor
description: Audit and simulate static WhatsApp workflows for support coverage, branch outcomes, factual copy and future admin history.
---

# Chatbot quality auditor

Inputs: complete package. Outputs: tests/scenarios.json, simulation report, semantic review.
Read `../../docs/CONTRACTS.md` and `references/audit-checklist.md`.

Create synthetic scenarios for each included intent with visited-entry assertions, all choices, global commands, invalid input/retry exhaustion and every lookup outcome. Cover private-data denial, errors/unavailable, stale choices, unsupported media, timeout, after-hours, expiry and human ownership. Explicit node-ID mocks (found/not_found/error/unavailable, order_status lookups only) are fixtures only; no mock means unavailable. Simulations run the plugins' reference engine, so a pass predicts plugin behaviour.

Use invented references, never actual customer messages. Cover successful and unresolved paths, repeated navigation and all locales. Assert no freeform output after expiry and no bot reply during human ownership.

Validate, fix findings and record stage scenarios. Run `node kit/cli.mjs simulate --client <id>`; inspect every result. Reject intent tests that do not visit their subtree.

Review facts against sources, app-specific troubleshooting, escalation clarity, translation meaning, policy conditions, capability gaps and history sufficiency. Write reports/semantic-review.md with reviewed source hashes and open findings. Complete reports/completion-report.md with counts, blockers and integration work. Passing scripts do not replace this review.

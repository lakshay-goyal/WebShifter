---
name: whatsapp-automation
description: Orchestrate a deterministic WhatsApp support chatbot package from company details; generate, resume, update, audit or export static files without plugins or message sending.
---

# WhatsApp automation orchestrator

Read `../../docs/CONTRACTS.md` for canonical files/commands.

1. Establish client_id from the request or existing output folder. New client: `node kit/cli.mjs init <client_id>`. Read brief.md and sources; prior email profiles may be read-only sources.
2. Run `node kit/cli.mjs manifest plan --client <id>`. Inspect current files and preserve edits; work from missing/unrecorded/stale states.
3. Follow stage skills in order, loading the next only:
   - discovery: `../whatsapp-business-discovery/SKILL.md`
   - plan: `../whatsapp-support-planner/SKILL.md`
   - workflow: `../whatsapp-conversation-designer/SKILL.md`
   - copy: `../whatsapp-message-writer/SKILL.md`
   - contract: `../whatsapp-admin-handoff/SKILL.md`
   - scenarios: `../whatsapp-quality-auditor/SKILL.md`
4. After each, run `node kit/cli.mjs manifest record --client <id> --stage <stage>`. Fix findings in the owning artifact, without weakening checks.
5. Validate and simulate; inspect all failures/transcripts. Write reports/completion-report.md with counts/paths, coverage, missing facts, unavailable integrations, review state and next steps.
6. Export if requested, using the named target or confirmed platform; ask for target only when it becomes necessary. The export contains `whatsapp-runtime-bundle.json`, which the client imports as a draft. Headless harness runs end with `node kit/cli.mjs build --client <id> --approvals <signed file>` instead; never sign approvals yourself.

Modes: full creates all stages; resume/incremental follows staleness; audit validates/simulates/reviews existing files; export packages a current run. Copy-only edits still need downstream validation.

Draft authoring needs no approval gates. Continue useful draft work around missing answers; record unknowns and ask focused questions only where needed. Existing authorization persists. Record `review --by` only after actual review of the concrete design, never as Meta approval.

Reasoning belongs in the harness; customer-time behavior stays deterministic. Do not promise answers to every possible question. Include human fallback and explicit integration gaps. All writes remain inside outputs/<client_id>/.

# Pinterest Agent Premium

Optional `pinterest_agent_premium` integration at `/app/pinterest-agent-premium`. This folder holds the descriptor, the premium operation catalog (`pinterest-premium-operations.json`: reviews, approve/schedule, worker, experiments, receipts, pause/resume) and the scheduler boundary (`/api/pinterest-agent-premium/worker`). Everything else comes from the tier-neutral `../pinterest-engine/`; nothing here depends on the one-time `pinterest-agent` launch plugin. Tests: `bun test tests/pinterest-agent-premium`.

Read [activation and protocol](../../../../../docs/pinterest-agent-integration.md). Source credentials remain on the server. No plugin installation authorizes publication or spending.

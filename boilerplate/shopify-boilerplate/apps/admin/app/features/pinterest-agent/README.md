# Pinterest Agent (one-time launch plugin)

Optional `pinterest_agent` integration at `/app/pinterest-agent`. This folder holds only launch-profile pieces: the descriptor (`plugin.json`) and the launch operation catalog (`pinterest-launch-operations.json`: prepare, approve/publish a Pin, receipts, scheduler opt-in, live-Pin actions, pause/resume). The route passes that catalog to the tier-neutral `../pinterest-engine/` (connection, workspace, feed, dashboard). Premium code never imports this folder, so a premium client can delete it together with `routes/app.pinterest-agent.tsx`. Tests: `bun test tests/pinterest-agent`.

Read [activation and protocol](../../../../../docs/pinterest-agent-integration.md). Source credentials remain on the server. No plugin installation authorizes publication or spending.

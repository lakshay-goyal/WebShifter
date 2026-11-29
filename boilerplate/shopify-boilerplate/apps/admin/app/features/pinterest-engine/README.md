# Pinterest engine (tier-neutral)

Shared code for both Pinterest plugins: server connection and API client, persisted workspace, native store catalog feed (`/api/pinterest-agent/snapshot?profile=launch|premium`), product-update event forwarder, profile-parameterized contracts, dashboard handlers and `PinterestAgentDashboardPage`, portable handoff ZIP, and `pinterestProfileForClient()` (premium tier → `premium`, otherwise `launch`) used by the setup wizard, telemetry pull and agents overview.

The engine owns no operation catalog. Each plugin route passes its own: `routes/app.pinterest-agent.tsx` (one-time launch catalog `pinterest-launch-operations.json` in the `pinterest-agent` folder) and `routes/app.pinterest-agent-premium.tsx` (`pinterest-premium-operations.json` in the `pinterest-agent-premium` folder). Never import either plugin folder from here. Tests: `bun test tests/pinterest-engine`. See [activation and protocol](../../../../../docs/pinterest-agent-integration.md).

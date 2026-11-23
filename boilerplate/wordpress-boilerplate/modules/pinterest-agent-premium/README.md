# Pinterest Agent Premium

Optional `pinterest-agent-premium` module. Adds a WooCommerce admin dashboard for the premium recurring service. The premium module declares the normal module as a shared transport/feed/dashboard dependency; both appear as separate admin pages. Enable only for the intended client composition.

Read [activation and protocol](../../docs/pinterest-agent-integration.md). Credentials use the environment references in `module.json`; every setting is read by the connection resolver. Saved evidence and handoff are site-owned WordPress options with autoload disabled. Individual publication needs a current exact approval; default Python configuration is dry-run.

| Setting | Purpose |
|---|---|
| `service_url` | Fixed HTTPS Python service origin |
| `tenant_id` | Fixed client identity |
| `viewer_token` | Read-only Python API credential |
| `operator_token` | Python command credential |
| `feed_token` | Independent catalog/evidence feed credential |

No activation hooks, storefront tracking injection, Pinterest credential exposure or ad-spend authorization are used. The shared core is under `modules/pinterest-agent/src/` with separate connection, native catalog, workspace, operation and dashboard classes.

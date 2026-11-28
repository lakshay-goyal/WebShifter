# Pinterest Agent

Optional `pinterest-agent` module. Adds a WooCommerce admin dashboard for the one-time setup/handoff agent. The premium module declares the normal module as a shared transport/feed/dashboard dependency; both appear as separate admin pages. Enable only for the intended client composition.

Read [activation and protocol](../../docs/pinterest-agent-integration.md). Credentials use the environment references in `module.json`; every setting is read by the connection resolver. Saved evidence and handoff are site-owned WordPress options with autoload disabled. Individual publication needs a current exact approval; default Python configuration is dry-run.

| Setting | Purpose |
|---|---|
| `service_url` | Fixed HTTPS Python service origin |
| `tenant_id` | Fixed client identity |
| `viewer_token` | Read-only Python API credential |
| `operator_token` | Python command credential |
| `feed_token` | Independent catalog/evidence feed credential |
| `allow_loopback_service` | Agency-only: permit an `http://127.0.0.1`/`[::1]`/`localhost` same-VPS `service_url` |

No activation hooks, storefront tracking injection, Pinterest credential exposure or ad-spend authorization are used. The shared core is under `modules/pinterest-agent/src/` with separate connection, native catalog, workspace, operation and dashboard classes.

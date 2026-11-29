# Pinterest Agent

One-time `pinterest-agent` module (`tier: one-time`). Registers the `launch` profile on [`pinterest-engine`](../pinterest-engine/README.md): the launch admin page (`agency-pinterest-launch`), the launch command catalog (`pinterest-launch-operations.json`: prepare, approve and publish Pins, handoff) and product-change follow-ups. It conflicts with `pinterest-agent-premium`; a client composes exactly one.

Read [activation and protocol](../../docs/pinterest-agent-integration.md). Credentials use the environment references in `module.json`; every setting is read by the connection resolver. Saved evidence and handoff are site-owned WordPress options with autoload disabled. Individual publication needs a current exact approval; default Python configuration is dry-run.

| Setting | Purpose |
|---|---|
| `service_url` | Fixed HTTPS Python service origin |
| `tenant_id` | Fixed client identity |
| `viewer_token` | Read-only Python API credential |
| `operator_token` | Python command credential |
| `feed_token` | Independent catalog/evidence feed credential |
| `allow_loopback_service` | Agency-only: permit an `http://127.0.0.1`/`[::1]`/`localhost` same-VPS `service_url` |

No activation hooks, storefront tracking injection, Pinterest credential exposure or ad-spend authorization are used. The shared core is under `modules/pinterest-engine/src/`.

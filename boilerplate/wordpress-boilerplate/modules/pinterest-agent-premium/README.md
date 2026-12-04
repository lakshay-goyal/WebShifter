# Pinterest Agent Premium

Premium `pinterest-agent-premium` module (`tier: premium`). Registers the `premium` profile on [`pinterest-engine`](../pinterest-engine/README.md): the premium admin page (`agency-pinterest-premium`), the premium command catalog (`pinterest-premium-operations.json`) and the hourly review. It does not load the one-time launch workspace and conflicts with `pinterest-agent`.

Read [activation and protocol](../../docs/pinterest-agent-integration.md). Credentials use the environment references in `module.json`; every setting is read by the connection resolver. Saved evidence and handoff are site-owned WordPress options with autoload disabled. Individual publication needs a current exact approval; default Python configuration is dry-run.

| Setting | Purpose |
|---|---|
| `service_url` | Fixed HTTPS Python service origin |
| `tenant_id` | Fixed client identity |
| `viewer_token` | Read-only Python API credential |
| `operator_token` | Python command credential |
| `feed_token` | Independent catalog/evidence feed credential |

No activation hooks, storefront tracking injection, Pinterest credential exposure or ad-spend authorization are used. The shared core is under `modules/pinterest-engine/src/`.

Test: `php modules/pinterest-agent-premium/tests/pinterest-premium-operations-tests.php` checks the premium command catalog and that a review with an unknown cadence (anything but `daily`, `weekly` or `monthly`) is rejected.

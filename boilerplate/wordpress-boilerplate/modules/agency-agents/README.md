# Agency Agents

Client-facing platform for the email, WhatsApp and Pinterest agents: setup wizard, encrypted per-site credentials,
starter-package import and raw JSON editing, agent telemetry with nightly rollups and order attribution, and the
Agents dashboard. Runs as an mu-plugin module in an agency composition and is also the core of the installable
**Agency Agents** plugin.

Client-facing flow: [docs/client-setup.md](../../docs/client-setup.md).

**Plugin hub.** Agency Agents → Overview and Plugins list this site's agent plugins (one tier only), keep a workspace
registry and give every agency screen one navigation strip. The email, WhatsApp, Pinterest and marketing-history pages
move under Agency Agents; old `tools.php?page=` links redirect. See [docs/plugin-dashboard.md](../../docs/plugin-dashboard.md).

Requires `core`. Recommends `marketing-data`, `email-automation`, `whatsapp-automation` and `pinterest-agent`.

| Setting | Default | Purpose |
| --- | --- | --- |
| `telemetry_retention_days` | `400` | 30–3650. Raw `agent_event` rows older than this are deleted by the nightly rollup; daily metrics are kept. |

Channel settings (Resend key, sender identity, Pinterest tokens and so on) are entered in Agency Agents → Setup and
resolved DB first, then constant `AGENCY_<MODULE>_<KEY>`, then composition/environment.

## Files

| Path | Role |
| --- | --- |
| `agency-agents.php` | mu-plugin entry; calls `AgencyAgentsPlatform::boot('mu-plugin', __FILE__)`. |
| `src/agency-agents-bootstrap.php` | Loads all sources; registers text domain, cron schedule, schema upgrade, recurring jobs, attribution, privacy, setup and dashboard. |
| `src/agency-agents-functions.php` | Global helpers `agency_agents_setting()`, `agency_record_agent_event()`, `agency_agents_customer_ref()`. |
| `src/agent-secret-box.php` | `AgentSecretBox` encryption for stored secrets. |
| `src/agent-settings-store.php` | `AgentSettingsStore`: field registry, validation, precedence, secret status. |
| `src/agent-event-store.php` | Event/metric storage (`{prefix}agency_agent_event`, `{prefix}agency_agent_metric_daily`) and an in-memory store for tests. |
| `src/agent-event-recorder.php` | Normalizes and records events per the telemetry contract; never throws. |
| `src/agents-schema-installer.php` | dbDelta migrations, activation/deactivation, opt-in uninstall cleanup. |
| `src/agent-metric-rollup.php` | Nightly site-timezone daily rollup and retention. |
| `src/agent-order-attribution.php` | `order_attributed` events (amid, UTM, 7-day last touch). |
| `src/pinterest-agent-event-puller.php` | Pulls Pinterest agent events with a stored cursor. |
| `src/agent-scheduler-health.php` | Heartbeats, scheduler status and cron instructions. |
| `src/email-domain-authentication-check.php` | SPF/DKIM/DMARC lookup for the sender domain. |
| `src/agent-package-library.php` | Starter/sample packages, import as draft, raw JSON save with path-level errors. |
| `src/agents-privacy.php` | Personal data exporter and eraser for agent events. Finds a person by user id, email, account phone or (for a guest) order phone, plus the WhatsApp numbers matched by that phone, using the marketing-data helper when it is loaded. Test: `tests/agents-privacy-tests.php`. |
| `src/agents-setup-wizard.php` | Agency Agents → Setup and Packages admin pages. |
| `src/agents-dashboard.php`, `src/agent-dashboard-metrics.php` | Agency Agents → Dashboard panels and queries. |
| `src/agent-plugin-hub.php` | Agency Agents → Overview and Plugins: catalog filter `agency_agents_plugin_catalog`, tier rule, workspace registry (`agency_agents_plugin_workspaces`, not autoloaded), menu parent filter `agency_agents_admin_menu_parent`, old-URL redirects, shared navigation. |
| `assets/agency-admin.css` | Shared admin styles, loaded only on agency screens. |
| `plugin/` | Installable plugin entry and `uninstall.php`. |
| `languages/` | Translations (text domain `agency-agents`). |
| `tests/` | PHP test suites. |

Telemetry contract: `contracts/agency/telemetry/agent-event.schema.json`.

## Building the plugin

```bash
bun bin/agency.mjs package-agents --zip        # or: bun run agents:package
bun bin/agency.mjs package-agents --out dist   # directory only
```

Output: `dist/agency-agents/` and `dist/agency-agents-<version>.zip`. The build bundles this module with
`marketing-data`, `email-automation`, `whatsapp-automation` and `pinterest-agent` (loaded only with WooCommerce),
generated `includes/` helpers, manifest and config, and the allowlisted contract samples. Module tests, `bin/` and
READMEs are excluded. The plugin declares WordPress 6.5+ and PHP 8.1+.

The plugin and the mu modules must not run together; the plugin refuses to load if the mu modules are present. See
[Migrating from mu-plugins to the plugin](../../docs/client-setup.md#migrating-from-mu-plugins-to-the-plugin).

## Dashboard preview

`bun run preview:dashboards` seeds synthetic telemetry, customers, email history and workspaces on the running Docker
stack and prints the admin URLs; `-- --clean` removes them. See [docs/plugin-dashboard.md](../../docs/plugin-dashboard.md#dashboard-preview).

## Checks

Run the suites in `tests/` under PHP 8.3, `php -l` on changed files, `bun bin/agency.mjs validate` and
`bun test tests/cli`.

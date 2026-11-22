# Customer Marketing History

Durable email snapshots/events, signed Resend callbacks, reporting, verified WhatsApp account linking, privacy lifecycle and delegated marketing access. Read [the full setup and data guide](../../docs/marketing-history.md). This module is selected automatically as a dependency of email or WhatsApp automation. It does not enable live sending on its own.

| Setting | Default | Purpose |
| --- | --- | --- |
| `resend_api_key` | empty | Sensitive API credential; optional API delivery and incoming content retrieval. `AGENCY_MARKETING_DATA_RESEND_API_KEY`. |
| `webhook_secret` | empty | Sensitive per-site `whsec_` callback secret. `AGENCY_MARKETING_DATA_WEBHOOK_SECRET`. |
| `tracking_state` | unknown | Declares provider tracking enabled/disabled/unknown after provider configuration. |

Administrator history settings own retention (365 days by default). Explicit grants use `manage_agency_marketing`; they do not grant administrator or connection-credential access. The module creates its own indexed InnoDB table on init, installs bounded minute/hourly workers, and registers real signature permission callbacks and WordPress privacy exporters/erasers.

Tests: `php modules/marketing-data/tests/email-engagement-and-account-linking-regression-tests.php`; email and WhatsApp suites; module/all-module lint; composition validation; PHP syntax and native isolated integration. No test sends real mail or Meta messages.

## Source navigation

The stable `marketing-data.php` entry loads the named WordPress implementation in `src/`. Edit source here, then regenerate the client module loader.

| Source | Responsibility |
| --- | --- |
| [customer-marketing-history-dashboard.php](src/customer-marketing-history-dashboard.php) | Render customer history/report screens and handle permission-checked exports, linking, retention and deletion. |
| [customer-marketing-history-wordpress-plugin.php](src/customer-marketing-history-wordpress-plugin.php) | Register signed email callbacks, incoming/retention jobs, account linking and WordPress privacy hooks. |
| [customer-marketing-report-queries.php](src/customer-marketing-report-queries.php) | Apply customer/date/workflow filters and query retained email histories, incoming queries and WhatsApp selections. |
| [email-message-history-ledger.php](src/email-message-history-ledger.php) | Persist rendered email snapshots and idempotent engagement events, reconcile early callbacks and erase retained content. |
| [incoming-email-query-receiver.php](src/incoming-email-query-receiver.php) | Capture receiving metadata and retrieve pending incoming email bodies with bounded retries. |
| [marketing-dashboard-permissions.php](src/marketing-dashboard-permissions.php) | Check marketing staff grants, administrator-only operations and authorized dashboard access. |
| [marketing-history-record-repository.php](src/marketing-history-record-repository.php) | Read and write indexed marketing records with database transactions and tenant/site isolation. |
| [whatsapp-customer-account-linking.php](src/whatsapp-customer-account-linking.php) | Issue expiring signed-in customer codes and consume them to link an authenticated account to a WhatsApp contact. |

Browser editor files live in `assets/`; regression checks live in `tests/`; package validation/export tools live in `bin/` where present. Use `bun run code:find report` from the root. Read [the naming guide](../../docs/code-organization-and-naming.md).

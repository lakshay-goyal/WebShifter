# Customer Marketing History

Durable email snapshots/events, signed Resend callbacks, reporting, verified WhatsApp account linking, privacy lifecycle and delegated marketing access. Read [the full setup and data guide](../../docs/marketing-history.md). This module is selected automatically as a dependency of email or WhatsApp automation. It does not enable live sending on its own.

| Setting | Default | Purpose |
| --- | --- | --- |
| `resend_api_key` | empty | Sensitive API credential; optional API delivery and incoming content retrieval. `AGENCY_MARKETING_DATA_RESEND_API_KEY`. |
| `webhook_secret` | empty | Sensitive per-site `whsec_` callback secret. `AGENCY_MARKETING_DATA_WEBHOOK_SECRET`. |
| `tracking_state` | unknown | Declares provider tracking enabled/disabled/unknown after provider configuration. |

Administrator history settings own retention (365 days by default). Explicit grants use `manage_agency_marketing`; they do not grant administrator or connection-credential access. The module creates its own indexed InnoDB table on init, installs bounded minute/hourly workers, and registers real signature permission callbacks and WordPress privacy exporters/erasers.

Tests: `php modules/marketing-data/tests/ledger.php`; email and WhatsApp suites; module/all-module lint; composition validation; PHP syntax and native isolated integration. No test sends real mail or Meta messages.

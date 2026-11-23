---
title: "Email Delivery service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "SMTP configuration, sender filters, optional email suppression, return-path handling and a capped recipients/subject log with admin misconfiguration notices."
sources: ["mail"]
repo_paths: ["modules/email/module.json", "modules/email/README.md", "modules/email/email.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Email Delivery service

## Responsibility and activation

SMTP configuration, sender filters, optional email suppression, return-path handling and a capped recipients/subject log with admin misconfiguration notices.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show email` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `smtp_enabled` | boolean | `false` | env="AGENCY_EMAIL_SMTP_ENABLED" | Send mail through the configured SMTP server instead of PHP mail(). |
| `host` | string | `"mailpit"` | env="AGENCY_EMAIL_HOST" | SMTP server hostname. The local stack uses the mailpit service name. |
| `port` | integer | `1025` | minimum=1; maximum=65535; env="AGENCY_EMAIL_PORT" | SMTP port. Local Mailpit uses 1025; production typically uses 587 (TLS) or 465 (SSL). |
| `encryption` | string | `"none"` | enum=["none", "tls", "ssl"]; env="AGENCY_EMAIL_ENCRYPTION" | SMTP encryption mode. none also disables opportunistic STARTTLS so local Mailpit works reliably. |
| `username` | string | `""` | env="AGENCY_EMAIL_USERNAME" | SMTP username. Leave empty for anonymous relays such as local Mailpit. |
| `password` | string | `""` | env="AGENCY_EMAIL_PASSWORD"; sensitive=true | SMTP password. Prefer the AGENCY_EMAIL_PASSWORD environment variable; values in the generated config are visible to anyone who can read it. |
| `from_email` | string | `""` | env="AGENCY_EMAIL_FROM_EMAIL" | Envelope and visible From address for all site mail. Leave empty to use WordPress's default. |
| `from_name` | string | `""` | env="AGENCY_EMAIL_FROM_NAME" | Visible From name for all site mail. Leave empty to use WordPress's default. |
| `disable_emails` | boolean | `false` |  | Short-circuit every wp_mail() call. Useful on staging clones that must never contact real people. |
| `log_emails` | boolean | `true` |  | Keep a capped log of recipients and subjects in the agency_email_log option. Bodies are never logged. |
| `return_path` | boolean | `true` |  | Use the configured From address as the PHPMailer Sender/Return-Path when one is set. |

## Presets

- `local`: Local Mailpit; overrides `{"smtp_enabled": true, "host": "mailpit", "port": 1025, "encryption": "none", "username": "", "password": "", "log_emails": true, "return_path": true}`.
- `production`: Production SMTP; overrides `{"smtp_enabled": true, "host": "", "port": 587, "encryption": "tls", "username": "", "password": "", "log_emails": false, "return_path": true}`.

## Cross-service consequences

Owns WordPress mail transport policy, not confirmed inbox delivery. Forms, Woo, privacy, and external sender setup depend on it. See [[06-Integrations/Forms Email and CRM]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Inspect Mailpit or actual provider acceptance, failure/suppression, sender/return-path, private metadata log and no credential leakage. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Configures PHPMailer, applies site-wide From filters, can suppress all mail,
and keeps a capped metadata log. It never writes message bodies to the log.

## What it owns

- `phpmailer_init` SMTP and Return-Path configuration.
- `wp_mail_from` and `wp_mail_from_name` filters.
- `pre_wp_mail` suppression when `disable_emails` is true.
- Capped option `agency_email_log` (recipients + subject + success flag only).
- A `manage_options` admin notice for obvious misconfiguration.

## Integration points

- `phpmailer_init`: host, port, encryption, auth, 10-second timeout. With
  `encryption: none`, `SMTPAutoTLS` is disabled so local Mailpit does not fail on
  a missing STARTTLS advertisement.
- `wp_mail_from` / `wp_mail_from_name`: only override when a valid configured
  value exists.
- `wp_mail` → remembers recipients and subject; `wp_mail_succeeded` and
  `wp_mail_failed` append one log row. The message body is never read.
- `pre_wp_mail`: with `disable_emails`, returns `true` (success) so callers do
  not show errors, and logs that delivery was suppressed.

## The log

`agency_email_log` is an autoload-disabled option capped at 200 rows. Each row:

```json
{"time":"2026-11-08T10:00:00+00:00","to":["hello@example.test"],"subject":"[Website] New contact enquiry","ok":true}
```

Bodies, headers containing credentials and attachments are never logged. Inspect
it with WP-CLI:

```bash
wp option get agency_email_log --format=json
```

## Operational notes

- Local defaults work with the compose stack: `host: mailpit`, `port: 1025`,
  `encryption: none`, anonymous auth. Mail is visible in the Mailpit UI.
- Production secrets belong in `AGENCY_EMAIL_PASSWORD`; the manifest only
  declares the environment variable and does not write a secret.
- If `smtp_enabled` is true and auth is configured without a password, or the
  host/port/From address is invalid, a warning notice appears to administrators
  (never to other roles) on admin screens.
- `disable_emails` is intentionally suitable for staging clones: callers see
  success, nothing leaves the server, and the suppression is logged.
- `return_path` uses the PHPMailer `From` value when it is valid, otherwise the
  configured `from_email`. It does not invent a bounce mailbox.
- The block does not expose a settings screen; configuration is resolved from
  `agency.config.json` and environment variables at runtime.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `phpmailer_init` | 40 |
| `add_filter` | `wp_mail_from` | 41 |
| `add_filter` | `wp_mail_from_name` | 42 |
| `add_action` | `admin_notices` | 43 |
| `add_filter` | `pre_wp_mail` | 46 |
| `add_filter` | `wp_mail` | 50 |
| `add_action` | `wp_mail_succeeded` | 51 |
| `add_action` | `wp_mail_failed` | 52 |

## Official sources

- [mail](https://developer.wordpress.org/reference/functions/wp_mail/) · [[90-Sources/mail]]

## Repository evidence

- [modules/email/module.json](<../../modules/email/module.json>)
- [modules/email/README.md](<../../modules/email/README.md>)
- [modules/email/email.php](<../../modules/email/email.php>)

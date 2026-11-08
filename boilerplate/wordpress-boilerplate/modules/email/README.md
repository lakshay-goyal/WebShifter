# Email Delivery block

Configures PHPMailer, applies site-wide From filters, can suppress all mail,
and keeps a capped metadata log. It never writes message bodies to the log.

## What it owns

- `phpmailer_init` SMTP and Return-Path configuration.
- `wp_mail_from` and `wp_mail_from_name` filters.
- `pre_wp_mail` suppression when `disable_emails` is true.
- Capped option `agency_email_log` (recipients + subject + success flag only).
- A `manage_options` admin notice for obvious misconfiguration.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch. |
| `smtp_enabled` | boolean | `false` | Use SMTP instead of PHP `mail()`. |
| `host` | string | `mailpit` | SMTP host. Local stack uses the `mailpit` service name. |
| `port` | integer | `1025` | SMTP port (1–65535). |
| `encryption` | enum | `none` | `none`, `tls` (STARTTLS) or `ssl` (SMTPS). |
| `username` | string | `""` | SMTP username; empty disables SMTP auth. |
| `password` | string (sensitive) | `""` | SMTP password. Read through `agency_setting()`, so `AGENCY_EMAIL_PASSWORD` wins. |
| `from_email` | string | `""` | Site-wide From address. Invalid values keep WordPress's default. |
| `from_name` | string | `""` | Site-wide From name. Empty keeps WordPress's default. |
| `disable_emails` | boolean | `false` | Short-circuit every `wp_mail()` call and pretend it succeeded. |
| `log_emails` | boolean | `true` | Record recipients/subject/success in `agency_email_log`. |
| `return_path` | boolean | `true` | Set PHPMailer `Sender` to the From address when valid. |

## Presets

| Preset | Behaviour |
| --- | --- |
| `local` | SMTP on `mailpit:1025`, no encryption/auth, metadata logging on. |
| `production` | SMTP on port 587 with STARTTLS, empty host/user, logging off. Set `host`, `username` and `AGENCY_EMAIL_PASSWORD`. |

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

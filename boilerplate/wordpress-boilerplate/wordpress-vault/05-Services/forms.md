---
title: "Forms service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Accessible contact forms with REST and no-JS submission paths, nonce and signed-token protection, rate limiting, honeypot, private submission storage and retention cleanup."
sources: ["nonces"]
repo_paths: ["modules/forms/module.json", "modules/forms/README.md", "modules/forms/forms.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Forms service

## Responsibility and activation

Accessible contact forms with REST and no-JS submission paths, nonce and signed-token protection, rate limiting, honeypot, private submission storage and retention cleanup.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show forms` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `recipients` | array | `[]` |  | Email addresses that receive submissions. Falls back to the WordPress admin email when empty. |
| `from_email` | string | `""` |  | Optional From address for form notifications. The site's configured sender is used when empty. |
| `subject_prefix` | string | `"[Website]"` |  | Prefix added to every notification subject, for example [Website]. |
| `honeypot` | boolean | `true` |  | Include a visually hidden field that must remain empty. Bots that fill it receive a fake success response. |
| `rate_limit` | integer | `5` | minimum=1; maximum=100 | Maximum submissions allowed from one IP address in the rate window. |
| `rate_window` | integer | `600` | minimum=60 | Length of the fixed rate-limit window in seconds. Defaults to ten minutes. |
| `store_submissions` | boolean | `true` |  | Save validated submissions to the private agency_submission post type so nothing is lost if email fails. |
| `retention_days` | integer | `90` | minimum=1 | Days to keep stored submissions before the daily cleanup task permanently deletes them. |
| `success_message` | string | `"Thanks — we will be in touch."` |  | Message shown after a valid submission. |
| `allowed_fields` | array | `["name", "email", "phone", "company", "message", "consent"]` |  | Fields rendered and accepted by the form. Supported values: name, email, phone, company, message, consent. |
| `min_message_length` | integer | `10` | minimum=0 | Minimum characters required in the message field. Set 0 to disable the check. |

## Presets

- `default`: Default; overrides `{}`.
- `minimal`: Minimal; overrides `{"allowed_fields": ["name", "email", "message", "consent"], "store_submissions": false, "min_message_length": 5}`.

## Cross-service consequences

Coordinates signed cached forms, validation, private CPT, email, consent, submission events, and two possible retention policies. See [[06-Integrations/Forms Email and CRM]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Exercise JS/no-JS, invalid/expired token, invalid fields, honeypot/rate limit, stored record, mail, CRM, and public-read denial. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Provides `[agency_form id="contact"]`, a REST endpoint, a no-JS admin-post
fallback, private submission storage and a daily retention cleanup. The theme
pattern `contact-split` uses the shortcode with `id="contact"`.

## What it owns

- Shortcode `[agency_form id="<form-slug>"]`.
- `POST /wp-json/agency/v1/forms/{form}`.
- `admin_post[_nopriv]_agency_form_submit` fallback.
- Private post type `agency_submission` and its admin list columns.
- Daily `agency_forms_cleanup` cron event.
- Action `agency_form_submitted` (and `agency_form_submitted_{form}`).

## Shortcode

```text
[agency_form id="contact"]
```

Rendered fields are governed by `allowed_fields`. `name`, `email` and `message`
are required when present; `consent` must be checked when present; phone and
company are optional. A hidden hover-free honeypot (`agency_hp`), a `wp_rest`
nonce and a server-signed `_agency_sig` token are included.

The form has `method="post"` and `action="admin-post.php"`. JavaScript enhances
it to `fetch()` the REST endpoint. Without JavaScript the browser posts to
admin-post, which validates, processes and redirects back with
`agency_form=<id>&agency_status=success|validation|rate|expired|error`.
Only those whitelisted status values are rendered.

## REST route and authentication

`POST /wp-json/agency/v1/forms/{form}` accepts form data or JSON. The
`permission_callback` is real and accepts either:

1. a valid `wp_rest` nonce (`X-WP-Nonce` header or `_wpnonce` field), or
2. the HMAC page token `_agency_sig` generated when the form was rendered.

The signed token is stateless: `timestamp.signature` where the signature is
`hash_hmac('sha256', form|timestamp, wp_salt('nonce'))`. It is valid for 48 hours
by default — filter `agency_forms_token_ttl` to change this. **If you cache pages
for longer than the token lifetime, raise the TTL or lower the page cache TTL**,
otherwise cached forms will ask visitors to reload.

Validation includes nonce/token, honeypot, rate limiting, email syntax, field
length caps, message minimum length and consent. Responses are JSON:
`{ok, message, errors}` with 200, 403, 422 or 429.

## Hooks

```php
add_action('agency_form_submitted', function (string $form, array $data): void {
    // $form is the sanitised form slug; $data contains only allowed fields.
    // Queue remote CRM/webhook work; do not block the request.
}, 10, 2);
```

The dynamic variant is `agency_form_submitted_{$form}`. The hook fires after
storage and before email delivery, so a CRM still receives a lead when mail is
slow or fails.

## Storage and retention

- `agency_submission` is `public => false`, `show_ui => true`, REST disabled and
  restricted to `manage_options`.
- Stored meta: `_agency_form_id` and `_agency_field_<field>` for each accepted
  field. The message is also the post content; the title is `form: name`.
- IP addresses, user agents and email bodies are not stored.
- When `store_submissions` is true, a daily `agency_forms_cleanup` event deletes
  submissions older than `retention_days`. Turning storage off unschedules the
  event.
- Admin list columns: form, email, message excerpt, date.

## Operational notes

- Email is sent with `wp_mail()` to all valid `recipients`, falling back to the
  admin email. `from_email` is only added when valid. If the email block is also
  enabled, its `wp_mail_from` / `wp_mail_from_name` filters remain the site-wide
  policy and may take precedence over a per-form From header; treat `from_email`
  here as the form's own default.
- A failed `wp_mail()` does not discard a stored lead; it is logged through
  `agency_log()` and the visitor still sees success.
- Rate limiting uses `agency_rate_limit()` (transient-backed, per IP and form).
  Honeypot hits return success without storing or emailing.
- The no-JS path is a full fallback, not a stub. JavaScript is only required for
  the in-page fetch experience.
- No `extract()` is used; all output is escaped with `esc_html`, `esc_attr` or
  `esc_url`, and all input is unslashed and sanitised.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `init` | 48 |
| `add_action` | `rest_api_init` | 49 |
| `add_action` | `admin_post_nopriv_agency_form_submit` | 50 |
| `add_action` | `admin_post_agency_form_submit` | 51 |
| `add_action` | `agency_forms_cleanup` | 52 |
| `add_filter` | `manage_agency_submission_posts_columns` | 53 |
| `add_action` | `manage_agency_submission_posts_custom_column` | 54 |
| `add_action` | `wp_footer` | 472 |

## Official sources

- [nonces](https://developer.wordpress.org/apis/security/nonces/) · [[90-Sources/nonces]]

## Repository evidence

- [modules/forms/module.json](<../../modules/forms/module.json>)
- [modules/forms/README.md](<../../modules/forms/README.md>)
- [modules/forms/forms.php](<../../modules/forms/forms.php>)

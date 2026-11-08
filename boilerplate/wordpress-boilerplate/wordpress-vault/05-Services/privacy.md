---
title: "Privacy & Retention service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Gravatar opt-out, scheduled order personal-data anonymisation, form-submission retention, comment IP scrubbing and WordPress privacy exporter/eraser integration."
sources: ["privacy-exporters"]
repo_paths: ["modules/privacy/module.json", "modules/privacy/README.md", "modules/privacy/privacy.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Privacy & Retention service

## Responsibility and activation

Gravatar opt-out, scheduled order personal-data anonymisation, form-submission retention, comment IP scrubbing and WordPress privacy exporter/eraser integration.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show privacy` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Apply the privacy and retention policy. |
| `anonymize_orders_after_days` | integer | `0` | minimum=0 | Irreversibly replace personal order fields on orders older than this. 0 disables. Order totals and line items are retained for accounting. |
| `disable_gravatar` | boolean | `false` |  | Return no avatar URL and no avatar markup, preventing requests to gravatar.com. |
| `retention_days` | integer | `365` | minimum=1 | Delete agency_submission posts older than this and scrub comment IP/user-agent data older than this. |
| `policy_page_slug` | string | `"privacy-policy"` |  | Published page used by get_privacy_policy_url(). Empty leaves WordPress's own setting in place. |
| `anonymize_comments` | boolean | `false` |  | Do not store comment IP addresses or user agents, and scrub old values daily after retention_days. |
| `export_requests` | boolean | `true` |  | Register form-submission data exporters and erasers with WordPress's privacy tools. |

## Presets

- `default`: Default; overrides `{}`.
- `gdpr`: GDPR; overrides `{"anonymize_orders_after_days": 365, "disable_gravatar": true, "retention_days": 180, "anonymize_comments": true, "export_requests": true}`.

## Cross-service consequences

Coordinate forms cleanup, Woo CRUD/HPOS, comments, exporters/erasers, external recipients, backup policy, and scheduler reliability. See [[08-Operations/Privacy and Data Lifecycle]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test eligible/ineligible records, export pagination, repeat erasure, retained explanations, scheduled cleanup, and active Woo store. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Implements conservative data-minimisation jobs. It **never deletes order
records**: it replaces personal fields through WooCommerce CRUD while keeping
totals, line items, taxes, countries and order IDs for accounting. Form
submissions are pruned; comment network identifiers are removed; Gravatar
requests can be disabled; and form submissions participate in WordPress's
personal-data export/erase tools.

## Order anonymisation — irreversible

When `anonymize_orders_after_days` is greater than zero, a daily cron job selects
orders older than the cutoff that have not been processed. For each order it:

- sets billing and shipping first/last name to `Anonymised`;
- clears company, email, phone, address lines, city, postcode and state;
- clears the customer note and the stored customer IP address/user agent;
- **keeps** billing/shipping country (tax evidence), line items, totals, taxes,
  coupons, payment method, order notes, status and dates;
- sets `customer_id` to `0` to detach the order from the user account;
- writes `_agency_privacy_anonymized` metadata and an internal order note;
- saves through `WC_Order::save()` (HPOS and legacy storage compatible).

This is **not reversible**. The original values are not copied to another table,
log or backup by this block. If you need an audit trail, export the fields your
legal team requires *before* enabling the setting, and protect that export
separately.

The block does not delete orders, order items, refunds, invoices or accounting
records. If your jurisdiction requires deleting the entire order after a longer
period, handle that as a separate, explicit policy outside this block.

Use `agency_privacy_should_anonymize_order` to keep an order under legal hold.
It is retried on the next daily run while the filter returns `false`. The
`agency_privacy_order_anonymized` action runs after each save.

### What about backups?

Anonymisation changes the live database only. Old backups may still contain the
original personal data until they expire. Keep backup retention aligned with the
privacy policy; see the `backups` block.

## Form submission retention

`retention_days` controls deletion of posts of type `agency_submission` (the
forms block's storage type) older than the window. Deletion uses
`wp_delete_post($id, true)` in batches of 200, up to five batches per daily run.

- This is a hard delete of the submission post and its metadata.
- The post type is only processed when it exists. If forms is not installed, the
  job is a no-op.
- Add other submission post types with
  `agency_privacy_submission_post_types`.
- If a form plugin stores submissions in its own tables, this block will not see
  them; use that plugin's retention tools or add a custom job.

## Comments

When `anonymize_comments` is on:

- `pre_comment_user_ip` and `pre_comment_user_agent` force empty values for new
  comments, so the data is never stored.
- A daily job scrubs `comment_author_IP` and `comment_agent` from existing
  comments older than `retention_days`, using `wp_update_comment()`.
- Comment author name, email, URL and content are **not** changed. Add a
  separate moderation/erasure workflow if those are in scope.
- Spam and trashed comments are included in the scrub.

## Gravatar

`disable_gravatar` filters `get_avatar`, `get_avatar_url` and `get_avatar_data` so
no gravatar.com request is generated and no avatar markup is returned. Themes
should render their own placeholder or initials. This does not delete locally
cached avatars.

## Privacy policy page

`policy_page_slug` filters `privacy_policy_url` to the published page at that
slug. WordPress's own **Settings → Privacy** selection remains untouched. If the
page is missing or unpublished, the original URL is returned. This is a link
helper, not a legal template: publish and review the actual policy separately.

## WordPress privacy export/erase tools

With `export_requests` on, the block registers:

- exporter `agency-form-submissions` — finds submissions whose meta contains the
  request email and returns submission date, title, status and metadata (except
  keys containing password/secret/token/api_key);
- eraser `agency-form-submissions` — deletes all post meta, blanks the title and
  content, adds `_agency_privacy_erased`, and reports per-item success.

The email meta keys searched are `email`, `_email`, `agency_email`,
`_agency_email`, `your-email`, `_your-email`. Extend them with
`agency_privacy_submission_email_keys` if your form plugin uses another key.

Exporters/erasers only cover `agency_submission` (plus filtered post types).
WooCommerce's own privacy integration covers orders, and WordPress core covers
comments/users. This block does not replace those tools.

## Crons

| Hook | Schedule | Purpose |
| --- | --- | --- |
| `agency_privacy_anonymize_orders` | daily | Order personal-field anonymisation |
| `agency_privacy_prune_submissions` | daily | Delete expired submissions |
| `agency_privacy_anonymize_comments` | daily | Scrub old comment IP/UA |

Jobs are scheduled on `init` only when their feature is enabled, and each
callback re-checks the block's enabled state. They do no work when the feature
setting is off.

## Hooks

| Hook | Type | Notes |
| --- | --- | --- |
| `agency_privacy_should_anonymize_order` | filter | Legal hold / per-order veto |
| `agency_privacy_order_anonymized` | action | After an order is saved |
| `agency_privacy_submission_pruned` | action | After a submission is deleted |
| `agency_privacy_submission_erased` | action | After an eraser run |
| `agency_privacy_comment_anonymized` | action | After comment scrub |
| `agency_privacy_submission_post_types` | filter | Extra submission CPTs |
| `agency_privacy_submission_email_keys` | filter | Extra email meta keys |

## Operational notes

- Test on a staging copy first. Anonymisation is irreversible and may break
  customer order lookup, re-sending receipts or subscription matching.
- Keep `retention_days` and backup retention consistent; deleting live data does
  not delete old backups.
- The block never writes at load time except the idempotent cron scheduling
  guard (`wp_next_scheduled`).
- Review your privacy notice, lawful basis and data-processing agreements before
  enabling order anonymisation or comment scrubbing in production.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_filter` | `get_avatar` | 39 |
| `add_filter` | `get_avatar_url` | 40 |
| `add_filter` | `get_avatar_data` | 41 |
| `add_action` | `init` | 44 |
| `add_filter` | `privacy_policy_url` | 49 |
| `add_filter` | `wp_privacy_personal_data_exporters` | 52 |
| `add_filter` | `wp_privacy_personal_data_erasers` | 53 |
| `add_filter` | `pre_comment_user_ip` | 57 |
| `add_filter` | `pre_comment_user_agent` | 58 |

## Official sources

- [privacy-exporters](https://developer.wordpress.org/plugins/privacy/adding-the-personal-data-exporter-to-your-plugin/) · [[90-Sources/privacy-exporters]]

## Repository evidence

- [modules/privacy/module.json](<../../modules/privacy/module.json>)
- [modules/privacy/README.md](<../../modules/privacy/README.md>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)

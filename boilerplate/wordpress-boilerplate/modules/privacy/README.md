# Privacy & Retention block

Implements conservative data-minimisation jobs. It **never deletes order
records**: it replaces personal fields through WooCommerce CRUD while keeping
totals, line items, taxes, countries and order IDs for accounting. Form
submissions are pruned; comment network identifiers are removed; Gravatar
requests can be disabled; and form submissions participate in WordPress's
personal-data export/erase tools.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `anonymize_orders_after_days` | integer | `0` | Anonymise orders older than this; `0` disables |
| `disable_gravatar` | boolean | `false` | Stop Gravatar URLs/markup |
| `retention_days` | integer | `365` | Submission retention and comment scrub age |
| `policy_page_slug` | string | `privacy-policy` | Published page used by `get_privacy_policy_url()` |
| `anonymize_comments` | boolean | `false` | Stop storing and scrub old IP/user-agent data |
| `export_requests` | boolean | `true` | Register exporter/eraser callbacks |

Presets: `default`, `gdpr` (365-day order anonymisation, Gravatars off,
180-day retention, comment scrubbing, export tools on).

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

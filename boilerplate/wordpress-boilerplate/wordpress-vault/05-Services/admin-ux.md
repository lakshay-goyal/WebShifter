---
title: "Admin UX service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Client-branded wp-admin polish: dashboard cleanup, login styling, footer text, menu order, update-nag suppression and admin color scheme."
sources: ["settings"]
repo_paths: ["modules/admin-ux/module.json", "modules/admin-ux/README.md", "modules/admin-ux/admin-ux.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Admin UX service

## Responsibility and activation

Client-branded wp-admin polish: dashboard cleanup, login styling, footer text, menu order, update-nag suppression and admin color scheme.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show admin-ux` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Apply the admin customisations below. |
| `hide_admin_bar_frontend` | boolean | `false` |  | Remove the WordPress admin bar for all front-end requests. Explicitly a front-end change, never applied inside wp-admin. |
| `dashboard_widgets` | array | `["activity", "right_now", "quick_press"]` |  | Widget slugs to remove: activity, right_now, quick_press, news, primary, secondary, incoming_links, plugins, site_health, recent_comments, recent_drafts, browser_nag, php_nag. |
| `login_logo_url` | string | `""` |  | Absolute image URL applied to the login screen with CSS. Leave empty to keep the WordPress logo. |
| `login_message` | string | `""` |  | Message shown above the login form. Limited HTML is allowed through wp_kses_post. |
| `footer_text` | string | `""` |  | Replaces the default admin footer text. Limited HTML is allowed through wp_kses_post. |
| `custom_menu_order` | array | `[]` |  | Ordered list of admin menu slugs, for example dashboard, edit.php, edit.php?post_type=page, woocommerce. Empty keeps WordPress order. |
| `hide_update_nags` | boolean | `false` |  | Remove core maintenance/update notices for users without manage_options. Update checks and admin update screens are unchanged. |
| `remove_howdy` | boolean | `false` |  | Replace the account greeting in the admin toolbar with a neutral greeting. |
| `admin_color` | string | `"fresh"` |  | Force a registered scheme: fresh, light, modern, blue, coffee, ectoplasm, midnight, ocean or sunrise. Empty keeps the user's choice. |

## Presets

- `default`: Default; overrides `{}`.
- `white-label`: White label; overrides `{"dashboard_widgets": ["activity", "right_now", "quick_press", "primary", "secondary"], "hide_update_nags": true, "remove_howdy": true}`.

## Cross-service consequences

Cosmetic admin changes do not grant/revoke capabilities or disable updates. Coordinate client roles and support visibility. See [[02-Architecture/Identity and Permissions]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Check administrator and editor views, login logo/message, menu access, and update notices. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Client-safe wp-admin polish. It owns dashboard widget removal, login branding,
footer text, menu order, update-nag suppression, the toolbar greeting and the
admin color scheme. It has no forms or REST endpoints and no front-end output
except the explicitly opt-in admin-bar removal.

## Dashboard widgets

Supported slugs and the meta boxes they remove:

| Slug | Meta box |
| --- | --- |
| `activity` | `dashboard_activity` |
| `right_now` | `dashboard_right_now` |
| `quick_press` | `dashboard_quick_press` |
| `news` | `dashboard_news` |
| `primary` | `dashboard_primary` |
| `secondary` | `dashboard_secondary` |
| `incoming_links` | `dashboard_incoming_links` |
| `plugins` | `dashboard_plugins` |
| `site_health` | `dashboard_site_health` |
| `recent_comments` | `dashboard_recent_comments` |
| `recent_drafts` | `dashboard_recent_drafts` |
| `browser_nag` | `dashboard_browser_nag` |
| `php_nag` | `dashboard_php_nag` |

Unknown slugs are ignored. Removal runs on `wp_dashboard_setup` at priority 99,
after core and most plugins have registered their widgets.

## Login screen

- `login_logo_url` prints a small `<style>` block on `login_enqueue_scripts`
  replacing `#login h1 a` with the image. Quotes, backslashes, angle brackets and
  newlines are stripped from the URL; use an absolute HTTPS image.
- `login_message` replaces the login message area through `login_message` and is
  sanitised with `wp_kses_post`.
- The block does not change the login logo link or title, and does not alter the
  login form, authentication or error messages.

## Footer and menu order

- `footer_text` filters `admin_footer_text`, sanitised with `wp_kses_post`.
- `custom_menu_order` both enables WordPress custom menu ordering and returns
  the configured slug list through `menu_order`. Slugs are the ones shown in the
  admin URL, for example `dashboard`, `edit.php`,
  `edit.php?post_type=page`, `woocommerce`, `tools.php`. Unlisted menus keep their
  relative order after listed ones. The list is de-duplicated.

## Update nags

For users **without** `manage_options`, `hide_update_nags` removes the core
`update_nag` and `maintenance_nag` admin notices. It does not disable update
checks, hide the Updates screen, block updates or hide plugin update rows.
Administrators still see update notices.

## Toolbar greeting

`remove_howdy` replaces the `my-account` toolbar title with `Hi, <display name>`.
It uses the current user's display name, falling back to the login, and escapes
both. The account menu links are unchanged.

## Admin color scheme

`admin_color` forces a registered scheme via `get_user_option_admin_color`:
`fresh`, `light`, `modern`, `blue`, `coffee`, `ectoplasm`, `midnight`, `ocean` or
`sunrise`. An empty or unknown value keeps the user's own choice. This is a
presentation preference, not a capability or security control.

## Hooks

| Hook | Type | Purpose |
| --- | --- | --- |
| `show_admin_bar` | filter | Front-end toolbar removal |
| `wp_dashboard_setup` | action | Widget removal |
| `login_enqueue_scripts` | action | Login logo CSS |
| `login_message` | filter | Login message |
| `admin_footer_text` | filter | Footer text |
| `custom_menu_order`, `menu_order` | filters | Menu ordering |
| `admin_head` | action | Remove update nags for non-admins |
| `admin_bar_menu` | action | Replace Howdy |
| `get_user_option_admin_color` | filter | Force color scheme |

## Operational notes

- Everything is cosmetic and reversible by changing settings.
- Capability checks are applied where user role matters (update nags). There are
  no forms, so no nonce or input handling is needed.
- Verify the login logo on a staging site: some security plugins restrict inline
  styles on the login screen.
- Keep `admin_color` empty if users are allowed to choose their own scheme.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_filter` | `show_admin_bar` | 45 |
| `add_action` | `wp_dashboard_setup` | 46 |
| `add_action` | `login_enqueue_scripts` | 47 |
| `add_filter` | `login_message` | 48 |
| `add_filter` | `admin_footer_text` | 49 |
| `add_filter` | `custom_menu_order` | 50 |
| `add_filter` | `menu_order` | 51 |
| `add_action` | `admin_head` | 52 |
| `add_action` | `admin_bar_menu` | 53 |
| `add_filter` | `get_user_option_admin_color` | 54 |

## Official sources

- [settings](https://developer.wordpress.org/plugins/settings/settings-api/) · [[90-Sources/settings]]

## Repository evidence

- [modules/admin-ux/module.json](<../../modules/admin-ux/module.json>)
- [modules/admin-ux/README.md](<../../modules/admin-ux/README.md>)
- [modules/admin-ux/admin-ux.php](<../../modules/admin-ux/admin-ux.php>)

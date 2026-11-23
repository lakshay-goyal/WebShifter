# Admin UX block

Client-safe wp-admin polish. It owns dashboard widget removal, login branding,
footer text, menu order, update-nag suppression, the toolbar greeting and the
admin color scheme. It has no forms or REST endpoints and no front-end output
except the explicitly opt-in admin-bar removal.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `hide_admin_bar_frontend` | boolean | `false` | Hide the toolbar on front-end requests |
| `dashboard_widgets` | array | `activity`, `right_now`, `quick_press` | Widget slugs to remove |
| `login_logo_url` | string | `""` | Absolute logo image URL for wp-login.php |
| `login_message` | string | `""` | Message above the login form (limited HTML) |
| `footer_text` | string | `""` | Admin footer text (limited HTML) |
| `custom_menu_order` | array | `[]` | Ordered admin menu slugs |
| `hide_update_nags` | boolean | `false` | Remove update/maintenance notices for non-admins |
| `remove_howdy` | boolean | `false` | Replace “Howdy” in the account toolbar item |
| `admin_color` | string | `fresh` | Forced admin color scheme |

Presets: `default`, `white-label` (quieter dashboard, update nags hidden, Howdy
replaced).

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

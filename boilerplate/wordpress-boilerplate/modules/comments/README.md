# Comment Policy block

This block owns the site's discussion policy: automatic comment windows,
pingback/trackback closure, the comment-form website field, front-end visibility
of existing comments and the wp-admin Comments menu. It requires `core` for
settings.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `disable_comments` | boolean | `false` | Close comments on all content |
| `close_after_days` | integer | `30` | Close comments and pings after N days; `0` keeps the post setting |
| `remove_author_url` | boolean | `true` | Remove the website field from the comment form |
| `disable_pings` | boolean | `true` | Close pingbacks/trackbacks and remove XML-RPC pingback methods |
| `hide_existing` | boolean | `false` | Hide existing comments and counts on the front end |
| `disable_comments_admin_menu` | boolean | `false` | Remove Comments from wp-admin |

## Presets

- **open** — standard discussion: comments and pings stay open, the website
  field remains, and the admin menu stays visible.
- **closed** — comments and pings are closed, existing discussion is hidden and
  the Comments admin menu is removed.

## Operational notes

- Comment age is calculated from the post's published UTC timestamp. The filter
  runs in `comments_open` and `pings_open`, so front-end templates, feeds and
  REST responses all see the same policy.
- `disable_comments` and the age window close discussion but never delete
  comments. Reopening a post restores access to the stored data.
- `disable_pings` closes `pings_open`, removes the XML-RPC pingback methods and
  strips the `X-Pingback` response header, so the block does not depend on the
  security block for a complete pingback shutdown.
- `remove_author_url` removes the `url` field from
  `comment_form_default_fields`. Stored author URLs are retained in the database
  for moderation/export but are not rendered by the form. Themes that build
  their own comment form must honour the same policy themselves.
- `hide_existing` filters `comments_array` and `get_comments_number` on the front
  end only. wp-admin, REST and feed consumers still see the underlying data;
  this is a presentation policy, not an access-control boundary.
- `disable_comments_admin_menu` calls `remove_menu_page('edit-comments.php')`.
  Comment capabilities and direct admin URLs are unchanged; use a role plugin if
  the menu must be removed as an authorisation boundary.
- The block does not send notifications, alter moderation status or touch the
  discussion settings stored in wp-admin.

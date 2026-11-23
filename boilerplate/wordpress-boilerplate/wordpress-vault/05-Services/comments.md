---
title: "Comment Policy service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Controls comment windows, pingbacks, author website fields, existing comment visibility and the comments admin menu."
sources: ["privacy"]
repo_paths: ["modules/comments/module.json", "modules/comments/README.md", "modules/comments/comments.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Comment Policy service

## Responsibility and activation

Controls comment windows, pingbacks, author website fields, existing comment visibility and the comments admin menu.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show comments` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the comment policy block on or off without removing it from the composition. |
| `disable_comments` | boolean | `false` |  | Close comments on all posts and pages while leaving existing comments in the database. |
| `close_after_days` | integer | `30` | minimum=0 | Automatically close comments on posts older than this many days. Set to 0 to keep the post's own discussion setting. |
| `remove_author_url` | boolean | `true` |  | Remove the website field from the front-end comment form. Stored URLs are retained but no longer shown in the form. |
| `disable_pings` | boolean | `true` |  | Close pingbacks and trackbacks on all content. |
| `hide_existing` | boolean | `false` |  | Hide existing comments and comment counts on the front end without deleting any data. |
| `disable_comments_admin_menu` | boolean | `false` |  | Remove the Comments item from wp-admin. Useful when comments are fully disabled. |

## Presets

- `open`: Open; overrides `{"disable_comments": false, "close_after_days": 0, "remove_author_url": false, "disable_pings": false, "hide_existing": false, "disable_comments_admin_menu": false}`.
- `closed`: Closed; overrides `{"disable_comments": true, "close_after_days": 0, "remove_author_url": true, "disable_pings": true, "hide_existing": true, "disable_comments_admin_menu": true}`.

## Cross-service consequences

Comment visibility, submission windows, pingbacks, security restrictions, privacy scrubbers, and CDN invalidation are distinct controls. See [[03-Theme/Publishing Navigation and SEO]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test new/old comments, disabled form, pingback behavior, admin moderation, and cached comment pages. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns the site's discussion policy: automatic comment windows,
pingback/trackback closure, the comment-form website field, front-end visibility
of existing comments and the wp-admin Comments menu. It requires `core` for
settings.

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

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_filter` | `comments_open` | 25 |
| `add_filter` | `pings_open` | 26 |
| `add_filter` | `xmlrpc_methods` | 29 |
| `add_filter` | `wp_headers` | 30 |
| `add_filter` | `comment_form_default_fields` | 34 |
| `add_filter` | `comments_array` | 38 |
| `add_filter` | `get_comments_number` | 39 |
| `add_action` | `admin_menu` | 43 |

## Official sources

- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]

## Repository evidence

- [modules/comments/module.json](<../../modules/comments/module.json>)
- [modules/comments/README.md](<../../modules/comments/README.md>)
- [modules/comments/comments.php](<../../modules/comments/comments.php>)

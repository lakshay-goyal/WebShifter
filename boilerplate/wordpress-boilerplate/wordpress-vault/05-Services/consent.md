---
title: "Consent Banner service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Accessible cookie consent banner with category preferences, a cookie/localStorage store, a window.agencyConsent API and script deferral by category."
sources: ["privacy"]
repo_paths: ["modules/consent/module.json", "modules/consent/README.md", "modules/consent/consent.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Consent Banner service

## Responsibility and activation

Accessible cookie consent banner with category preferences, a cookie/localStorage store, a window.agencyConsent API and script deferral by category.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show consent` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `position` | string | `"bottom"` | enum=["bottom", "bottom-left", "bottom-right", "center"] | Where the consent dialog appears on the page. |
| `theme` | string | `"light"` | enum=["light", "dark", "auto"] | Color scheme for the banner. Auto follows prefers-color-scheme. |
| `title` | string | `"Cookies"` |  | Heading announced by assistive technology and shown above the message. |
| `message` | string | `"We use cookies to run this site and, with your permission, to understand how it is used. You can change your choice at any time."` |  | Plain-text explanation of cookie use. Line breaks are preserved. |
| `accept_label` | string | `"Accept all"` |  | Text for the button that enables every optional category. |
| `reject_label` | string | `"Reject optional"` |  | Text for the button that keeps every optional category disabled. |
| `preferences_label` | string | `"Preferences"` |  | Text for the button that reveals per-category controls. |
| `policy_url` | string | `"/privacy-policy/"` |  | Link shown in the banner. Relative paths are allowed. |
| `require_explicit` | boolean | `false` |  | Show category toggles and a save button by default instead of only accept/reject actions. |
| `categories` | array | `["necessary", "analytics", "marketing"]` |  | Categories offered in the banner. necessary is always required; analytics and marketing may be toggled. |
| `cookie_name` | string | `"agency_consent"` |  | Name of the first-party cookie storing the consent record. |
| `expiry_days` | integer | `180` | minimum=1; maximum=730 | How long the consent cookie and localStorage mirror remain valid before the banner appears again. |

## Presets

- `simple`: Simple; overrides `{"require_explicit": false, "categories": ["necessary", "analytics", "marketing"]}`.
- `gdpr`: GDPR; overrides `{"require_explicit": true, "categories": ["necessary", "analytics", "marketing"]}`.

## Cross-service consequences

Coordinates analytics/deferred scripts and preference persistence. Revocation cannot unload already executed third-party code automatically. See [[06-Integrations/Consent Analytics and Privacy]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Test fresh/rejected/accepted/custom category states, keyboard/reopen, blocked storage, no-JS, and reload/revoke behavior. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Renders an accessible cookie dialog, stores a category record in a first-party
cookie mirrored to `localStorage`, and exposes a small API other blocks can use
to gate scripts.

## What it owns

- `wp_footer` banner, inline CSS and inline JavaScript (no build step).
- `window.agencyConsent` with `get()`, `allows(category)`, `set(obj)` and
  `open()`.
- `agency:consent` CustomEvents on both `document` and `window`.
- Deferred script activation for tags carrying
  `data-agency-consent="<category>"` and `type="text/plain"`.
- Shortcodes `[agency_consent_settings]` and `[agency_consent_status]`.

## API

```js
window.agencyConsent.get();                 // null or {version, categories, ts}
window.agencyConsent.allows('analytics');   // true/false; necessary is always true
window.agencyConsent.set({analytics: true, marketing: false});
window.agencyConsent.open();                // reopen the preferences dialog
```

`set()` accepts either a flat object (`{analytics: true}`) or
`{categories: {analytics: true}}`. It always forces `necessary` to `true`,
writes the cookie/localStorage mirror, dispatches `agency:consent`, activates any
newly allowed scripts, and closes the banner.

Listen for changes on either target:

```js
document.addEventListener('agency:consent', (event) => {
  if (event.detail.consent.categories.analytics) {
    // start analytics
  }
});
```

## Deferring scripts

Mark a script as inert and declare its category:

```html
<script type="text/plain" data-agency-consent="analytics" src="/analytics.js"></script>
```

On page load and after every consent change the block checks each inert tag. If
the category is allowed it clones the tag as `text/javascript`, copies every
attribute (including `src`, `async`, `data-domain`), copies inline text when
there is no `src`, inserts it after the original, and marks the original as
activated. Rejected categories stay inert.

## Shortcodes

- `[agency_consent_settings]` — a button that reopens the preferences panel
  (works even when the banner is hidden after a previous choice).
- `[agency_consent_status]` — server-rendered status text that JavaScript keeps
  up to date.

## Operational notes

- A valid cookie means no visible banner is rendered. A `<template>` containing
  the dialog remains so the settings shortcode can reopen it. If the cookie is
  missing but `localStorage` has a valid record, JavaScript restores the cookie
  and hides the banner.
- Consent JSON is stored URL-encoded in the cookie:
  `{"version":1,"categories":{"necessary":true,"analytics":true,"marketing":false},"ts":"…"}`.
- Cookie attributes: `Path=/`, `SameSite=Lax`, `Secure` on HTTPS, `max-age` from
  `expiry_days`. No third-party cookies are created.
- The banner is never rendered in wp-admin or feeds. It uses `role="dialog"`,
  `aria-labelledby`/`aria-describedby`, `aria-live` status text, keyboard focus
  management, a Tab trap, and returns focus when closed. Escape closes the
  dialog only after a choice exists.
- Banner markup is server-rendered for no-JS visibility, but consent actions
  require JavaScript. Scripts tagged for deferral remain inert without it.
- `necessary` cannot be disabled. Optional categories default to unchecked, so
  "Accept all" is a real affirmative action.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `init` | 37 |
| `add_action` | `wp_footer` | 38 |

## Official sources

- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]

## Repository evidence

- [modules/consent/module.json](<../../modules/consent/module.json>)
- [modules/consent/README.md](<../../modules/consent/README.md>)
- [modules/consent/consent.php](<../../modules/consent/consent.php>)

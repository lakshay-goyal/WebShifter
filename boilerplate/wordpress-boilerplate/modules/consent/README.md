# Consent Banner block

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

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch. |
| `position` | enum | `bottom` | `bottom`, `bottom-left`, `bottom-right` or `center`. |
| `theme` | enum | `light` | `light`, `dark` or `auto` (follows `prefers-color-scheme`). |
| `title` | string | `Cookies` | Dialog heading, also the accessible name. |
| `message` | string | long default | Plain-text explanation; line breaks are preserved. |
| `accept_label` | string | `Accept all` | Enables every optional category. |
| `reject_label` | string | `Reject optional` | Disables every optional category. |
| `preferences_label` | string | `Preferences` | Reveals the category toggles; also labels the settings shortcode button. |
| `policy_url` | string | `/privacy-policy/` | Privacy policy link. Empty hides the link. |
| `require_explicit` | boolean | `false` | Opens the category panel immediately and shows the save action. |
| `categories` | array | `["necessary","analytics","marketing"]` | Offered categories. `necessary` is always included and always allowed. |
| `cookie_name` | string | `agency_consent` | Cookie and localStorage key. Sanitised with `sanitize_key`. |
| `expiry_days` | integer | `180` | Cookie lifetime, clamped to 1–730 days. |

## Presets

| Preset | Behaviour |
| --- | --- |
| `simple` | Accept/reject actions with an optional preferences panel. |
| `gdpr` | `require_explicit: true`; category toggles and save action are shown immediately. |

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

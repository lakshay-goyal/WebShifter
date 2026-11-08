---
title: "Analytics service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Consent-aware GA4, Google Tag Manager, Plausible or custom analytics injection with a small window.agencyTrack() event helper."
sources: ["privacy"]
repo_paths: ["modules/analytics/module.json", "modules/analytics/README.md", "modules/analytics/analytics.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Analytics service

## Responsibility and activation

Consent-aware GA4, Google Tag Manager, Plausible or custom analytics injection with a small window.agencyTrack() event helper.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show analytics` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn this block's behaviour on or off without removing it from the composition. |
| `provider` | string | `"none"` | enum=["none", "ga4", "gtm", "plausible", "custom"] | Provider to inject. Use none when another plugin owns analytics or the site has no analytics. |
| `measurement_id` | string | `""` |  | Google Analytics 4 measurement ID such as G-ABC123DEF4. Used only by the ga4 provider. |
| `container_id` | string | `""` |  | Google Tag Manager container ID such as GTM-ABC1234. Used only by the gtm provider. |
| `domain` | string | `""` |  | Hostname reported to Plausible, for example northwind.example. Used only by the plausible provider. |
| `script_url` | string | `""` |  | Optional external script loaded by the custom provider. Leave empty to use only custom head/body snippets. |
| `anonymize_ip` | boolean | `true` |  | Add anonymize_ip to the GA4 configuration. GA4 anonymizes by default; exposed for reporting parity with older tags. |
| `respect_consent` | boolean | `true` |  | Gate provider scripts and the tracking helper on the consent block's analytics category when that block is enabled. |
| `track_logged_in` | boolean | `false` |  | Inject analytics for signed-in users. Leave false to keep staff activity out of client reports. |
| `custom_head` | string | `""` |  | Trusted operator markup printed in wp_head for the custom provider. Not HTML-escaped; never store secrets here. |
| `custom_body` | string | `""` |  | Trusted operator markup printed in wp_footer for the custom provider. Not HTML-escaped; never store secrets here. |

## Presets

- `ga4`: Google Analytics 4; overrides `{"provider": "ga4", "respect_consent": true}`.
- `plausible`: Plausible; overrides `{"provider": "plausible", "respect_consent": true}`.
- `gtm`: Google Tag Manager; overrides `{"provider": "gtm", "respect_consent": true}`.
- `none`: None; overrides `{"provider": "none"}`.

## Cross-service consequences

Coordinate exactly one analytics owner with consent; absent consent module falls back to ordinary tags. Custom snippets require deliberate gating. See [[06-Integrations/Consent Analytics and Privacy]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Inspect fresh-context network/storage before choice, reject/accept/revoke, logged-in policy, duplicate and pre-consent events. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Injects exactly one analytics provider and exposes a small event helper. The
block never stores credentials or secrets, and it does not enqueue a build
artifact: the snippets are inline.

## What it owns

- `wp_head` provider bootstrap and script tag.
- `wp_body_open`/`wp_footer` GTM noscript fallback.
- `wp_footer` custom body snippet.
- `window.agencyTrack(name, params)` on the front end.
- Consent deferral through the consent block's `window.agencyConsent` API and
  the `agency:consent` event.

## Consent gating

When `respect_consent` is true **and** the `consent` block is enabled in the
composition, provider script tags are emitted as:

```html
<script type="text/plain" data-agency-consent="analytics" async src="…"></script>
```

The consent block promotes the tag to `text/javascript` after the visitor
allows the `analytics` category. If the consent block is absent, the block falls
back to normal script tags instead of breaking the page.

`window.agencyTrack(name, params)` is always defined while a provider is active.
Until consent it returns `false` and does nothing (events are not queued, which
is the privacy-safe choice). After consent:

- `ga4` → `gtag('event', name, params)`
- `gtm` → `dataLayer.push({event: name, ...params})`
- `plausible` → `plausible(name, {props: params})`
- `custom` → a `window` `agency:track` CustomEvent with
  `detail = {event, params}` for your own listener.

## Operational notes

- Measurement and container IDs are normalised to upper case and rejected if
  they do not match the provider pattern; an invalid ID logs a debug message
  via `agency_log()` and emits nothing.
- `script_url` must include an `http` or `https` scheme. Relative URLs are
  rejected so a misconfiguration cannot load from an unexpected origin.
- `custom_head` and `custom_body` are trusted markup and are intentionally not
  HTML-escaped (escaping would break scripts). Never put API secrets in
  `agency.config.json`. They are **not** automatically consent-gated because
  arbitrary markup cannot be safely deferred; if you need gating, place scripts
  in those snippets with
  `type="text/plain" data-agency-consent="analytics"`.
- The GTM `<noscript>` iframe is only printed when the request is not consent
  gated; with JavaScript disabled there is no way to record consent.
- No cookies are set by this block. It does not store secrets.
- GA4's `anonymize_ip` flag is retained for compatibility; GA4 anonymizes IPs by
  default. Plausible ignores it.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `wp_head` | 41 |
| `add_action` | `wp_footer` | 42 |
| `add_action` | `wp_body_open` | 43 |

## Official sources

- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]

## Repository evidence

- [modules/analytics/module.json](<../../modules/analytics/module.json>)
- [modules/analytics/README.md](<../../modules/analytics/README.md>)
- [modules/analytics/analytics.php](<../../modules/analytics/analytics.php>)

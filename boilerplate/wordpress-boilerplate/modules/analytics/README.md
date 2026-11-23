# Analytics block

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

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch. |
| `provider` | enum | `none` | `none`, `ga4`, `gtm`, `plausible` or `custom`. |
| `measurement_id` | string | `""` | GA4 measurement ID (`G-…`). Validated with a strict pattern. |
| `container_id` | string | `""` | GTM container ID (`GTM-…`). Validated with a strict pattern. |
| `domain` | string | `""` | Plausible reporting domain (`northwind.example`). |
| `script_url` | string | `""` | Optional script URL for Plausible or custom. Must be `http(s)`. |
| `anonymize_ip` | boolean | `true` | Adds `anonymize_ip: true` to the GA4 config object. |
| `respect_consent` | boolean | `true` | Gate provider scripts/helper on the consent block's analytics category. |
| `track_logged_in` | boolean | `false` | Inject for signed-in users. Default keeps staff activity out of reports. |
| `custom_head` | string | `""` | Trusted operator markup in `wp_head` for the custom provider. |
| `custom_body` | string | `""` | Trusted operator markup in `wp_footer` for the custom provider. |

## Presets

| Preset | Behaviour |
| --- | --- |
| `ga4` | `provider: ga4`, consent respected. Set `measurement_id`. |
| `gtm` | `provider: gtm`, consent respected. Set `container_id`. |
| `plausible` | `provider: plausible`, consent respected. Set `domain`. |
| `none` | `provider: none`; no output. |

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

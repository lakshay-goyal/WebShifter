# Core block

The only mandatory block. It provides:

- generated runtime helpers (`agency_config()`, `agency_module_enabled()`, `agency_log()`, `agency_rate_limit()`);
- `GET /wp-json/agency/v1/health`;
- an optional authenticated manifest endpoint;
- a read-only **Tools → Agency Blocks** screen.

It does not create content, register post types or change front-end output.

## Client settings

**Settings → Client settings** provides a capability- and nonce-protected editor for selected modules' non-sensitive settings. It stores validated overrides in the WordPress `agency_client_settings` option. Generated defaults stay in source; runtime `agency_config()`/`agency_setting()` consumers read persisted overrides on every request. Saved false/empty values are explicit. Restore-default controls remove individual overrides. Stale form revisions reject conflicting saves rather than overwriting another session.

Sensitive settings remain server credentials and are never displayed or stored by this editor. Mark an engineering-only manifest setting `clientEditable: false` to keep it out of the dashboard. Lists/objects use validated JSON controls in the admin screen; client content, layout, typography, palettes, media and navigation use native WordPress/Site Editor controls. Native Woo currency, country, checkout field policy and account registration remain authoritative; the dashboard links to their existing screens rather than competing with them.

Option cache invalidation is immediate. The `agency_client_settings_updated` action receives the module and changed keys for a selected full-page/CDN integration to purge. A selected external cache still needs real propagation/restore evidence.

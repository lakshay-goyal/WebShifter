# Diagnostics block

This block owns read-only operational visibility: a Tools screen, a
capability-gated REST report, a nonce-gated `debug.log` tail and four Site Health
tests. It requires `core` for settings, the manifest helper and REST helpers.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `admin_page` | boolean | `true` | Add Tools → Diagnostics |
| `system_info` | boolean | `true` | Show versions, theme, disk, cron, cache and block manifest |
| `log_tail` | boolean | `true` | Enable the debug.log tail section |
| `log_lines` | integer | `100` | Lines shown (10–1000) |
| `slow_hooks` | boolean | `false` | Profile approximate hook timings on the Diagnostics page |
| `health_checks` | boolean | `true` | Register the Site Health tests |

## Presets

- **default** — admin page, system information, log tail and Site Health tests
  enabled; hook profiling off.

## Integration points

- **Tools → Diagnostics** (`tools.php?page=agency-diagnostics`) requires
  `manage_options`.
- **REST** `GET /wp-json/agency/v1/diagnostics` requires `manage_options`. It
  returns the system information and health booleans. It does **not** return the
  debug-log contents.
- **Site Health** adds four direct tests:
  - `agency_https` — HTTPS is in use.
  - `agency_debug_mode` — `WP_DEBUG`/`WP_DEBUG_DISPLAY` are appropriate for the
    environment.
  - `agency_object_cache` — an external object cache is active.
  - `agency_cron` — WP-Cron is not disabled and the next event is not overdue.

## Operational notes

- System information includes PHP, WordPress and database versions, server
  software, environment type, active theme, memory limit, disk free/total,
  object-cache status, WP-Cron status and the generated block manifest.
- The debug log path is resolved from `WP_DEBUG_LOG`: `true` maps to
  `WP_CONTENT_DIR/debug.log`, a string is used as a path, and `false` disables the
  feature. The tail reads at most the final 256 KB and then the configured number
  of lines, so a huge log cannot exhaust memory.
- Revealing the log tail requires both `manage_options` and a valid nonce
  (`agency_diagnostics_log`). The link is only rendered inside wp-admin, and no
  diagnostics output is registered on the front end.
- Log lines are masked before display: common `password`, `secret`, `token`,
  `api_key`, `authorization` and `Bearer` patterns are replaced with
  `[redacted]`, and lines are capped at 1,000 characters.
- `slow_hooks` attaches an `all` listener only when the Diagnostics page itself
  is requested. It attributes the time between hook starts to the previous hook;
  nested callbacks can make this approximate, so treat it as a pointer rather
  than a profiler.
- Site Health descriptions are escaped. The REST payload contains no filesystem
  paths or log lines.

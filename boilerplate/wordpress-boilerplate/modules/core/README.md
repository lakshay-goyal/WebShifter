# Core block

The only mandatory block. It provides:

- generated runtime helpers (`agency_config()`, `agency_module_enabled()`, `agency_log()`, `agency_rate_limit()`);
- `GET /wp-json/agency/v1/health`;
- an optional authenticated manifest endpoint;
- a read-only **Tools → Agency Blocks** screen.

It does not create content, register post types or change front-end output.

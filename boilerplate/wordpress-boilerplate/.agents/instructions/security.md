# Agent instructions — security

- Every REST route needs a real `permission_callback`. Public routes must be
  read-only and non-sensitive.
- Nonces are CSRF protection, not authorisation; check capabilities as well.
- Sanitise input, validate schemas, escape output for its destination.
- Use `$wpdb->prepare()` with allow-listed identifiers for SQL.
- Store secrets in environment variables; never in `agency.config.json`.
- Mark secret settings `"sensitive": true` with an `env` name.
- Do not log tokens, passwords, full payment payloads or unnecessary personal data.
- Do not expose WooCommerce `/wc/v3` consumer keys to browsers or mobile apps.
- Agent/MCP abilities start read-only; writes need explicit capability and
  confirmation. No arbitrary SQL or meta access.
- Destructive operations need idempotency keys and audit records.

# Security baseline

This boilerplate follows the WordPress security model: validate input, check
capabilities, verify nonces where a session is involved, use official APIs and
escape output for its destination.

## Identity and access

- The `security` block can disable XML-RPC, version disclosure, file editing,
  user enumeration and pingbacks; it rate-limits login attempts by IP.
- REST routes declare real permission callbacks. Public routes are limited to
  non-sensitive read data such as `/health`.
- `core/modules` and `diagnostics` require `manage_options`.
- Application Passwords are recommended for machine access. Never share a human
  admin password with an integration.
- MCP agents should use a dedicated WordPress user with the minimum role, an
  Application Password, and read-only abilities first.

## Secrets

Secrets never belong in `agency.config.json`, block defaults or generated PHP.

Use environment variables, declared in a block's setting with `sensitive: true`
and `env`, for example:

```bash
AGENCY_CDN_API_TOKEN=...
AGENCY_EMAIL_PASSWORD=...
AGENCY_HEADLESS_REVALIDATE_SECRET=...
```

`agency sync` writes `.env.agency.example` with variable names and non-secret
defaults. It never writes tokens from the composition.

## Input and output

- Sanitise at the boundary (`sanitize_text_field`, `absint`, `rest_sanitize_boolean`,
  schema validation).
- Check capabilities before state changes.
- Escape at output (`esc_html`, `esc_attr`, `esc_url`, `wp_kses_post`).
- Use `$wpdb->prepare` for any SQL, with allow-listed identifiers.
- Forms use a honeypot, rate limiting, server-side validation and either a REST
  nonce or a signed page token.
- Redirect rules are exact by default; regex requires an explicit `regex:` prefix.

## Commerce

- Use WooCommerce CRUD APIs, not direct `wp_posts`/`postmeta` order writes.
- The `woocommerce` block declares HPOS compatibility.
- Never expose `/wc/v3` consumer keys in a browser or mobile bundle.
- Store API cart tokens are for shopper sessions, not privileged operations.
- Test checkout with the actual payment/checkout extension combination.

## Webhooks

`crm-webhooks` signs each request with HMAC-SHA256:

```text
signature = HMAC_SHA256(timestamp + "." + body, secret)
```

Verify on the receiver, reject stale timestamps, deduplicate by event id, and
never log the secret or full payload with personal data.

## Agent surfaces

- Abilities are typed and permission-checked.
- `allow_write` is off by default; writes are explicit and separate.
- MCP is defensive: it detects the official adapter rather than reimplementing it.
- No arbitrary SQL, arbitrary meta, secrets or user enumeration in abilities.
- Audit reads/writes, rate-limit, and require confirmation for purchase, refund,
  cancellation or address changes.

## Dependencies

- WordPress core and plugins come from Composer / WordPress.org, not copied code.
- Run `composer validate --strict`, Plugin Check and `php -l` in CI.
- Keep WordPress, PHP and WooCommerce on supported versions.
- Remove unused blocks; the smallest composition is the smallest attack surface.

## Operational checklist

- [ ] HTTPS enforced in production, HSTS configured after verification.
- [ ] `DISALLOW_FILE_EDIT` true; file modifications disabled unless required.
- [ ] Backups tested with a restore drill, not just scheduled.
- [ ] Least-privilege database user.
- [ ] Logs do not contain secrets or full payment data.
- [ ] Staging uses different salts, credentials and database.
- [ ] No shared WordPress installation for unrelated clients.

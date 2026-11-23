# Deployment runbook

## Artefact

The deployable WordPress artefact is:

```text
wordpress/site/
├── composer.json / composer.lock
├── config/
├── vendor/                     (installed in CI, not committed)
└── web/
    ├── app/
    │   ├── mu-plugins/agency-loader.php
    │   ├── mu-plugins/agency/  (generated)
    │   ├── themes/agency-block-theme
    │   ├── plugins/            (Composer/WordPress.org installs)
    │   └── uploads/            (persistent, not in the artefact)
    ├── .htaccess
    └── wp/                     (Composer-installed core, not committed)
```

Build steps:

```bash
bun run blocks:sync --config config/clients/<client>.json
cd wordpress/site
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
cd ../..
```

Then assemble `vendor/`, `web/wp/` and the generated loader into the release
artifact. Never ship `wordpress/site/.env`.

## Environment

Production `.env` (or host secret manager):

```dotenv
DB_NAME='...'
DB_USER='...'
DB_PASSWORD='...'
DB_HOST='...'

WP_ENV='production'
WP_HOME='https://www.client.test'
WP_SITEURL='https://www.client.test/wp'
WP_DEBUG='false'
WP_DEBUG_LOG='false'
DISALLOW_FILE_EDIT='true'
DISALLOW_FILE_MODS='true'

AUTH_KEY='...'
SECURE_AUTH_KEY='...'
LOGGED_IN_KEY='...'
NONCE_KEY='...'
AUTH_SALT='...'
SECURE_AUTH_SALT='...'
LOGGED_IN_SALT='...'
NONCE_SALT='...'

# Block secrets, read through agency_setting()/agency_env()
AGENCY_CDN_API_TOKEN='...'
AGENCY_EMAIL_PASSWORD='...'
AGENCY_HEADLESS_REVALIDATE_SECRET='...'
```

Use different salts, credentials and databases for every environment and client.
Rotate after any suspected exposure.

## Host shapes

| Shape | Use |
| --- | --- |
| Managed WordPress | Ordinary client sites; confirm PHP 8.3+, WP-CLI, object cache and deploy access |
| VPS/cloud + Docker | Agency-controlled portable deployments |
| WordPress VIP | Enterprise governance, high traffic, managed Node app support |
| Separate Next.js runtime | Only when the `headless` block is selected |
| Expo/EAS | Only when a native app is in scope |

The default is one WordPress runtime per client. Do not consolidate unrelated
clients into Multisite.

## Web server

Apache is provided by `infrastructure/docker/wordpress`. For Nginx, the
equivalent front-controller rule is:

```nginx
location / {
    try_files $uri $uri/ /index.php?$args;
}
```

Bedrock's document root is `web/`, with core in `web/wp/`. Set the `WP_SITEURL`
and `WP_HOME` values to match the public URL.

## Caching

- Cache public HTML/CDN aggressively; never cache cart, checkout, account or
  personalised responses.
- Use the `cdn` block to purge on publish. Verify cache tags or URLs per provider.
- Use object cache (Redis/Memcached) for options and transients when available.
- The `performance` block is not a page cache. Use the host or a dedicated cache
  layer for full-page caching.
- WordPress cron is request-triggered. For reliable jobs, disable default cron
  and run `wp cron event run --due-now` from a system timer.

```cron
*/5 * * * * cd /var/www/site && wp cron event run --due-now --path=web/wp
```

## Backups

The `backups` block is a policy declaration. Implement it with a real scheduler:

```bash
BACKUP_DIR=/var/backups/client ./infrastructure/scripts/backup.sh
```

Retain:

- database dumps (daily, encrypted, off-host);
- uploads;
- `.env` in the secret manager;
- `composer.lock` and the generated manifest per release.

Test a restore into a disposable environment at least quarterly.

## Release

1. Validate composition and lint PHP.
2. Run E2E against staging (cart/checkout/forms/login if applicable).
3. Tag the release.
4. Deploy code and generated blocks.
5. Run database migrations if any (Woo HPOS, custom tables).
6. Warm caches and run a smoke check:

```bash
curl -fsS https://www.client.test/wp-json/agency/v1/health
curl -fsS -o /dev/null -w '%{http_code}\n' https://www.client.test/
```

7. Watch error logs and key business metrics for 30 minutes.

## Rollback

- Keep the previous release artifact.
- Roll back code first; database migrations are the risky part.
- WooCommerce HPOS migrations and custom tables need an explicit reverse plan.
- Restore from backup only when code rollback is insufficient.

## Post-deploy

- [ ] Health endpoint 200.
- [ ] Admin login, editor and Site Editor work.
- [ ] Forms and email deliver.
- [ ] Consent and analytics behave.
- [ ] Checkout/payment tested with the live gateway in test mode.
- [ ] Webhooks receive a signed event.
- [ ] Search and redirects work.
- [ ] 404 page and sitemap.
- [ ] Backups scheduled and verified.
- [ ] Monitoring/alerts configured.

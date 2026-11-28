# Getting started

## Prerequisites

| Tool | Why | Check |
| --- | --- | --- |
| Docker Desktop | PHP 8.3, Apache, MariaDB, WP-CLI | `docker --version` |
| Node 22+ | CLI and workspace tooling | `node --version` |
| Bun 1.3+ | package manager and script runner | `bun --version` |
| Git | client repos and review | `git --version` |

PHP, Composer, WP-CLI and the database are provided by the containers. You do
not need them on the host.

## First run

```bash
bun install
bun run dev
```

`agency setup` invokes `infrastructure/scripts/setup-wordpress.sh`, which:

1. runs `bun run blocks:sync`;
2. builds `infrastructure/docker/wordpress/Dockerfile`;
3. runs `composer install` for the Bedrock application;
4. starts MariaDB and WordPress;
5. installs WordPress with `wp core install`;
6. activates `agency-block-theme`;
7. sets site options with `wp option update`;
8. installs WordPress.org plugins declared by enabled blocks;
9. safely seeds storefront pages and assigns native WooCommerce cart/checkout;
10. creates demo WooCommerce products only in an empty development store (opt out with `SEED_WOO=0`).

`bun run dev` performs the first setup as needed, starts the full Docker stack,
and watches module/config changes. `bun run dev --setup` reapplies setup.
See [the current workspace guide](../README.md) for galleries and commerce checks.

Open:

- Site: <http://localhost:8080>
- Admin: <http://localhost:8080/wp/wp-admin>
- Health: <http://localhost:8080/wp-json/agency/v1/health>
- Mailpit: <http://localhost:8025>

Local credentials default to `agencyadmin` / `local-development-password`.
Override before first run:

```bash
WP_ADMIN_USER=you \
WP_ADMIN_PASSWORD='a better password' \
WP_ADMIN_EMAIL=you@example.test \
WP_SITE_TITLE='Client name' \
./infrastructure/scripts/setup-wordpress.sh
```

## Verify

```bash
curl -fsS http://localhost:8080/wp-json/agency/v1/health
./infrastructure/scripts/wp core version
./infrastructure/scripts/wp theme list
./infrastructure/scripts/wp plugin list
./infrastructure/scripts/wp post list --post_type=page --fields=ID,post_title,post_name
```

Expected health payload:

```json
{
  "ok": true,
  "service": "wordpress",
  "generated_at": "2026-...",
  "time": "2026-...",
  "environment": "development"
}
```

## Everyday commands

```bash
# composition
bun run agency list
bun run agency show woocommerce
bun run agency plan --config config/clients/example-store.json
bun run agency sync --config config/clients/example-store.json
bun run agency enable cdn --config config/clients/example-store.json
bun run agency disable comments --config config/clients/example-store.json

# WordPress
./infrastructure/scripts/wp plugin list
./infrastructure/scripts/wp option get permalink_structure
bun run agency wp wc product list --user=1

# content
./infrastructure/scripts/wp post list --post_type=page --fields=ID,post_title
./infrastructure/scripts/wp post create --post_type=page --post_title='New page' --post_status=draft
```

## Selecting blocks

The baseline lives in `agency.config.json`. A client is a small file that
extends it:

```json
{
  "name": "acme",
  "extends": "../../agency.config.json",
  "include": ["woocommerce", "forms", "crm-webhooks"],
  "exclude": ["comments"],
  "presets": { "security": "strict" },
  "settings": {
    "forms": { "recipients": ["hello@acme.test"] }
  }
}
```

```bash
bun run agency plan --config config/clients/acme.json
bun run agency setup --config config/clients/acme.json
```

`setup --config` syncs that composition and then bootstraps WordPress from it.
Only the resolved blocks are copied into the generated loader. Disabled blocks
remain in the catalogue but are not shipped to that client.

To change the composition of an already-running site without reinstalling:

```bash
bun run agency sync --config config/clients/acme.json
./infrastructure/scripts/install-plugins.sh
```

## Standalone client repo

```bash
bun run agency scaffold \
  --config config/clients/example-store.json \
  --out ../clients/acme-store
```

The result is a complete repository with only the selected blocks, a resolved
`agency.config.json`, the theme, Docker/WP-CLI infrastructure, docs and tests.

## Agency Agents plugin

Clients set up the email, WhatsApp and Pinterest agents themselves in **Agency Agents → Setup** in their WordPress
admin; see [client-setup.md](client-setup.md). To build the installable plugin:

```bash
bun bin/agency.mjs package-agents --zip   # -> dist/agency-agents-<version>.zip
```

## Reset the local site

```bash
docker compose down -v          # destroys the local database volume
rm -f wordpress/site/.env
bun run agency setup
```

`down -v` is destructive. Never run it against a staging or production project.

## Troubleshooting

**REST health returns 404.** Check `wordpress/site/web/.htaccess` exists and Apache
`AllowOverride` is enabled. The URL is `/wp-json/...`, not `/wp/wp-json/...`.

**"Error establishing a database connection" during install.** Re-run setup with a
clean database volume. The loader skips service blocks while `WP_INSTALLING` is
true so installation does not touch missing tables.

**Composer download fails.** Check network access and the repositories in
`wordpress/site/composer.json` (`repo.wp-packages.org`, `wpackagist.org`).

**Theme changes do not appear.** The theme is bind-mounted from
`wordpress/themes/agency-block-theme`; clear the browser cache and check the
container logs with `docker compose logs wordpress`.

**A block is enabled but nothing happens.** Run `bun run agency sync` again, then
`./infrastructure/scripts/wp eval 'var_dump(agency_module_enabled("the-id"));'`.
Check the block README for plugin prerequisites.

**WooCommerce not installed.** Run
`./infrastructure/scripts/install-plugins.sh`; the plugin list is derived from
the generated manifest, not hard-coded.

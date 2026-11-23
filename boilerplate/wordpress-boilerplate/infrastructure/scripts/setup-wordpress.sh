#!/usr/bin/env bash
# One-command local WordPress bootstrap.
#
#   ./infrastructure/scripts/setup-wordpress.sh
#
# Re-runnable: existing sites, pages and options are updated rather than duplicated.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

# Allocates separate loopback ports for a generated client; values are not secrets.
runtime_env="$(node bin/runtime.mjs --allocate --shell)"
eval "$runtime_env"

ENV_FILE="wordpress/site/.env"
SITE_URL="${WP_HOME:-http://localhost:8080}"
SITE_TITLE="${WP_SITE_TITLE:-Atelier Store}"
ADMIN_USER="${WP_ADMIN_USER:-agencyadmin}"
ADMIN_PASSWORD="${WP_ADMIN_PASSWORD:-local-development-password}"
ADMIN_EMAIL="${WP_ADMIN_EMAIL:-dev@example.test}"
LOCALE="${WP_LOCALE:-en_US}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "→ creating $ENV_FILE"
  wp_home="$SITE_URL"
  cat > "$ENV_FILE" <<ENV
DB_NAME='wordpress'
DB_USER='wordpress'
DB_PASSWORD='wordpress'
DB_HOST='db'

WP_ENV='development'
WP_HOME='${wp_home}'
WP_SITEURL='${wp_home}/wp'
WP_DEBUG='true'
WP_DEBUG_LOG='true'
DISALLOW_FILE_EDIT='true'

AUTH_KEY='$(openssl rand -base64 48 | tr -d '\n')'
SECURE_AUTH_KEY='$(openssl rand -base64 48 | tr -d '\n')'
LOGGED_IN_KEY='$(openssl rand -base64 48 | tr -d '\n')'
NONCE_KEY='$(openssl rand -base64 48 | tr -d '\n')'
AUTH_SALT='$(openssl rand -base64 48 | tr -d '\n')'
SECURE_AUTH_SALT='$(openssl rand -base64 48 | tr -d '\n')'
LOGGED_IN_SALT='$(openssl rand -base64 48 | tr -d '\n')'
NONCE_SALT='$(openssl rand -base64 48 | tr -d '\n')'
ENV
fi

# Local mail goes through the Mailpit container. Production compositions use
# the email "production" preset and real SMTP credentials in the host secrets.
if grep -q "^WP_ENV='development'" "$ENV_FILE" 2>/dev/null; then
  if ! grep -q '^AGENCY_EMAIL_SMTP_ENABLED=' "$ENV_FILE"; then
    cat >> "$ENV_FILE" <<'ENV'

AGENCY_EMAIL_SMTP_ENABLED='true'
AGENCY_EMAIL_HOST='mailpit'
AGENCY_EMAIL_PORT='1025'
AGENCY_EMAIL_ENCRYPTION='none'
AGENCY_EMAIL_FROM_EMAIL='website@example.test'
ENV
  fi
fi

# Read the environment for the install URL.
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
SITE_URL="${WP_HOME:-$SITE_URL}"

echo "→ generating block loader"
if [[ -n "${AGENCY_CONFIG:-}" ]]; then
  bun run blocks:sync --config "$AGENCY_CONFIG"
else
  bun run blocks:sync
fi

SITE_TITLE="${WP_SITE_TITLE:-$(node -p "JSON.parse(require('fs').readFileSync('wordpress/site/agency.generated.json','utf8')).site.title")}"

echo "→ building PHP image"
docker compose build wordpress

echo "→ ensuring database"
docker compose up -d db

echo "→ installing Composer dependencies"
docker compose run --rm wordpress composer install --no-interaction --prefer-dist

echo "→ applying block Composer dependencies"
./infrastructure/scripts/apply-composer.sh

echo "→ starting WordPress and Mailpit"
docker compose up -d

echo "→ waiting for the database"
for _ in $(seq 1 60); do
  if docker compose exec -T db healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

WP="$ROOT/infrastructure/scripts/wp"

NEW_SITE=0
if ! "$WP" core is-installed >/dev/null 2>&1; then
  NEW_SITE=1
  echo "→ installing WordPress"
  "$WP" core install \
    --url="$SITE_URL" \
    --title="$SITE_TITLE" \
    --admin_user="$ADMIN_USER" \
    --admin_password="$ADMIN_PASSWORD" \
    --admin_email="$ADMIN_EMAIL" \
    --skip-email
else
  echo "→ WordPress already installed"
fi

if [[ "$LOCALE" != "en_US" ]]; then
  "$WP" language core install "$LOCALE" --activate >/dev/null 2>&1 || echo "  ! could not install language $LOCALE"
fi

echo "→ activating theme"
"$WP" theme activate agency-block-theme

if [[ "$NEW_SITE" == "1" ]]; then
echo "→ initializing native site options"
"$WP" option update blogname "$SITE_TITLE"
"$WP" option update blogdescription ""
"$WP" option update timezone_string "UTC"
"$WP" option update date_format "F j, Y"
"$WP" option update time_format "g:i a"
"$WP" option update start_of_week 1
"$WP" option update permalink_structure '/%postname%/'
"$WP" option update blog_public 0
"$WP" option update default_ping_status closed
"$WP" option update default_comment_status closed
else
  echo "→ preserving existing client-edited site options"
fi

echo "→ installing plugin dependencies"
./infrastructure/scripts/install-plugins.sh

echo "→ seeding content"
SEED_WOO="${SEED_WOO:-1}" ./infrastructure/scripts/seed-content.sh

echo "→ flushing rewrite rules"
"$WP" rewrite flush --hard >/dev/null 2>&1 || true

echo
echo "WordPress is ready."
echo "  Site:  $SITE_URL"
echo "  Admin: $SITE_URL/wp/wp-admin  ($ADMIN_USER / $ADMIN_PASSWORD)"
echo "  Mail:  http://127.0.0.1:${AGENCY_MAIL_PORT:-8025}"
echo
echo "Verify:"
echo "  curl -fsS $SITE_URL/wp-json/agency/v1/health"
echo "  ./infrastructure/scripts/wp plugin list"

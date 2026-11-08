#!/usr/bin/env bash
# Create the baseline pages, navigation and demo content with WP-CLI.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

WP="$ROOT/infrastructure/scripts/wp"
CONTENT="$ROOT/infrastructure/content"

create_page() {
  local slug="$1"
  local title="$2"
  local file="$3"
  local id

  id="$("$WP" post list --post_type=page --name="$slug" --field=ID --format=ids | head -n1)"
  if [[ -z "$id" ]]; then
    id="$(cat "$file" | "$WP" post create - \
      --post_type=page \
      --post_title="$title" \
      --post_name="$slug" \
      --post_status=publish \
      --porcelain)"
    echo "  + page: $title ($id)" >&2
  else
    cat "$file" | "$WP" post update "$id" - >/dev/null
    echo "  ~ page: $title ($id)" >&2
  fi

  printf '%s' "$id"
}

HOME_ID="$(create_page home "Home" "$CONTENT/pages/home.html")"
ABOUT_ID="$(create_page about "About" "$CONTENT/pages/about.html")"
CONTACT_ID="$(create_page contact "Contact" "$CONTENT/pages/contact.html")"
JOURNAL_ID="$(create_page journal "Journal" /dev/null)"
PRIVACY_ID="$(create_page privacy-policy "Privacy Policy" "$CONTENT/pages/privacy.html")"
ACCESSIBILITY_ID="$(create_page accessibility "Accessibility" "$CONTENT/pages/accessibility.html")"

"$WP" option update show_on_front page
"$WP" option update page_on_front "$HOME_ID"
"$WP" option update page_for_posts "$JOURNAL_ID"
"$WP" option update wp_page_for_privacy_policy "$PRIVACY_ID"

NAV_ID="$("$WP" post list --post_type=wp_navigation --field=ID --format=ids | head -n1)"
if [[ -z "$NAV_ID" ]]; then
  NAV_ID="$(cat "$CONTENT/navigation.html" | "$WP" post create - \
    --post_type=wp_navigation \
    --post_title="Primary" \
    --post_status=publish \
    --porcelain)"
  echo "  + navigation: Primary ($NAV_ID)" >&2
else
  cat "$CONTENT/navigation.html" | "$WP" post update "$NAV_ID" - >/dev/null
  echo "  ~ navigation: Primary ($NAV_ID)" >&2
fi

if [[ "$("$WP" post list --post_type=post --format=count)" == "0" ]]; then
  "$WP" post generate --count=3 --post_type=post --post_status=publish >/dev/null
  echo "  + three sample posts" >&2
fi

if [[ "${SEED_WOO:-0}" == "1" ]] && "$WP" plugin is-active woocommerce >/dev/null 2>&1; then
  if [[ "$("$WP" wc product list --user=1 --format=count 2>/dev/null || echo 0)" == "0" ]]; then
    "$WP" wc product create --name="Sample tote" --type=simple --regular_price=38 --description="A demo product created by the setup script." --user=1 >/dev/null || true
    "$WP" wc product create --name="Sample notebook" --type=simple --regular_price=18 --description="A second demo product." --user=1 >/dev/null || true
    echo "  + two demo WooCommerce products" >&2
  fi
fi

"$WP" rewrite flush --hard >/dev/null 2>&1 || "$WP" rewrite flush >/dev/null
echo "Content seed complete."

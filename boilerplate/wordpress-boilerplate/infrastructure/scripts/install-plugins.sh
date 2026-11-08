#!/usr/bin/env bash
# Install the WordPress plugins required by the selected service blocks.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

WP="$ROOT/infrastructure/scripts/wp"
MANIFEST="wordpress/site/agency.generated.json"

if [[ ! -f "$MANIFEST" ]]; then
  echo "No generated manifest. Run: bun run blocks:sync" >&2
  exit 1
fi

plugins=()
while IFS= read -r plugin; do
  [[ -n "$plugin" ]] && plugins+=("$plugin")
done < <(node -e 'const fs=require("fs");const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));for(const [p] of m.dependencies?.plugins||[]) console.log(p)' "$MANIFEST")

if ((${#plugins[@]} == 0)); then
  echo "No WordPress.org plugin dependencies in this composition."
else
  for plugin in "${plugins[@]}"; do
    echo "→ plugin: $plugin"
    if ! "$WP" plugin is-installed "$plugin" >/dev/null 2>&1; then
      if ! "$WP" plugin install "$plugin"; then
        echo "  ! could not install $plugin (check the slug or network). Continuing." >&2
        continue
      fi
    fi
    "$WP" plugin activate "$plugin" >/dev/null 2>&1 || true
  done
fi

# Standard plugin-type blocks are copied to web/app/plugins and must be activated.
while IFS= read -r plugin; do
  [[ -n "$plugin" ]] && "$WP" plugin activate "$plugin" >/dev/null 2>&1 || true
done < <(node -e 'const fs=require("fs");const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));for(const mod of m.modules||[]) if (mod.type==="plugin") console.log(mod.id)' "$MANIFEST")

if [[ "${INSTALL_DEV_PLUGINS:-0}" == "1" ]]; then
  for plugin in query-monitor wp-crontrol; do
    echo "→ dev plugin: $plugin"
    "$WP" plugin is-installed "$plugin" >/dev/null 2>&1 || "$WP" plugin install "$plugin" || true
    "$WP" plugin activate "$plugin" >/dev/null 2>&1 || true
  done
fi

echo "Plugin dependencies are applied."

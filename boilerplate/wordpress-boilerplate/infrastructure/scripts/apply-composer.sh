#!/usr/bin/env bash
# Apply Composer package dependencies declared by the selected blocks.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

MANIFEST="wordpress/site/agency.generated.json"
if [[ ! -f "$MANIFEST" ]]; then
  echo "No generated manifest. Run: bun run blocks:sync" >&2
  exit 1
fi

packages=()
while IFS= read -r package; do
  [[ -n "$package" ]] && packages+=("$package")
done < <(node -e 'const fs=require("fs");const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));for(const [p] of m.dependencies?.composer||[]) console.log(p)' "$MANIFEST")

if ((${#packages[@]} == 0)); then
  echo "No Composer dependencies in this composition."
  exit 0
fi

echo "→ composer require ${packages[*]}"
docker compose run --rm wordpress composer require --no-interaction --prefer-dist "${packages[@]}"

#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
docker compose exec -T -e SEED_WOO="${SEED_WOO:-1}" wordpress wp eval-file /workspace/infrastructure/scripts/seed-storefront.php --allow-root

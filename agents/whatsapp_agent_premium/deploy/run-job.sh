#!/bin/sh
# Run from an existing deployment. No schedules or services are installed here.
set -eu
: "${PREMIUM_ROOT:?Set PREMIUM_ROOT to the deployed project directory}"
cd "$PREMIUM_ROOT"
exec "$PREMIUM_ROOT/.venv/bin/whatsapp-premium" \
  --config "${PREMIUM_CONFIG:-config/production.json}" --tenant all "$@"

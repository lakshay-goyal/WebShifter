#!/bin/sh
set -eu
# This is an operator-controlled shell environment file, not an application upload.
set -a
. /etc/email-premium/environment
set +a
exec /srv/email-agent-premium/.venv/bin/email-premium \
  --config /etc/email-premium/config.json --tenant all "$@"

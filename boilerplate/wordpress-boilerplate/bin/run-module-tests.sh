#!/usr/bin/env bash
# Run every standalone module regression test: modules/*/tests/*-tests.php.
#
# Each test is plain PHP with no WordPress, database or network. It exits non-zero on failure.
# Usage (from anywhere):
#   bash bin/run-module-tests.sh                 # all modules
#   bash bin/run-module-tests.sh email-automation agency-agents   # only these modules
#   PHP_BIN="docker run --rm -v $PWD:/w -w /w php:8.3-cli php" bash bin/run-module-tests.sh
#
# PHP_BIN may be a multi-word command. Paths are passed relative to the repository root,
# so a container that mounts the root as its working directory works too.
#
# Skipped on purpose:
#   - helper files that are not *-tests.php (fixtures, stubs, serve-*.php, isolated-*-check.php);
#   - tests that need an isolated live WordPress site. They say so with the marker
#     "agency-test: requires-isolated-site" or with the guard messages listed in ISOLATED_MARKERS.
#     Run those by hand against a disposable site, as their header comments describe.
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 2
PHP_BIN="${PHP_BIN:-php}"
ISOLATED_MARKERS='agency-test: requires-isolated-site|Use the isolated local WhatsApp test site only|Disposable database required'

files=()
if [ "$#" -gt 0 ]; then
  for module in "$@"; do
    if [ ! -d "modules/$module" ]; then
      echo "Unknown module: $module" >&2
      exit 2
    fi
    for file in modules/"$module"/tests/*-tests.php; do
      [ -f "$file" ] && files+=("$file")
    done
  done
else
  for file in modules/*/tests/*-tests.php; do
    [ -f "$file" ] && files+=("$file")
  done
fi

if [ "${#files[@]}" -eq 0 ]; then
  echo "No module tests found (modules/*/tests/*-tests.php)." >&2
  exit 1
fi

passed=0
failed=0
skipped=0
failures=()
log="$(mktemp "${TMPDIR:-/tmp}/module-test.XXXXXX")"
trap 'rm -f "$log"' EXIT

for file in "${files[@]}"; do
  name="$(basename "$file")"
  case "$name" in
    *fixture* | *stub* | serve-*)
      echo "SKIP  $file (helper file)"
      skipped=$((skipped + 1))
      continue
      ;;
  esac
  if grep -Eq "$ISOLATED_MARKERS" "$file"; then
    echo "SKIP  $file (needs an isolated live WordPress site)"
    skipped=$((skipped + 1))
    continue
  fi
  # shellcheck disable=SC2086 # PHP_BIN may hold a command with arguments, e.g. docker run ... php
  if $PHP_BIN "$file" >"$log" 2>&1; then
    echo "PASS  $file"
    passed=$((passed + 1))
  else
    status=$?
    echo "FAIL  $file (exit $status)"
    tail -n 20 "$log" | sed 's/^/      /'
    failed=$((failed + 1))
    failures+=("$file")
  fi
done

echo
echo "Module tests: $passed passed, $failed failed, $skipped skipped."
if [ "$failed" -gt 0 ]; then
  printf 'Failed: %s\n' "${failures[@]}"
  exit 1
fi

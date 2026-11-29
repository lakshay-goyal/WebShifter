#!/usr/bin/env bash
# Phase smoke run (spec E10): the seo-audit engine steps with the harness provider and a recorded answer cache.
#
#   scripts/smoke_local.sh <client> [answers-dir]
#
# Writes only to a temporary output folder (SMOKE_OUT, default: a new mktemp dir), never into the client.
# answers-dir (or SMOKE_ANSWERS) is a recorded context/seo/answers/ folder; it is copied in so the run replays
# without a model. Asserts: exit 0, manifest status complete, no pending tasks, and a scorecard.json under runs/
# (set SMOKE_REQUIRE_SCORECARD=0 until the scorecard writer, spec E4, lands).
set -euo pipefail

client=${1:?usage: smoke_local.sh <client> [answers-dir]}
answers=${2:-${SMOKE_ANSWERS:-}}
out=${SMOKE_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/seo-smoke.XXXXXX")}
[ -d "$client" ] || { echo "not a directory: $client" >&2; exit 2; }
mkdir -p "$out/answers"
if [ -n "$answers" ]; then cp -R "$answers"/. "$out/answers/"; fi

before=$(git -C "$client" status --porcelain 2>/dev/null || true)
set +e
seo-agents local "$client" --llm harness --out "$out" --json > "$out/smoke-manifest.json"
code=$?
set -e
after=$(git -C "$client" status --porcelain 2>/dev/null || true)

fail() { echo "SMOKE FAILED: $*" >&2; echo "output: $out" >&2; exit 1; }
[ "$before" = "$after" ] || fail "the run changed the client working tree"
[ "$code" -eq 0 ] || fail "seo-agents local exited $code (3 = tasks pending: the answer cache is incomplete)"
python3 - "$out" "${SMOKE_REQUIRE_SCORECARD:-1}" <<'PY' || fail "assertions"
import json, sys
from pathlib import Path
out, need_card = Path(sys.argv[1]), sys.argv[2] == '1'
manifest = json.loads((out / 'manifest.json').read_text())
assert manifest.get('status') == 'complete', 'manifest status ' + str(manifest.get('status'))
assert not manifest.get('pending_tasks'), 'pending tasks: ' + str(manifest.get('pending_tasks'))
assert (out / 'report.md').is_file(), 'report.md missing'
cards = sorted(out.glob('runs/*/scorecard.json'))
if need_card:
    assert cards, 'no runs/<ts>/scorecard.json'
    card = json.loads(cards[-1].read_text())
    assert isinstance(card.get('outcome'), dict), 'scorecard has no outcome block'
print('smoke ok:', out, '(scorecard: ' + (str(cards[-1]) if cards else 'none') + ')')
PY

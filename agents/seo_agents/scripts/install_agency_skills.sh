#!/usr/bin/env bash
# Expose the agency copies of seo-audit and seo-fix (agents/seo_agents/skills/) to every runner, for any client path.
# Idempotent: an existing correct link is kept; any other existing path is left alone and reported.
#
#   agents/seo_agents/scripts/install_agency_skills.sh [--check]
set -euo pipefail

here=$(cd "$(dirname "$0")/.." && pwd)            # agents/seo_agents
agency=$(cd "$here/../.." && pwd)
check=${1:-}
status=0

link() {  # link <target-dir> <link-path>
  local target=$1 path=$2
  if [ -L "$path" ] && [ "$(readlink "$path")" = "$target" ]; then echo "ok      $path"; return; fi
  if [ -e "$path" ] || [ -L "$path" ]; then echo "skipped $path (exists; not replaced)"; status=1; return; fi
  if [ "$check" = "--check" ]; then echo "missing $path"; return; fi
  mkdir -p "$(dirname "$path")"
  ln -s "$target" "$path"
  echo "linked  $path -> $target"
}

for name in seo-audit seo-fix; do
  [ -f "$here/skills/$name/SKILL.md" ] || { echo "missing $here/skills/$name/SKILL.md" >&2; exit 2; }
  link "../../agents/seo_agents/skills/$name" "$agency/.claude/skills/$name"
  link "$here/skills/$name" "$HOME/.codex/skills/$name"
  link "$here/skills/$name" "$HOME/.config/opencode/skills/$name"
done
exit $status

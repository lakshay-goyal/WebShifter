"""`seo-agents fix <path>` / `python -m seo_agents.seo_fix <path>`."""

from __future__ import annotations

import argparse
import sys

from seo_agents.seo_fix.fix_run import FixRun, result_json


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog='seo-agents fix', description=(
        'Apply the approved changes in <path>/context/seo/report.json on a new seo/enhancement-* branch, run the '
        "client's checks and roll back only the changes that break them. Never commits or pushes."))
    parser.add_argument('path', help='client checkout (a git repository)')
    parser.add_argument('--only', default=None, help='comma-separated change ids to apply (treated as approved)')
    parser.add_argument('--allow-dirty', action='store_true', help='run on a dirty tree; dirty files are not touched')
    parser.add_argument('--dry-run', action='store_true', help=('no branch, no edits; only context/seo/ is written. Runs on a dirty tree, '
                              'reporting changes to dirty files as conflict: dirty-file'))
    parser.add_argument('--no-checks', action='store_true', help="skip the client's checks")
    parser.add_argument('--with-runtime', action='store_true', help='also run runtime checks (WordPress)')
    parser.add_argument('--report', default=None, help='report path (default <path>/context/seo/report.json)')
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    only = [s.strip() for s in args.only.split(',') if s.strip()] if args.only else None
    result = FixRun(args.path, report=args.report, only=only, allow_dirty=args.allow_dirty, dry_run=args.dry_run,
                    no_checks=args.no_checks, with_runtime=args.with_runtime).execute()
    if result.message:
        print(f'seo-fix: {result.message}', file=sys.stderr)
    print(result_json(result))
    return result.exit_code


if __name__ == '__main__':
    raise SystemExit(main())

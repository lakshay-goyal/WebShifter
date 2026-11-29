"""`seo-agents`: audit and fix SEO in a local Shopify Hydrogen or WordPress codebase; reports in <client>/context/seo/.

    seo-agents local <path> [--stages explore,keywords,onpage,evaluate] [--llm PROVIDER] [--out DIR] [--json]
                            [--site-url URL] [--render] [--build]
        run the pipeline on the checkout at <path> (read in place, never cloned); prints manifest.json
    seo-agents fix <path> [...]          apply approved changes on a new branch (seo_agents/seo_fix; never commits)
    seo-agents doctor [--json]           which model and keyword data providers are active, and what is missing
    seo-agents tasks list|check|prune <path>  harness provider: list tasks, validate answers, prune unused answers
    seo-agents verdict <change-id> accept|reject --reason TEXT [--root PATH]
                                         record the owner's decision on a proposed change (context/seo/feedback.jsonl)
    seo-agents lessons list|expire|restore [<id>] [--root PATH]   learned suppressions and prompt lessons
    seo-agents retro <path> [--proposal FILE] [--dry-run]
                                         propose an engine patch from feedback and test it in a scratch worktree
                                         (a gated seo-retro/* branch, or a logged failed patch; never merges or pushes)

Every subcommand loads the agent's own .env and ~/.config/seo-agents/.env first (never the client's .env).

Exit codes (shared/errors/exit_codes.py): 0 ok, 2 invalid input or failed precondition (one line on stderr, no
traceback), 3 model tasks pending for the host agent (harness provider), 4 partial fix (some fixes in conflict or
rolled back).
"""

from __future__ import annotations

import argparse
import contextlib
import getpass
import json
import os
import subprocess
import sys
from pathlib import Path

from seo_agents.seo_pipeline.seo_pipeline_state import ALL_STAGES, DEFAULT_STAGES
from seo_agents.shared.errors.error_reporting import exit_on_error
from seo_agents.shared.errors.exceptions import ConfigurationError, InvalidInputError
from seo_agents.shared.errors.exit_codes import EXIT_INVALID_INPUT, EXIT_OK
from seo_agents.utils.env_config import load_env_files

LLM_PROVIDER_CHOICES = ('harness', 'claude_cli', 'codex_cli', 'openrouter', 'none')
EXIT_PENDING_FALLBACK = 3
BUILD_NOTICE = "--build runs the client's own install/build scripts on this machine as {user}; no sandbox"
PROJECT_ROOT = Path(__file__).resolve().parents[2]
REQUIRES_PYTHON = (3, 14)
LOCK_CHECK_TIMEOUT = 30


def exit_pending():
    try:
        from seo_agents.shared.errors.exit_codes import EXIT_PENDING
    except ImportError:
        return EXIT_PENDING_FALLBACK
    return EXIT_PENDING


def parse_stages(text):
    """('explore', 'onpage') from 'explore,onpage' (pipeline order); None for no value. InvalidInputError for an
    unknown name."""
    if text is None:
        return None
    names = [name.strip().lower() for name in text.split(',') if name.strip()]
    unknown = [name for name in names if name not in ALL_STAGES]
    if unknown:
        raise InvalidInputError('unknown stage ' + ', '.join(repr(name) for name in unknown) + ' (choose from '
                                + ', '.join(ALL_STAGES) + ')')
    if not names:
        raise InvalidInputError('--stages is empty (choose from ' + ', '.join(ALL_STAGES) + ')')
    return tuple(name for name in ALL_STAGES if name in names)


def build_parser():
    parser = argparse.ArgumentParser(prog='seo-agents', description=__doc__.splitlines()[0].strip('`'))
    commands = parser.add_subparsers(dest='command', required=True, metavar='{local,fix,doctor,tasks,verdict,lessons,retro}')

    local = commands.add_parser('local', help='run the SEO pipeline on a local checkout')
    local.add_argument('path', help='the client folder (type . for the current folder)')
    local.add_argument('--site-url', help='deployed site to measure instead of building the repository')
    local.add_argument('--render', action='store_true', help='render pages with Playwright and run Lighthouse')
    local.add_argument('--build', action='store_true',
                       help="install and build the client on this machine (runs its own scripts; adds 'install')")
    local.add_argument('--stages', help='comma list from ' + ','.join(ALL_STAGES) + ' (default: '
                       + ','.join(DEFAULT_STAGES) + ')')
    local.add_argument('--llm', choices=LLM_PROVIDER_CHOICES, help='model provider (sets SEO_LLM_PROVIDER)')
    local.add_argument('--out', help='output folder (default: <path>/context/seo, or SEO_OUTPUT_DIR)')
    local.add_argument('--json', action='store_true', help='print only the manifest JSON')
    local.add_argument('--site-root', help='the site folder inside a monorepo (default: detected)')
    local.add_argument('--all-sites', action='store_true', help='explore every site of a monorepo, not only the primary')
    local.add_argument('--exclude', action='append', default=[], metavar='GLOB', help='extra paths to skip (repeatable)')
    local.add_argument('--include', action='append', default=[], metavar='GLOB',
                       help='paths to capture although ignored (repeatable)')
    local.add_argument('--no-gitignore', action='store_true', help='do not apply the .gitignore rules to the snapshot')
    local.add_argument('--local-preview', action='store_true',
                       help="measure the client's already-running local preview (sets SEO_LOCAL_PREVIEW)")
    local.add_argument('--start-preview', action='store_true',
                       help="with --local-preview: start the client's own preview if needed (runs its code)")

    fix = commands.add_parser('fix', help='apply approved changes on a new branch (never commits)')
    fix.add_argument('path', help='the client folder')
    fix.add_argument('rest', nargs=argparse.REMAINDER, help='options of seo_agents.seo_fix')

    doctor = commands.add_parser('doctor', help='show which providers are active and what is missing')
    doctor.add_argument('--json', action='store_true', help='print the table as JSON')

    tasks = commands.add_parser('tasks', help='harness provider task files: check or prune')
    tasks.add_argument('action', choices=('list', 'check', 'prune'))
    tasks.add_argument('path', help='the client folder or its context/seo folder')
    tasks.add_argument('rest', nargs=argparse.REMAINDER, help='options of the tasks helper')

    verdict = commands.add_parser('verdict', help="record the owner's decision on a change (context/seo/feedback.jsonl)")
    verdict.add_argument('change_id', nargs='?', help='a change id (chg_<12 hex>) from changes.json or fix-ledger.json')
    verdict.add_argument('decision', nargs='?', choices=('accept', 'reject'), help='accept or reject the change')
    verdict.add_argument('--reason', help='why (a reason of false_positive also turns the change into a benchmark case)')
    verdict.add_argument('--root', default='.', help='the client folder (default: the current folder)')
    verdict.add_argument('--out', help='the context/seo folder (default: <root>/context/seo, or SEO_OUTPUT_DIR)')
    verdict.add_argument('--from-fix-run', metavar='latest|FILE',
                         help='append one event per change of a fix run (latest = the newest fix-ledger run)')
    verdict.add_argument('--missed', action='store_true', help='report a defect the audit missed (with --check/--file)')
    verdict.add_argument('--check', help='with --missed: the check id that should have found it')
    verdict.add_argument('--file', help='with --missed: the file (relative to the client root)')
    verdict.add_argument('--line', type=int, help='with --missed: the line number')
    verdict.add_argument('--json', action='store_true', help='print the appended events as JSON')

    lessons = commands.add_parser('lessons', help='list, expire or restore learned lessons')
    lessons.add_argument('action', choices=('list', 'expire', 'restore'))
    lessons.add_argument('lesson_id', nargs='?', help='the lesson id (expire / restore)')
    lessons.add_argument('--root', default='.', help='the client folder (default: the current folder)')
    lessons.add_argument('--json', action='store_true', help='print the lessons as JSON')

    retro = commands.add_parser('retro', help='propose and gate an engine patch (seo-retro/* branch; never merges)')
    retro.add_argument('path', help='the client folder whose context/seo runs and feedback feed the retro')
    retro.add_argument('--out', help='the context/seo folder (default: <path>/context/seo, or SEO_OUTPUT_DIR)')
    retro.add_argument('--proposal', metavar='FILE',
                       help='a patch proposal JSON {target_metric, rationale, unified_diff, expected_delta} '
                            'to gate instead of asking the judge model')
    retro.add_argument('--dry-run', action='store_true', help='write the retro packet only; propose and gate nothing')
    retro.add_argument('--json', action='store_true', help='print the result as JSON')
    return parser


# ---------------------------------------------------------------- local
def run_local(args):
    load_env_files(search_cwd=False)
    from seo_agents.agent_observability.agent_run_observability import AgentRunObservability
    from seo_agents.seo_pipeline.run_manifest import write_run_manifest
    from seo_agents.seo_pipeline.seo_pipeline_orchestrator import SeoPipelineOrchestrator
    from seo_agents.shared.workflow_support.output_layout import output_root_for

    root = Path(args.path).expanduser()
    if not root.is_dir():
        raise InvalidInputError(str(args.path) + ' is not a directory')
    stages = parse_stages(args.stages) or DEFAULT_STAGES
    if args.build and 'install' not in stages:
        stages = ('install',) + stages
    if args.llm:
        os.environ['SEO_LLM_PROVIDER'] = args.llm
    out = output_root_for(root, args.out)
    os.environ['SEO_OUTPUT_DIR'] = str(out)            # the harness task store writes under the same root
    os.environ.setdefault('SEO_RUN_LOG_DIR', str(out / 'runs'))
    if args.local_preview or args.start_preview:
        os.environ['SEO_LOCAL_PREVIEW'] = '1'
    if args.start_preview:
        os.environ['SEO_START_PREVIEW'] = '1'
    if args.build:
        print(BUILD_NOTICE.format(user=getpass.getuser()), file=sys.stderr)
    from seo_agents.seo_pipeline.learning_loop_commands import reconcile_before_run
    reconcile_before_run(root, out)                   # infer accepted / edited / reverted for applied changes (E6)
    attributes = {'repo_path': str(root.resolve()), 'stages': list(stages)}
    # progress lines go to stderr, so stdout carries only the manifest JSON (the skill's one handle on the run)
    with contextlib.redirect_stdout(sys.stderr):
        with AgentRunObservability().observed_run('seo-agents local', phase='local', attributes=attributes):
            state = SeoPipelineOrchestrator().run(root, site_url=args.site_url, build=args.build, render=args.render,
                                                  stages=stages, output_root=str(out),
                                                  snapshot_options=snapshot_options_of(args))
        manifest = write_run_manifest(state, build_on_host=args.build)
    if not args.json:
        print('seo-agents local: ' + manifest['status'] + ', reports in ' + str(out), file=sys.stderr)
    print(json.dumps(manifest, indent=2))
    return exit_pending() if manifest['status'] == 'pending' else EXIT_OK


def snapshot_options_of(args):
    """RepositorySnapshotTool options from the local flags (only the ones given)."""
    options = {}
    if args.exclude:
        options['extra_excludes'] = tuple(args.exclude)
    if args.include:
        options['include'] = tuple(args.include)
    if args.no_gitignore:
        options['use_gitignore'] = False
    if args.site_root:
        options['site_root'] = args.site_root
    if args.all_sites:
        options['all_sites'] = True
    return options


# ---------------------------------------------------------------- fix
def run_fix(args):
    load_env_files(search_cwd=False)
    try:
        from seo_agents.seo_fix.__main__ import main as fix_main
    except ImportError as error:
        raise ConfigurationError('seo-agents fix is not available in this install (' + str(error) + ')') from error
    return fix_main([args.path, *args.rest])


# ---------------------------------------------------------------- doctor
def llm_row():
    """(active, note) of the model provider for the doctor table."""
    from seo_agents.seo_pipeline.harness_status import llm_status
    provider, ready, reason = llm_status()
    if provider == 'harness':
        return True, 'harness (no OPENROUTER_API_KEY needed; the host agent answers context/seo/tasks)'
    if provider == 'none':
        return False, 'none (SEO_LLM_PROVIDER=none: no model calls; deterministic checks only)'
    return ready, provider if ready else reason


def lock_status():
    """(ok, note) of agents/seo_agents/uv.lock: present, not older than pyproject.toml, `uv lock --check` passes."""
    lock, project = PROJECT_ROOT / 'uv.lock', PROJECT_ROOT / 'pyproject.toml'
    if not lock.is_file():
        return False, 'uv.lock is missing (run `uv lock`)'
    if project.is_file() and lock.stat().st_mtime < project.stat().st_mtime:
        stale = 'uv.lock is older than pyproject.toml'
    else:
        stale = ''
    try:
        result = subprocess.run(['uv', 'lock', '--check'], cwd=PROJECT_ROOT, capture_output=True, text=True,
                                timeout=LOCK_CHECK_TIMEOUT)
    except FileNotFoundError:
        return not stale, (stale or 'uv.lock present') + ' (uv is not on PATH; `uv lock --check` not run)'
    except subprocess.TimeoutExpired:
        return not stale, (stale or 'uv.lock present') + ' (`uv lock --check` timed out)'
    if result.returncode != 0:
        return False, 'uv.lock is stale: run `uv lock` (`uv run --frozen` refuses a stale lock)'
    return True, 'uv.lock is up to date' + (' (' + stale + ', but `uv lock --check` passes)' if stale else '')


def doctor_rows():
    from seo_agents.utils.provider_status import provider_status
    rows = [status.to_json() for status in provider_status(llm=llm_row())]
    python_ok = sys.version_info[:2] >= REQUIRES_PYTHON
    rows.append({'name': 'python', 'active': python_ok, 'missing': [],
                 'unlocks': sys.version.split()[0] + ' (requires-python >= '
                            + '.'.join(str(part) for part in REQUIRES_PYTHON) + ')'})
    lock_ok, lock_note = lock_status()
    rows.append({'name': 'lock', 'active': lock_ok, 'missing': [], 'unlocks': lock_note})
    return rows


def run_doctor(args):
    load_env_files(search_cwd=False)
    rows = doctor_rows()
    if args.json:
        print(json.dumps({'providers': rows}, indent=2))
        return EXIT_OK
    from seo_agents.utils.provider_status import ProviderStatus, status_table
    print(status_table([ProviderStatus(row['name'], row['active'], tuple(row['missing']), row['unlocks'])
                        for row in rows]))
    return EXIT_OK


# ---------------------------------------------------------------- tasks
def run_tasks(args):
    load_env_files(search_cwd=False)
    try:
        from seo_agents.external_service_clients.llm_providers.harness_tasks_cli import main as tasks_main
    except ImportError as error:
        raise ConfigurationError('seo-agents tasks is not available in this install (' + str(error) + ')') from error
    return tasks_main([args.action, args.path, *args.rest])


# ---------------------------------------------------------------- verdict / lessons / retro
def run_verdict(args):
    load_env_files(search_cwd=False)
    from seo_agents.seo_pipeline.learning_loop_commands import run_verdict as verdict_main
    return verdict_main(args)


def run_lessons(args):
    load_env_files(search_cwd=False)
    from seo_agents.seo_pipeline.learning_loop_commands import run_lessons as lessons_main
    return lessons_main(args)


def run_retro(args):
    load_env_files(search_cwd=False)
    from seo_agents.seo_pipeline.learning_loop_commands import run_retro as retro_main
    return retro_main(args)


HANDLERS = {'local': run_local, 'fix': run_fix, 'doctor': run_doctor, 'tasks': run_tasks,
            'verdict': run_verdict, 'lessons': run_lessons, 'retro': run_retro}


def main(argv=None):
    args = build_parser().parse_args(argv)
    with exit_on_error(ConfigurationError, InvalidInputError, code=EXIT_INVALID_INPUT):
        code = HANDLERS[args.command](args)
    return EXIT_OK if code is None else code


if __name__ == "__main__":
    raise SystemExit(main())

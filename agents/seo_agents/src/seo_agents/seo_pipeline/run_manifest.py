"""write_run_manifest(state): <out>/manifest.json (also printed on stdout by `seo-agents local`) and <out>/summary.md.

The manifest is the one machine-readable handle of a run: what ran, what was skipped or degraded, where the reports
are, and whether the harness model provider is waiting for the host agent (status 'pending', pending_tasks > 0).
Reports written in a pending round are provisional; read them only when status is 'complete'.
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

from seo_agents.seo_pipeline.harness_status import llm_status, pending_task_count, write_task_index
from seo_agents.seo_pipeline.seo_pipeline_state import ordered_stages_of
from seo_agents.shared.observability.agent_run_logger import get_agent_run_logger
from seo_agents.shared.report_summary import report_files, summary_markdown
from seo_agents.shared.workflow_support.output_layout import OutputLayout, output_root_for
from seo_agents.utils.provider_status import degraded_keyword_message, provider_status

STATUS_COMPLETE = 'complete'
STATUS_PENDING = 'pending'
PROVISIONAL_NOTE = 'pending round: reports are provisional until the tasks in tasks/ are answered and the run repeated'

logger = logging.getLogger(__name__)


def display_path(path, repo_path):
    """`path` relative to the client root when it is inside it (context/seo/...), else absolute."""
    if path is None:
        return None
    path = Path(path)
    try:
        return path.resolve().relative_to(Path(repo_path).resolve()).as_posix()
    except (ValueError, OSError):
        return str(path)


def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def keyword_outcome(state, layout, stage_status):
    """(stage status, keyword_metrics text) from the keyword summary.json."""
    if stage_status != 'ok':
        return stage_status, None
    summary = read_json(Path(state.keywords_dir or layout.keywords_dir) / 'summary.json')
    if isinstance(summary, dict) and summary.get('degraded'):
        reason = summary.get('metrics_unavailable_reason') or degraded_keyword_message(provider_status())
        return 'degraded', 'unavailable: ' + (reason or 'no keyword data provider is active (see `seo-agents doctor`)')
    if isinstance(summary, dict):
        providers = summary.get('providers_available') or []
        return 'ok', ('available: ' + ', '.join(providers)) if providers else None
    return 'ok', None


def stage_statuses(state):
    statuses = {}
    for name in ordered_stages_of(state):
        status = (state.stage_status or {}).get(name)
        statuses[name] = status if status is not None else 'not run'
    return statuses


def build_manifest(state, *, build_on_host=False):
    layout = OutputLayout(state.output_root or output_root_for(state.repo_path))
    pending = pending_task_count()
    stages = stage_statuses(state)
    keyword_metrics = None
    if 'keywords' in stages:
        stages['keywords'], keyword_metrics = keyword_outcome(state, layout, stages['keywords'])
    if keyword_metrics is None and 'keywords' in stages and stages['keywords'] in ('ok', 'degraded'):
        message = degraded_keyword_message(provider_status())
        keyword_metrics = ('unavailable: ' + message) if message else None
    provider, _ready, _reason = llm_status()
    run_dir = get_agent_run_logger().run_dir
    repo = state.repo_path
    manifest = {
        'status': STATUS_PENDING if pending else STATUS_COMPLETE,
        'repo_path': repo, 'commit': state.commit_sha, 'branch': state.branch, 'dirty': state.dirty,
        'stages': stages, 'llm_provider': provider, 'pending_tasks': pending,
        'keyword_metrics': keyword_metrics,
        'paths': {'root': display_path(layout.root, repo), 'report': display_path(layout.report_json_path, repo),
                  'report_md': display_path(layout.report_md_path, repo),
                  'onpage': display_path(layout.onpage_dir, repo),
                  'performance': display_path(layout.performance_dir / 'summary.md', repo),
                  'tasks': display_path(layout.tasks_dir, repo), 'summary': display_path(layout.summary_path, repo),
                  'run': display_path(run_dir, repo) if run_dir else None},
        'build_on_host': bool(build_on_host),
        'errors': list(state.errors),
    }
    if pending:
        manifest['note'] = PROVISIONAL_NOTE
    return manifest


def write_run_scorecard(state, manifest, layout):
    """<out>/runs/<run_id>/scorecard.json and its trend.csv row (spec E4). Never fails the run: an error is logged
    and recorded in manifest['errors']."""
    try:
        from seo_agents.agent_evaluation.scorecard.scorecard_builder import write_scorecard
        path = write_scorecard(layout.root, log_dir=get_agent_run_logger().run_dir, git_head=state.commit_sha,
                               stages=manifest.get('stages'))
        manifest['paths']['scorecard'] = display_path(path, state.repo_path)
    except Exception as error:  # noqa: BLE001 - the scorecard is a report, not a run step
        logger.warning('scorecard not written: %s', error)
        manifest['paths']['scorecard'] = None
        manifest['errors'].append('scorecard: ' + str(error))


def write_run_manifest(state, *, build_on_host=False):
    """Write <out>/manifest.json, <out>/summary.md and (harness provider) <out>/tasks/index.json; return the manifest."""
    manifest = build_manifest(state, build_on_host=build_on_host)
    layout = OutputLayout(state.output_root or output_root_for(state.repo_path))
    layout.root.mkdir(parents=True, exist_ok=True)
    write_task_index(layout.root, layout.tasks_dir)
    summary = summary_markdown(report_files(layout.root))
    layout.summary_path.write_text('# SEO run summary\n\n- status: ' + manifest['status'] + '\n- commit: '
                                   + str(manifest['commit']) + '\n' + (summary + '\n' if summary else ''),
                                   encoding='utf-8')
    write_run_scorecard(state, manifest, layout)
    temporary = layout.manifest_path.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    os.replace(temporary, layout.manifest_path)
    return manifest

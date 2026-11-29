"""ScorecardBuilder: one machine-readable `<out>/runs/<run_id>/scorecard.json` per run (spec E4).

The scorecard has three blocks, each read from the files the run wrote (never from check internals):

    outcome    the owner's requirements, measured:
                 images       onpage/pages/*.json  checks.image_format.data.refs (deduplicated by URL)
                 hardcoded    onpage/pages/*.json  checks.hardcoded.data (counts, prototype_catalog.active)
                 urls         onpage/pages/*.json  checks.url_structure.data.urls[].findings[].rule
                 links        site_model/pages/*.json links.{orphan_candidate, click_depth} (+ site_model/site.json)
                 performance  site_model/pages/*.json performance.<device> Lighthouse lab records (scores 0..1,
                              metric_runs) and performance/pages.json (which pages were measured)
                 content      onpage content_quality data, site_model head descriptions
    fix        fix-ledger.json (seo-agents fix) and FeedbackStore.acceptance_by_check()
    process    <run dir>/evaluation/evaluation_report.json run_summary, else the run log through RunSummaryBuilder;
               tasks/index.json and answers/ for the harness task loop

A block (or number) that the run's files cannot measure is null: the harness gate treats null as failed, because an
unmeasured requirement is not a passed one. Lighthouse deltas count only outside a noise band from `metric_runs`:
band = max(|median - min|, |max - median|); a delta is significant iff |after - before| > band_before + band_after.
"""

from __future__ import annotations

import json
import logging
import statistics
from datetime import datetime, timezone
from pathlib import Path

SCHEMA_VERSION = 1
SCORECARD_FILE_NAME = 'scorecard.json'
SCORE_METRICS = ('performance', 'seo')
LAB_METRICS = ('lcp_ms', 'cls', 'tbt_ms', 'fcp_ms', 'ttfb_ms')
DEVICES = ('mobile', 'desktop')
APPLIED = frozenset({'applied', 'already_applied'})
FAILED = frozenset({'conflict', 'failed', 'error'})
REVERTED = frozenset({'rolled_back', 'reverted'})
CRASHED_STAGE_STATUSES = frozenset({'error', 'failed'})
JUDGES = {'proposal_quality': 'onpage_proposal_quality_judge', 'faithfulness': 'model_output_faithfulness_judge'}

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------- small readers
def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def as_dict(value):
    return value if isinstance(value, dict) else {}


def as_list(value):
    return value if isinstance(value, list) else []


def unit_score(value):
    """A Lighthouse category score as 0..1 (the engine may hold 0..100)."""
    value = number(value)
    if value is None:
        return None
    return round(value / 100, 4) if value > 1 else value


def noise_band(runs):
    """max(|median - min|, |max - median|) of the numeric runs; None without runs."""
    values = [v for v in (number(r) for r in as_list(runs)) if v is not None]
    if not values:
        return None
    median = statistics.median(values)
    return round(max(abs(median - min(values)), abs(max(values) - median)), 4)


def delta_significant(before, after, band_before, band_after):
    """True iff |after - before| exceeds the sum of both noise bands (a missing band counts as 0)."""
    if number(before) is None or number(after) is None:
        return False
    return abs(after - before) > (band_before or 0) + (band_after or 0)


def ratio(part, whole):
    return round(part / whole, 4) if whole else None


# ---------------------------------------------------------------- the run's report files
class RunOutputs:
    """The report files of one output root (context/seo/), read once."""

    def __init__(self, seo_dir):
        self.root = Path(seo_dir)
        self.onpage_pages = [p for p in (read_json(f) for f in sorted((self.root / 'onpage' / 'pages').glob('*.json')))
                             if isinstance(p, dict)]
        self.model_pages = [p for p in (read_json(f) for f in sorted((self.root / 'site_model' / 'pages').glob('*.json')))
                            if isinstance(p, dict)]
        self.site_model = as_dict(read_json(self.root / 'site_model' / 'site.json'))
        self.performance = read_json(self.root / 'performance' / 'pages.json')

    def check_data(self, name, *, measured_only=True):
        """[(page, data)] of every onpage page whose result for check `name` ran (status not skipped/error)."""
        out = []
        for page in self.onpage_pages:
            result = as_dict(as_dict(page.get('checks')).get(name))
            if not result or (measured_only and result.get('status') in ('skipped', 'error', 'failed')):
                continue
            out.append((page, as_dict(result.get('data'))))
        return out


# ---------------------------------------------------------------- outcome blocks
def images_block(outputs):
    refs = {}
    for _page, data in outputs.check_data('image_format'):
        for ref in as_list(data.get('refs')):
            if isinstance(ref, dict) and ref.get('url'):
                refs.setdefault(ref['url'], ref)
    if not refs:
        return {'total': None, 'modern': None, 'modern_share': None, 'legacy': []}
    known = [r for r in refs.values() if isinstance(r.get('modern'), bool)]
    modern = sum(1 for r in known if r['modern'])
    legacy = [{'file': r.get('repo_file') or r['url'], 'url': r['url'], 'format': r.get('format'),
               'strategy': r.get('strategy')} for r in known if not r['modern']]
    return {'total': len(known), 'modern': modern, 'modern_share': round(modern / len(known), 4) if known else None,
            'legacy': legacy[:200]}


def hardcoded_block(outputs):
    owner = [data for _page, data in outputs.check_data('hardcoded') if isinstance(data.get('counts'), dict)]
    if not owner:
        return {'findings': None, 'critical': None, 'prototype_catalog_active': None, 'by_kind': {}}
    data = owner[0]
    counts = {k: v for k, v in data['counts'].items() if number(v) is not None}
    by_kind = {}
    for finding in as_list(data.get('findings')):
        kind = as_dict(finding).get('kind')
        if kind:
            by_kind[kind] = by_kind.get(kind, 0) + 1
    active = as_dict(data.get('prototype_catalog')).get('active')
    return {'findings': sum(counts.values()), 'critical': counts.get('critical', 0),
            'prototype_catalog_active': active if isinstance(active, bool) else None, 'by_kind': by_kind}


def urls_block(outputs):
    measured = outputs.check_data('url_structure')
    seen = set()
    by_rule = {}
    urls = 0
    for _page, data in measured:
        for row in as_list(data.get('urls')):
            row = as_dict(row)
            if row.get('url') in seen:
                continue
            seen.add(row.get('url'))
            urls += 1
            for finding in as_list(row.get('findings')):
                rule = as_dict(finding).get('rule') or 'unknown'
                by_rule[rule] = by_rule.get(rule, 0) + 1
    if not measured:
        return {'violations': None, 'urls_checked': None, 'by_rule': {}}
    return {'violations': sum(by_rule.values()), 'urls_checked': urls, 'by_rule': by_rule}


def links_block(outputs):
    rows = [as_dict(p.get('links')) for p in outputs.model_pages]
    depths = [d for d in (number(r.get('click_depth')) for r in rows) if d is not None]
    site_depth = as_dict(outputs.site_model.get('click_depth'))
    measured = bool(depths) or number(site_depth.get('max')) is not None
    proposed = [c for c in as_list(read_json(outputs.root / 'site-checks' / 'changes.json'))
                if as_dict(c).get('check') == 'internal_link_graph']
    if not measured:
        return {'orphans': None, 'max_click_depth': None, 'pages_depth_gt_3': None, 'links_proposed': len(proposed)}
    orphans = sum(1 for page, r in zip(outputs.model_pages, rows)
                  if r.get('orphan_candidate') is True and page.get('url') != '/')
    if not depths and isinstance(outputs.site_model.get('orphan_candidates'), list):
        orphans = sum(1 for url in outputs.site_model['orphan_candidates'] if url != '/')
    return {'orphans': orphans, 'max_click_depth': max(depths) if depths else site_depth.get('max'),
            'pages_depth_gt_3': sum(d > 3 for d in depths) if depths else site_depth.get('pages_deeper_than_3'),
            'links_proposed': len(proposed)}


def lab_record(page):
    """The page's Lighthouse lab record (mobile first), or {}."""
    perf = as_dict(page.get('performance'))
    for device in DEVICES:
        lab = as_dict(perf.get(device))
        if lab.get('status') in ('success', 'partial'):
            return lab
    return {}


def measurement(lab, row=None):
    """({metric: value}, {metric: noise band}) of one lab record; `row` is the performance/pages.json fallback."""
    scores, runs = as_dict(lab.get('scores')), as_dict(lab.get('metric_runs'))
    score_runs = as_dict(lab.get('score_runs'))
    row = as_dict(row)
    values, noise = {}, {}
    for metric in SCORE_METRICS:
        value = unit_score(scores.get(metric))
        if value is None:
            value = unit_score(row.get('perf_score' if metric == 'performance' else 'seo_score'))
        values[metric] = value
        band = noise_band([unit_score(v) for v in as_list(score_runs.get(metric) or runs.get(metric))])
        if band is not None:
            noise[metric] = band
    for metric in LAB_METRICS:
        value = number(as_dict(lab.get('metrics')).get(metric))
        values[metric] = value if value is not None else number(row.get(metric))
        band = noise_band(runs.get(metric))
        if band is not None:
            noise[metric] = band
    return values, noise


def performance_block(outputs, previous=None):
    rows = [as_dict(r) for r in as_list(as_dict(outputs.performance).get('rows'))]
    row_by_url = {}
    for r in rows:
        if r.get('url') and r.get('measured_by') == 'lighthouse':
            row_by_url.setdefault(r['url'], r)
    labs = {p['url']: lab_record(p) for p in outputs.model_pages if p.get('url')}
    labs = {url: lab for url, lab in labs.items() if lab}
    if rows:
        total = len({r.get('url') for r in rows if r.get('url')})
        measured_urls = set(row_by_url) | (set(labs) & {r.get('url') for r in rows})
    elif labs:
        total, measured_urls = len(outputs.model_pages), set(labs)
    else:
        return {'pages_total': None, 'pages_measured': None, 'runs_per_page': None, 'pages': []}
    earlier = {as_dict(p).get('url'): as_dict(p) for p in
               as_list(as_dict(as_dict(as_dict(previous).get('outcome')).get('performance')).get('pages'))}
    template_of = {p.get('url'): p.get('template') for p in outputs.model_pages}
    pages = []
    for url in sorted(measured_urls):
        now, noise = measurement(labs.get(url, {}), row_by_url.get(url))
        entry = {'url': url, 'template': template_of.get(url) or as_dict(row_by_url.get(url)).get('template')}
        old = earlier.get(url)
        if old and isinstance(old.get('after') or old.get('before'), dict):
            before = old.get('after') or old.get('before')
            band_before = as_dict(old.get('noise'))
            entry.update(before=before, after=now, noise=noise, noise_before=band_before,
                         significant=[m for m in now if delta_significant(before.get(m), now.get(m),
                                                                          band_before.get(m), noise.get(m))])
        else:
            entry.update(before=now, noise=noise, significant=[])
        pages.append(entry)
    runs = [number(lab.get('runs')) for lab in labs.values()]
    runs = [r for r in runs if r is not None]
    return {'pages_total': total, 'pages_measured': len(measured_urls), 'runs_per_page': max(runs) if runs else None,
            'pages': pages}


def content_block(outputs):
    quality = outputs.check_data('content_quality')
    thin = sum(1 for _page, d in quality if number(d.get('words')) is not None and number(d.get('threshold')) is not None
               and d['words'] < d['threshold']) if quality else None
    missing = None
    if outputs.model_pages:
        missing = 0
        for page in outputs.model_pages:
            description = as_dict(page.get('head')).get('description')
            text = as_dict(description).get('value') if isinstance(description, dict) else description
            missing += 0 if isinstance(text, str) and text.strip() else 1
    return {'thin_pages': thin, 'generic_titles': None, 'missing_meta_description': missing}


# ---------------------------------------------------------------- fix and process blocks
def acceptance_by_check(seo_dir):
    try:
        from seo_agents.agent_evaluation.feedback.feedback_store import FeedbackStore
        result = FeedbackStore(seo_dir).acceptance_by_check()
        return result if isinstance(result, dict) else {}
    except Exception:  # noqa: BLE001 - the feedback store is optional
        return {}


def fix_block(seo_dir):
    ledger = as_dict(read_json(Path(seo_dir) / 'fix-ledger.json'))
    entries = [as_dict(e) for e in as_dict(ledger.get('changes')).values()]
    selected = sum(1 for e in entries if e.get('status') != 'skipped')
    host = sum(1 for e in entries if e.get('status') in APPLIED and e.get('method') == 'host')
    engine = sum(1 for e in entries if e.get('status') in APPLIED and e.get('method') != 'host')
    reverted = sum(1 for e in entries if e.get('status') in REVERTED)
    failed = sum(1 for e in entries if e.get('status') in FAILED)
    rechecked = [e for e in entries if e.get('status') in APPLIED and isinstance(e.get('recheck_passed'), bool)]
    return {'selected': selected, 'applied_engine': engine, 'applied_host': host, 'failed': failed, 'reverted': reverted,
            'recheck_pass_rate': ratio(sum(e['recheck_passed'] for e in rechecked), len(rechecked)),
            'success_rate': ratio(engine + host - reverted, selected),
            'acceptance_by_check': acceptance_by_check(seo_dir)}


def evaluation_report(run_dir):
    return as_dict(read_json(Path(run_dir) / 'evaluation' / 'evaluation_report.json')) if run_dir else {}


def run_summary(run_dir, report):
    """The RunSummaryBuilder facts: from the evaluation report, else built from the run log; {} when neither exists."""
    if isinstance(report.get('run_summary'), dict):
        return report['run_summary']
    if not run_dir or not (Path(run_dir) / 'agent_run_log.jsonl').is_file():
        return {}
    try:
        from seo_agents.agent_evaluation.agent_run_record.agent_run_record_loader import AgentRunRecordLoader
        from seo_agents.agent_evaluation.evaluation_report_output.run_summary_builder import RunSummaryBuilder
        return RunSummaryBuilder().build(AgentRunRecordLoader().load(run_dir))
    except Exception as error:  # noqa: BLE001 - a damaged log leaves the process block null
        logger.warning('scorecard: run summary unavailable: %s', error)
        return {}


def task_counts(seo_dir):
    index = read_json(Path(seo_dir) / 'tasks' / 'index.json')
    answers = Path(seo_dir) / 'answers'
    return {'tasks_pending': number(as_dict(index).get('pending_tasks')) if index is not None else None,
            'tasks_answered': sum(1 for _ in answers.glob('*.json')) if answers.is_dir() else 0}


def process_block(seo_dir, run_dir, report, stages=None):
    summary = run_summary(run_dir, report)
    counts, usage = as_dict(summary.get('counts')), as_dict(summary.get('model_usage'))
    tool_calls = number(counts.get('tool_calls'))
    if stages is not None:
        crashes = sum(1 for status in stages.values() if status in CRASHED_STAGE_STATUSES)
    elif summary:
        crashes = len(as_list(summary.get('pipeline_errors')))
    else:
        crashes = None
    block = {'seconds': number(summary.get('wall_clock_seconds')), 'model_rounds': None,
             'model_calls': number(counts.get('model_calls')),
             'tokens': {'input': number(usage.get('input_tokens')), 'output': number(usage.get('output_tokens'))},
             'cost_usd': number(usage.get('cost_usd')),
             'tool_failure_rate': ratio(number(summary.get('tool_error_count')) or 0, tool_calls) if tool_calls else None,
             'crashes': crashes, 'tasks_abandoned': None}
    block.update(task_counts(seo_dir))
    return block


def result_score(report, name):
    for result in as_list(report.get('results')):
        result = as_dict(result)
        if result.get('name') == name or result.get('evaluator') == name:
            return number(result.get('score'))
    return None


# ---------------------------------------------------------------- the builder
def previous_scorecard(seo_dir, run_id):
    """The newest scorecard of an earlier run (run ids sort by time), or None."""
    runs = Path(seo_dir) / 'runs'
    cards = sorted(p for p in runs.glob('*/' + SCORECARD_FILE_NAME) if p.parent.name < str(run_id)) if runs.is_dir() else []
    return read_json(cards[-1]) if cards else None


def client_name(seo_dir):
    root = Path(seo_dir).resolve()
    return root.parent.parent.name if root.name == 'seo' and root.parent.name == 'context' else root.name


def engine_version():
    try:
        from importlib.metadata import version
        return version('seo-agents')
    except Exception:  # noqa: BLE001
        return None


class ScorecardBuilder:
    """`ScorecardBuilder(seo_dir).build(run_dir)` -> the scorecard dict; `.write(run_dir)` -> its path.

    seo_dir   the output root (context/seo/) holding the report files; default: run_dir/../..
    run_dir   <seo_dir>/runs/<run_id>/: where scorecard.json goes; its name is the run id
    log_dir   the run log folder (agent_run_log.jsonl, evaluation/) when it is elsewhere (SEO_RUN_LOG_DIR)
    """

    def __init__(self, seo_dir=None, *, log_dir=None, mode='audit', git_head=None, platform=None, stages=None):
        self.seo_dir = Path(seo_dir) if seo_dir else None
        self.log_dir = log_dir
        self.mode, self.git_head, self.platform, self.stages = mode, git_head, platform, stages

    def build(self, run_dir, previous=None):
        run_dir = Path(run_dir)
        run_id = run_dir.name
        seo_dir = self.seo_dir or run_dir.parent.parent  # <seo_dir>/runs/<run_id>
        if previous is None:
            previous = previous_scorecard(seo_dir, run_id)
        outputs = RunOutputs(seo_dir)
        log_dir = Path(self.log_dir) if self.log_dir else run_dir
        report = evaluation_report(log_dir)
        framework = self.platform or as_dict(outputs.site_model.get('framework')).get('primary')
        pages = len(outputs.model_pages) or len(outputs.onpage_pages) or None
        return {
            'schema_version': SCHEMA_VERSION, 'run_id': run_id, 'client': client_name(seo_dir),
            'platform': framework, 'engine_version': engine_version(), 'git_head': self.git_head, 'mode': self.mode,
            'generated_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'compare_to': as_dict(previous).get('run_id'), 'pages_audited': pages,
            'outcome': {'images': images_block(outputs), 'hardcoded': hardcoded_block(outputs),
                        'performance': performance_block(outputs, previous), 'links': links_block(outputs),
                        'urls': urls_block(outputs), 'content': content_block(outputs),
                        'proposal_constraint_pass_rate': result_score(report, 'onpage_proposal_constraints')},
            'fix': fix_block(seo_dir),
            'process': process_block(seo_dir, log_dir, report, self.stages),
            'quality': {key: result_score(report, name) for key, name in JUDGES.items()},
        }

    def write(self, run_dir, previous=None):
        run_dir = Path(run_dir)
        card = self.build(run_dir, previous)
        run_dir.mkdir(parents=True, exist_ok=True)
        path = run_dir / SCORECARD_FILE_NAME
        temporary = path.with_suffix('.json.tmp')
        temporary.write_text(json.dumps(card, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        temporary.replace(path)
        return path, card


def utc_run_id():
    return datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')


def write_scorecard(seo_dir, *, log_dir=None, run_id=None, mode='audit', git_head=None, platform=None, stages=None):
    """Write <seo_dir>/runs/<run id>/scorecard.json and append its trend.csv row; return the scorecard path.

    The run id is the run log folder's name (UTC-timestamp-prefixed, so runs sort by time), else `run_id`, else now."""
    from seo_agents.agent_evaluation.scorecard.trend_writer import append_trend_row
    seo_dir = Path(seo_dir)
    name = Path(log_dir).name if log_dir else (run_id or utc_run_id())
    builder = ScorecardBuilder(seo_dir, log_dir=log_dir, mode=mode, git_head=git_head, platform=platform, stages=stages)
    path, card = builder.write(seo_dir / 'runs' / name)
    append_trend_row(seo_dir, card)
    return path

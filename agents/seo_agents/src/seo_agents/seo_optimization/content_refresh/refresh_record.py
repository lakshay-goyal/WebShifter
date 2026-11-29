"""Content refresh records (C6 owner extension): one JSON per page at <output_root>/content/<page_id>.json, so the
agent runs as an ongoing content service and the next run knows which pages changed or went stale.

    content_hash(ctx)                            sha256 over the page's visible copy and head (title, description,
                                                 headings, section blocks, copy), whitespace-normalized
    build_refresh_record(ctx, plan, previous, *, run_date=None)
                                                 the record of this run; `previous` is last run's record (or None)
    read_refresh_record(out_root, page_id)       last run's record, or None
    write_content_refresh(out_root, state)       every page of a run -> content/<page_id>.json (+ content/index.json);
                                                 returns the written paths relative to out_root

Status, against last run's record:
    fresh    first audit, or the same copy audited within CONTENT_STALE_AFTER_DAYS
    changed  the copy or head differs from the last audited hash: re-plan the page
    stale    the same copy for more than CONTENT_STALE_AFTER_DAYS: refresh it even though nothing changed
`content_since` is the run date the current hash was first seen; `audited_at` is this run's date.
"""

from __future__ import annotations

from datetime import date
import hashlib
import json
from pathlib import Path

from seo_agents.seo_optimization.content_validation.content_policy import CONTENT_STALE_AFTER_DAYS

SCHEMA = 'seo-content-refresh-v1'
FOLDER = 'content'
NEXT_ACTION = {'fresh': 'none until the copy changes or the record goes stale',
               'changed': 're-plan the page: its copy or head changed since the last audit',
               'stale': f'refresh the copy: unchanged for more than {CONTENT_STALE_AFTER_DAYS} days'}


def normalized(text):
    return ' '.join(str(text).split()) if text is not None else ''


def visible_copy(ctx):
    """The page's head and visible copy, in a stable shape (what content_hash hashes)."""
    sections = [{'heading': normalized(s.get('heading')),
                 'blocks': [normalized(b.get('text')) for b in s.get('blocks') or [] if isinstance(b, dict)]}
                for s in ctx.get('sections') or [] if isinstance(s, dict)]
    copy = ctx.get('copy')
    return {'title': normalized(ctx.get('title')), 'description': normalized(ctx.get('description')),
            'headings': [normalized(h.get('text') if isinstance(h, dict) else h) for h in ctx.get('headings') or []],
            'sections': sections, 'copy': [normalized(c) for c in copy] if isinstance(copy, list) else normalized(copy)}


def content_hash(ctx):
    return 'sha256:' + hashlib.sha256(json.dumps(visible_copy(ctx), sort_keys=True).encode()).hexdigest()


def days_between(earlier, later):
    try:
        return (date.fromisoformat(str(later)[:10]) - date.fromisoformat(str(earlier)[:10])).days
    except ValueError:
        return 0


def intent_summary(plan):
    """The page plan's intent block, shortened for the record (None without a finished plan)."""
    block = (plan or {}).get('intent')
    if not isinstance(block, dict):
        return None
    return {'primary_intent': block.get('primary_intent'), 'query_source': block.get('query_source'),
            'degraded': block.get('degraded'), 'target_queries': [q['query'] for q in block.get('target_queries') or []][:5],
            'open_questions': [q['question'] for q in block.get('questions') or [] if not q.get('answered_by')],
            'content_gaps': [g['gap'] for g in block.get('content_gaps') or []][:8]}


def refresh_status(current_hash, previous, run_date):
    """(status, content_since) for this run (see the module docstring)."""
    if not previous or not previous.get('content_hash'):
        return 'fresh', run_date
    if previous['content_hash'] != current_hash:
        return 'changed', run_date
    since = previous.get('content_since') or previous.get('audited_at') or run_date
    return ('stale' if days_between(since, run_date) > CONTENT_STALE_AFTER_DAYS else 'fresh'), since


def build_refresh_record(ctx, plan, previous, *, run_date=None):
    run_date = str(run_date or ctx.get('run_date') or date.today().isoformat())[:10]
    current = content_hash(ctx)
    status, since = refresh_status(current, previous, run_date)
    return {'schema': SCHEMA, 'page_id': ctx.get('page_id'), 'url': ctx.get('url'), 'content_hash': current,
            'audited_at': run_date, 'content_since': since, 'age_days': days_between(since, run_date),
            'stale_after_days': CONTENT_STALE_AFTER_DAYS, 'status': status,
            'previous': {'content_hash': previous.get('content_hash'), 'audited_at': previous.get('audited_at'),
                         'status': previous.get('status')} if previous else None,
            'intent': intent_summary(plan), 'next_action': NEXT_ACTION[status]}


def record_path(out_root, page_id):
    return Path(out_root) / FOLDER / f'{page_id}.json'


def read_refresh_record(out_root, page_id):
    try:
        record = json.loads(record_path(out_root, page_id).read_text())
    except (OSError, ValueError):
        return None
    return record if isinstance(record, dict) and record.get('schema') == SCHEMA else None


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')


def write_content_refresh(out_root, state):
    """content/<page_id>.json for every page in state['contexts'] and content/index.json (page id -> status)."""
    results = state.get('results') or {}
    written, index = [], {}
    for page_id, ctx in (state.get('contexts') or {}).items():
        plan = (((results.get(page_id) or {}).get('page_plan') or {}).get('data')) or None
        record = build_refresh_record(ctx, plan, read_refresh_record(out_root, page_id), run_date=state.get('run_date'))
        write_json(record_path(out_root, page_id), record)
        written.append(f'{FOLDER}/{page_id}.json')
        index[page_id] = {'url': record['url'], 'status': record['status'], 'audited_at': record['audited_at']}
    if written:
        counts = {s: sum(1 for row in index.values() if row['status'] == s) for s in NEXT_ACTION}
        write_json(Path(out_root) / FOLDER / 'index.json', {'schema': SCHEMA, 'run_date': state.get('run_date'),
                                                            'counts': counts, 'pages': index})
        written.append(f'{FOLDER}/index.json')
    return written

"""The site-level stage of `seo-agents local` and the one approved-change list the run hands to `seo-agents fix`.

    snapshot_previous_pages(out_root)              before explore rewrites site_model/: keep the last complete run's pages
    run_site_level_stage(repo_root, out_root)      run_site_level_checks() on the site model (never raises: returns a
                                                   summary with 'error' instead, so a client without a build, a
                                                   lighthouserc or keyword data never fails the run)
    merge_change_lists(out_root, provisional=)    <root>/changes.json + report.json = on-page changes (seo_optimization)
                                                   + site-checks/changes.json, de-duplicated by id, sorted by
                                                   (severity, requirement, file); rewrites report.md
    write_report_markdown(out_root, records)       <root>/report.md: the human-readable summary of the run

The merge is idempotent: report.json records which ids came from site-checks (`merged_from.site_checks`), so a
second merge (after onpage, or on the next round) first drops those and adds the current site-level list.
Nothing here writes into client source.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

CHANGES_SCHEMA = 'seo-changes/2.0'
PREVIOUS_PAGES = Path('site-checks') / 'previous-pages.json'
SITE_CHANGES = Path('site-checks') / 'changes.json'
SEVERITY_RANK = {'critical': 0, 'major': 1, 'minor': 2, 'info': 3}
TOP_CHANGES = 15


def _read(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def _write_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    os.replace(temporary, path)


def _model_pages(out_root):
    """(pages list, site dict) from <root>/site_model/ (index.json + pages/*.json); ([], {}) when missing."""
    model_dir = Path(out_root) / 'site_model'
    index = _read(model_dir / 'index.json')
    if not isinstance(index, dict):
        return [], {}
    pages = []
    for row in index.get('pages') or []:
        if not isinstance(row, dict) or not row.get('id'):
            continue
        page = _read(model_dir / (row.get('file') or ('pages/' + row['id'] + '.json')))
        if isinstance(page, dict):
            pages.append({'id': row['id'], **{k: v for k, v in row.items() if k != 'file'}, **page})
    site = _read(model_dir / 'site.json')
    return pages, site if isinstance(site, dict) else {}


def snapshot_previous_pages(out_root):
    """Keep the pages of the last COMPLETE run (manifest status 'complete') for the lifecycle check.

    A pending harness round is the same run repeated, so it never replaces the snapshot. Returns the path or None."""
    out_root = Path(out_root)
    manifest = _read(out_root / 'manifest.json')
    if not isinstance(manifest, dict) or manifest.get('status') != 'complete':
        return None
    pages, _site = _model_pages(out_root)
    if not pages:
        return None
    run_at = datetime.fromtimestamp((out_root / 'manifest.json').stat().st_mtime, timezone.utc)
    path = out_root / PREVIOUS_PAGES
    _write_json(path, {'run_at': run_at.isoformat(timespec='seconds'), 'commit': manifest.get('commit'), 'pages': pages})
    return path


def _keyword_plan(out_root, pages):
    """keywords/keyword_map.json re-keyed by page url (the link planner's anchor book looks pages up by url)."""
    data = _read(Path(out_root) / 'keywords' / 'keyword_map.json')
    by_id = (data or {}).get('pages') if isinstance(data, dict) else None
    if not isinstance(by_id, dict):
        return None
    url_of = {p['id']: p.get('url') for p in pages if p.get('url')}
    return {'pages': {url_of[pid]: entry for pid, entry in by_id.items() if pid in url_of}}


def run_site_level_stage(repo_root, out_root):
    """run_site_level_checks() on this run's site model; a summary dict, with 'error' when it could not run."""
    try:
        from seo_agents.seo_reporting.site_level_checks import run_site_level_checks
        pages, site = _model_pages(out_root)
        if not pages:
            return {'skipped': 'no site model pages', 'changes': 0}
        previous = _read(Path(out_root) / PREVIOUS_PAGES) or {}
        return run_site_level_checks(repo_root, pages, Path(out_root), site=site,
                                     previous_pages=previous.get('pages') or None,
                                     keyword_plan=_keyword_plan(out_root, pages),
                                     previous_run_at=previous.get('run_at'))
    except Exception as error:  # noqa: BLE001 - site-level checks are best effort; the run continues
        from seo_agents.shared.errors.error_reporting import labelled_error
        return {'error': labelled_error('site-level checks', error, 280), 'changes': 0}


def _sort_key(record):
    return (SEVERITY_RANK.get(record.get('severity'), 9), str(record.get('requirement') or ''),
            str((record.get('code') or {}).get('file') or ''), str(record.get('id')))


def _counts(records):
    counts = {}
    for key in ('severity', 'requirement', 'applier', 'status'):
        bucket = counts.setdefault(key, {})
        for record in records:
            value = record.get(key)
            bucket[value] = bucket.get(value, 0) + 1
    return counts


def merge_change_lists(out_root, *, provisional=False):
    """Rewrite <root>/changes.json and report.json with the on-page and site-level changes; returns the merged list."""
    out_root = Path(out_root)
    report = _read(out_root / 'report.json')
    report = report if isinstance(report, dict) and isinstance(report.get('changes'), list) else {}
    if report:
        onpage = report['changes']
    else:
        flat = _read(out_root / 'changes.json')
        onpage = flat if isinstance(flat, list) else []
    previous_site_ids = set((report.get('merged_from') or {}).get('site_checks') or [])
    onpage = [c for c in onpage if isinstance(c, dict) and c.get('id') not in previous_site_ids]
    site_data = _read(out_root / SITE_CHANGES)
    site = (site_data or {}).get('changes') if isinstance(site_data, dict) else site_data
    records, seen, added = [], set(), []
    for change in onpage:
        if change.get('id') and change['id'] not in seen:
            seen.add(change['id'])
            records.append(change)
    for change in site if isinstance(site, list) else []:
        if isinstance(change, dict) and change.get('id') and change['id'] not in seen:
            seen.add(change['id'])
            records.append(change)
            added.append(change['id'])
    records.sort(key=_sort_key)
    _write_json(out_root / 'changes.json', records)
    _write_json(out_root / 'report.json', {
        'schema': report.get('schema') or CHANGES_SCHEMA,
        'generated_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'run_date': report.get('run_date'), 'counts': _counts(records), 'changes': records,
        'unlocated': report.get('unlocated') or [],
        'merged_from': {'onpage': len(records) - len(added), 'site_checks': added}})
    write_report_markdown(out_root, records, provisional=provisional)
    return records


# ---------------------------------------------------------------- report.md
def _content_rows(out_root):
    """(page id, url, reason) for content pages that are stale/changed or have no (or a degraded) intent block."""
    content = Path(out_root) / 'content'
    index = _read(content / 'index.json')
    rows = []
    for page_id, row in ((index or {}).get('pages') or {}).items():
        record = _read(content / (page_id + '.json')) or {}
        reasons = []
        if row.get('status') in ('stale', 'changed'):
            reasons.append(row['status'] + ': ' + str(record.get('next_action') or ''))
        intent = record.get('intent')
        if not intent:
            reasons.append('no intent block (page plan not finished)')
        elif intent.get('degraded'):
            reasons.append('intent from model hypotheses only (no keyword data)')
        if reasons:
            rows.append((page_id, row.get('url'), '; '.join(reasons)))
    return rows


def _keyword_note(out_root):
    summary = _read(Path(out_root) / 'keywords' / 'summary.json')
    if isinstance(summary, dict) and summary.get('degraded'):
        return ('Keyword research ran in degraded mode: ' + str(summary.get('metrics_unavailable_reason')
                or 'no keyword data provider is active (see `seo-agents doctor`)') + '.')
    return None


def write_report_markdown(out_root, records, *, provisional=False):
    """<root>/report.md: top changes, content pages to refresh, performance link, admin migrations, degraded note."""
    out_root = Path(out_root)
    lines = ['# SEO report', '', f'{len(records)} change(s) in `changes.json` (apply approved ones with '
             '`seo-agents fix <client>`; preview with `--dry-run`).', '']
    note = _keyword_note(out_root)
    if provisional:
        lines += ['> Provisional: the last round left model tasks pending in `tasks/`.', '']
    if note:
        lines += ['> ' + note, '']
    lines += ['## Top changes (by severity, then requirement)', '']
    if records:
        lines += ['| severity | requirement | id | applier | file / field | rationale |', '|---|---|---|---|---|---|']
        for record in records[:TOP_CHANGES]:
            where = (record.get('code') or {}).get('file') or record.get('field') or ''
            rationale = ' '.join(str(record.get('rationale') or '').split())[:140].replace('|', '/')
            lines.append(f"| {record.get('severity')} | {record.get('requirement')} | `{record.get('id')}` | "
                         f"{record.get('applier')} | {where} | {rationale} |")
        if len(records) > TOP_CHANGES:
            lines.append(f'\n{len(records) - TOP_CHANGES} more in `changes.json`.')
    else:
        lines.append('No changes proposed.')
    lines += ['', '## Content pages to refresh or plan', '']
    rows = _content_rows(out_root)
    lines += [f'- `{pid}` {url or ""}: {reason}' for pid, url, reason in rows] if rows else \
        ['None (or the on-page stage has not run yet: see `content/index.json`).']
    lines += ['', '## Performance', '']
    lines.append('See `performance/summary.md` (per-page table in `performance/pages.csv`).'
                 if (out_root / 'performance' / 'summary.md').is_file() else 'Not measured in this run.')
    migrations = [r for r in records if r.get('applier') == 'admin_migration']
    lines += ['', '## Admin migrations (never executed by the agent)', '']
    if migrations:
        lines += [f"- `{r.get('id')}` {r.get('severity')}: {(r.get('admin') or {}).get('resource') or r.get('field')}"
                  for r in migrations[:TOP_CHANGES]]
        if len(migrations) > TOP_CHANGES:
            lines.append(f'- ... {len(migrations) - TOP_CHANGES} more')
    else:
        lines.append('None.')
    scripts = sorted(p.relative_to(out_root).as_posix() for p in (out_root / 'admin-migration').rglob('*')
                     if p.is_file()) if (out_root / 'admin-migration').is_dir() else []
    if scripts:
        lines += ['', 'Files to review and run by hand: ' + ', '.join(f'`{s}`' for s in scripts)]
    (out_root / 'report.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return out_root / 'report.md'

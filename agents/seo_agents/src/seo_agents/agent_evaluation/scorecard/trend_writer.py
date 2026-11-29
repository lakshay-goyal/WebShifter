"""append_trend_row(seo_dir, card): `<seo_dir>/trend.csv`, one row per scorecard (append-only, header written once)."""

from __future__ import annotations

import csv
import io
import statistics
from pathlib import Path

TREND_FILE_NAME = 'trend.csv'
TREND_COLUMNS = ('run_id', 'mode', 'git_head', 'pages', 'modern_share', 'hardcoded', 'prototype_active', 'perf_median',
                 'seo_median', 'pages_measured_share', 'orphans', 'max_depth', 'url_violations', 'fix_success_rate',
                 'acceptance_rate', 'seconds', 'model_rounds', 'tokens_in', 'tokens_out', 'crashes')


def _block(value):
    return value if isinstance(value, dict) else {}


def _median_score(pages, metric):
    values = []
    for page in pages if isinstance(pages, list) else []:
        page = _block(page)
        value = _block(page.get('after')).get(metric)
        if value is None:
            value = _block(page.get('before')).get(metric)
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            values.append(value)
    return round(statistics.median(values), 4) if values else None


def _acceptance_rate(by_check):
    """Pooled acceptance over every check: accepted / (accepted + edited + rejected + reverted)."""
    accepted = total = 0
    for row in _block(by_check).values():
        row = _block(row)
        counts = [row.get(k) if isinstance(row.get(k), int) else 0 for k in ('accepted', 'edited', 'rejected', 'reverted')]
        accepted += counts[0]
        total += sum(counts)
    return round(accepted / total, 4) if total else None


def trend_row(card):
    outcome, fix, process = _block(card.get('outcome')), _block(card.get('fix')), _block(card.get('process'))
    images, hardcoded = _block(outcome.get('images')), _block(outcome.get('hardcoded'))
    perf, links, urls = _block(outcome.get('performance')), _block(outcome.get('links')), _block(outcome.get('urls'))
    tokens = _block(process.get('tokens'))
    total, measured = perf.get('pages_total'), perf.get('pages_measured')
    return {'run_id': card.get('run_id'), 'mode': card.get('mode'), 'git_head': card.get('git_head'),
            'pages': card.get('pages_audited'), 'modern_share': images.get('modern_share'),
            'hardcoded': hardcoded.get('findings'), 'prototype_active': hardcoded.get('prototype_catalog_active'),
            'perf_median': _median_score(perf.get('pages'), 'performance'),
            'seo_median': _median_score(perf.get('pages'), 'seo'),
            'pages_measured_share': round(measured / total, 4) if total and isinstance(measured, (int, float)) else None,
            'orphans': links.get('orphans'), 'max_depth': links.get('max_click_depth'),
            'url_violations': urls.get('violations'), 'fix_success_rate': fix.get('success_rate'),
            'acceptance_rate': _acceptance_rate(fix.get('acceptance_by_check')), 'seconds': process.get('seconds'),
            'model_rounds': process.get('model_rounds'), 'tokens_in': tokens.get('input'),
            'tokens_out': tokens.get('output'), 'crashes': process.get('crashes')}


def append_trend_row(seo_dir, card):
    """Append one row for `card` to <seo_dir>/trend.csv (writing the header first when the file is new); return the path."""
    path = Path(seo_dir) / TREND_FILE_NAME
    path.parent.mkdir(parents=True, exist_ok=True)
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=TREND_COLUMNS, lineterminator='\n')
    new = not path.is_file() or path.stat().st_size == 0
    if new:
        writer.writeheader()
    writer.writerow({k: '' if v is None else v for k, v in trend_row(card).items()})
    with path.open('a', encoding='utf-8', newline='') as handle:
        handle.write(buffer.getvalue())
    return path

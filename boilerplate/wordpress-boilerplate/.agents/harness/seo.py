#!/usr/bin/env python3
"""SEO gate for the harness `seo` stage (stdlib only).

`validate(root)` reads the newest `context/seo/runs/<ts>/scorecard.json` written by `seo-agents local`
(the seo-audit skill) and compares its `outcome` block with `context/seo/thresholds.json`, falling back to
DEFAULTS (copy `templates/seo-thresholds.example.json` to override). A metric the scorecard does not report
fails the gate: an unmeasured requirement is not a passed one.

    python3 .agents/harness/cli.py validate-seo [--thresholds PATH]
"""
import json
import time
from pathlib import Path

SEO_DIR = 'context/seo'
THRESHOLDS = SEO_DIR + '/thresholds.json'
DEFAULTS = {'modern_image_share_min': 1.0, 'hardcoded_findings_max': 0,
            'prototype_catalog_active': False, 'url_violations_max': 0,
            'orphans_max': 0, 'max_click_depth': 3,
            'lighthouse_seo_min': 0.95, 'lighthouse_performance_min': 0.80,
            'pages_with_performance_report_share_min': 1.0,
            'scorecard_max_age_seconds': 86400}


class SeoGateError(ValueError):
    pass


def read_json(path, default=None):
    path = Path(path)
    if not path.is_file():
        if default is not None: return default
        raise SeoGateError('missing ' + path.as_posix())
    try: return json.loads(path.read_text())
    except ValueError as exc: raise SeoGateError(path.as_posix() + ': ' + str(exc)) from exc


def latest_scorecard(root):
    """The newest run's scorecard (run folders are named by UTC timestamp, so they sort by time)."""
    runs = Path(root) / SEO_DIR / 'runs'
    cards = sorted(p for p in runs.glob('*/scorecard.json') if p.is_file() and not p.is_symlink()) if runs.is_dir() else []
    if not cards: raise SeoGateError('no scorecard: run the seo-audit skill (seo-agents local) first; expected ' + SEO_DIR + '/runs/<ts>/scorecard.json')
    card = read_json(cards[-1])
    if not isinstance(card, dict): raise SeoGateError(cards[-1].as_posix() + ': scorecard must be an object')
    card['path'] = cards[-1].relative_to(Path(root)).as_posix()
    card['_mtime'] = cards[-1].stat().st_mtime
    return card


def _number(block, key):
    value = block.get(key) if isinstance(block, dict) else None
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _page_score(page, metric):
    """The page's latest score minus its noise band (conservative), or None when not measured."""
    for phase in ('after', 'before'):
        value = _number(page.get(phase), metric)
        if value is not None:
            return value - (_number(page.get('noise'), metric) or 0)
    return None


def evaluate(card, limits, now=None):
    """Return the list of failures of one scorecard against merged limits."""
    failures = []
    outcome = card.get('outcome') if isinstance(card.get('outcome'), dict) else {}
    age = (now or time.time()) - card.get('_mtime', 0)
    if age > limits['scorecard_max_age_seconds']: failures.append('scorecard is stale (' + str(int(age)) + 's old); rerun seo-audit')

    def need(block, key):
        value = _number(outcome.get(block), key)
        if value is None: failures.append('not measured: outcome.' + block + '.' + key)
        return value

    share = need('images', 'modern_share')
    if share is not None and share < limits['modern_image_share_min']: failures.append('images not WebP/AVIF: modern_share ' + str(share) + ' < ' + str(limits['modern_image_share_min']))
    found = need('hardcoded', 'findings')
    if found is not None and found > limits['hardcoded_findings_max']: failures.append('hard-coded data: ' + str(found) + ' findings')
    active = (outcome.get('hardcoded') or {}).get('prototype_catalog_active') if isinstance(outcome.get('hardcoded'), dict) else None
    if not isinstance(active, bool): failures.append('not measured: outcome.hardcoded.prototype_catalog_active')
    elif active and not limits['prototype_catalog_active']: failures.append('prototype catalog active')
    violations = need('urls', 'violations')
    if violations is not None and violations > limits['url_violations_max']: failures.append('URL structure: ' + str(violations) + ' violations')
    orphans = need('links', 'orphans')
    if orphans is not None and orphans > limits['orphans_max']: failures.append('internal links: ' + str(orphans) + ' orphan pages')
    depth = need('links', 'max_click_depth')
    if depth is not None and depth > limits['max_click_depth']: failures.append('internal links: click depth ' + str(depth) + ' > ' + str(limits['max_click_depth']))
    perf = outcome.get('performance') if isinstance(outcome.get('performance'), dict) else {}
    total, measured = _number(perf, 'pages_total'), _number(perf, 'pages_measured')
    if not total or measured is None: failures.append('not measured: outcome.performance.pages_total/pages_measured')
    elif measured / total < limits['pages_with_performance_report_share_min']: failures.append('performance report missing for ' + str(int(total - measured)) + ' of ' + str(int(total)) + ' pages')
    for page in perf.get('pages', []) if isinstance(perf.get('pages'), list) else []:
        if not isinstance(page, dict): continue
        for metric, key in (('seo', 'lighthouse_seo_min'), ('performance', 'lighthouse_performance_min')):
            score = _page_score(page, metric)
            if score is None: failures.append('not measured: Lighthouse ' + metric + ' for ' + str(page.get('url')))
            elif score < limits[key]: failures.append('Lighthouse ' + metric + ' ' + str(round(score, 3)) + ' < ' + str(limits[key]) + ' on ' + str(page.get('url')))
    return failures


def validate(root, thresholds_path=None, now=None):
    root = Path(root)
    try:
        card = latest_scorecard(root)
        overrides = read_json(thresholds_path if thresholds_path else root / THRESHOLDS, {})
        if not isinstance(overrides, dict): raise SeoGateError('thresholds must be a JSON object')
        unknown = sorted(set(overrides) - set(DEFAULTS))
        if unknown: raise SeoGateError('unknown threshold(s): ' + ', '.join(unknown))
        failures = evaluate(card, {**DEFAULTS, **overrides}, now=now)
    except SeoGateError as exc:
        return {'outcome': 'failed', 'failures': [str(exc)], 'scorecard': None}
    return {'outcome': 'failed' if failures else 'passed', 'failures': failures, 'scorecard': card['path']}


if __name__ == '__main__':
    import sys
    result = validate(Path(__file__).resolve().parents[2], Path(sys.argv[1]) if len(sys.argv) > 1 else None)
    print(json.dumps(result, indent=2)); raise SystemExit(result['outcome'] != 'passed')

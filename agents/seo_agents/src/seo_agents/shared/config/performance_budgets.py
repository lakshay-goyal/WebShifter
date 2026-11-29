"""Performance budgets (lab limits per device) and the noise rules used to compare two runs.

A budget is a limit the team agrees a page must stay under, checked on every run so a regression is caught when it is
introduced. These defaults are STARTING POINTS, not universal truths: the metric limits are the Core Web Vitals /
Lighthouse "good" lines; the byte limits are typical for a content site on mobile. Override them per site with
SEO_WEB_VITALS_BUDGETS (a JSON file path, or inline JSON) using the same shape:

    {"mobile": {"lcp_ms": 2500, "script_bytes": 300000, ...}, "desktop": {...}}

Budget keys: any lab metric key (lcp_ms, cls, tbt_ms, fcp_ms, si_ms, ttfb_ms) or a resource total
(<type>_bytes for script / stylesheet / image / font / document / third-party / total, or total_requests).

Noise rules (REGRESSION_NOISE_FLOOR): lab runs vary by a few percent even on an unchanged page, so a change counts only
when it is larger than BOTH an absolute floor and 10 % of the previous value; it is "confirmed" when, in addition,
the run ranges do not overlap (every new run is worse than every old run).

    load_performance_budgets()  (budgets, source)  defaults merged with the override; source says which was used
"""

from __future__ import annotations

import json
from pathlib import Path
from seo_agents.utils.config import setting_text

DEFAULT_PERFORMANCE_BUDGETS = {
    'mobile': {'lcp_ms': 2500, 'cls': 0.1, 'tbt_ms': 200, 'fcp_ms': 1800, 'script_bytes': 300_000, 'stylesheet_bytes': 100_000,
               'image_bytes': 1_000_000, 'font_bytes': 150_000, 'total_bytes': 1_600_000},
    'desktop': {'lcp_ms': 2500, 'cls': 0.1, 'tbt_ms': 200, 'fcp_ms': 1800, 'script_bytes': 300_000, 'stylesheet_bytes': 100_000,
                'image_bytes': 1_500_000, 'font_bytes': 150_000, 'total_bytes': 2_500_000},
}
# metric -> smallest change that can be more than run-to-run noise (lab, same machine, same conditions)
REGRESSION_NOISE_FLOOR = {'lcp_ms': 150, 'fcp_ms': 150, 'si_ms': 200, 'tbt_ms': 50, 'ttfb_ms': 100, 'cls': 0.02, 'tti_ms': 300}
REGRESSION_RELATIVE_FLOOR = 0.10
RESOURCE_TYPES = ('script', 'stylesheet', 'image', 'font', 'document', 'third-party', 'total')


def load_performance_budgets(raw=None):
    """(budgets, source). `raw` defaults to SEO_WEB_VITALS_BUDGETS. A bad override keeps the defaults and says why."""
    raw = (setting_text('SEO_WEB_VITALS_BUDGETS') or '') if raw is None else raw
    budgets = {device: dict(limits) for device, limits in DEFAULT_PERFORMANCE_BUDGETS.items()}
    if not raw.strip():
        return budgets, 'defaults (shared/config/performance_budgets.py)'
    try:
        text = Path(raw).read_text(encoding='utf-8') if not raw.lstrip().startswith('{') else raw
        override = json.loads(text)
    except (OSError, ValueError) as error:
        return budgets, f'defaults (SEO_WEB_VITALS_BUDGETS unreadable: {type(error).__name__})'
    if not isinstance(override, dict):
        return budgets, 'defaults (SEO_WEB_VITALS_BUDGETS is not a JSON object)'
    for device, limits in override.items():
        if device in budgets and isinstance(limits, dict):
            budgets[device].update({k: v for k, v in limits.items() if isinstance(v, (int, float)) and not isinstance(v, bool)})
    return budgets, 'SEO_WEB_VITALS_BUDGETS'


# Lighthouse CI assertion -> budget key (resource-summary:<type>:size -> <type>_bytes is handled in the loop).
LIGHTHOUSERC_METRIC_KEYS = {'largest-contentful-paint': 'lcp_ms', 'cumulative-layout-shift': 'cls',
                            'total-blocking-time': 'tbt_ms', 'first-contentful-paint': 'fcp_ms',
                            'speed-index': 'si_ms', 'server-response-time': 'ttfb_ms'}
LIGHTHOUSERC_CANDIDATE = Path('packages') / 'verify' / 'lighthouserc.json'


def _assertion_limit(value):
    """maxNumericValue of an assertion (['error', {...}] or {...}); None when it has none."""
    options = value[1] if isinstance(value, list) and len(value) > 1 else value
    limit = options.get('maxNumericValue') if isinstance(options, dict) else None
    return limit if isinstance(limit, (int, float)) and not isinstance(limit, bool) else None


def _assertion_budgets(assertions):
    out = {}
    for name, value in (assertions or {}).items():
        limit = _assertion_limit(value)
        if limit is None:
            continue
        if name in LIGHTHOUSERC_METRIC_KEYS:
            out[LIGHTHOUSERC_METRIC_KEYS[name]] = limit
        elif name.startswith('resource-summary:') and name.endswith(':size'):
            out[name.split(':')[1] + '_bytes'] = limit
        elif name.startswith('resource-summary:') and name.endswith(':count') and name.split(':')[1] == 'total':
            out['total_requests'] = limit
    return out


def budgets_from_lighthouserc(path):
    """Budgets from a Lighthouse CI file: {'mobile': {...}, 'desktop': {...}, 'per_url': [{'pattern', 'budgets'}]}.
    Assertions of the `.*` matrix entry (and of a top-level `assertions`) apply to both devices; any other
    `matchingUrlPattern` becomes a per-URL budget (e.g. the home-only image cap). {} when the file is unreadable."""
    try:
        config = json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}
    assert_config = ((config.get('ci') or {}).get('assert') or {}) if isinstance(config, dict) else {}
    site = _assertion_budgets(assert_config.get('assertions'))
    per_url = []
    for entry in assert_config.get('assertMatrix') or []:
        pattern = entry.get('matchingUrlPattern') or '.*'
        limits = _assertion_budgets(entry.get('assertions'))
        if not limits:
            continue
        if pattern == '.*':
            site.update(limits)
        else:
            per_url.append({'pattern': pattern, 'budgets': limits})
    if not site and not per_url:
        return {}
    return {'mobile': dict(site), 'desktop': dict(site), 'per_url': per_url}


def lighthouserc_path_for(repo_root, setting=None):
    """The client's lighthouserc.json per SEO_PERF_BUDGETS_FROM ('auto' | 'none' | a path), or None."""
    choice = (setting if setting is not None else (setting_text('SEO_PERF_BUDGETS_FROM') or 'auto')).strip()
    if choice.lower() in {'none', '0', 'off', ''}:
        return None
    if choice.lower() != 'auto':
        path = Path(choice).expanduser()
        path = path if path.is_absolute() or repo_root is None else Path(repo_root) / path
        return path if path.is_file() else None
    if repo_root is None:
        return None
    path = Path(repo_root) / LIGHTHOUSERC_CANDIDATE
    return path if path.is_file() else None


def budgets_for_repo(repo_root, setting=None):
    """(budgets, per_url budgets, source): the client's lighthouserc.json merged over the defaults when found
    (reusing load_performance_budgets' merge and error path), else load_performance_budgets()."""
    path = lighthouserc_path_for(repo_root, setting)
    parsed = budgets_from_lighthouserc(path) if path else {}
    if not parsed:
        budgets, source = load_performance_budgets()
        return budgets, [], source
    budgets, _ = load_performance_budgets(raw=json.dumps({k: parsed[k] for k in ('mobile', 'desktop')}))
    return budgets, parsed.get('per_url') or [], f'lighthouserc.json ({path})'

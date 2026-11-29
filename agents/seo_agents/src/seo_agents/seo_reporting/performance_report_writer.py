"""PerformanceReportWriter (spec D1): one speed row per (page, device), written to `<out>/performance/`.

    pages.csv     the fixed CSV contract below (CSV_COLUMNS: the header never changes order)
    pages.json    the same rows plus `not_measured_reason` / `noindex`, the budget source and what is missing
    summary.md    pages per method, pass/fail/not-measured per device, 10 worst LCP rows, failing budgets per
                  template, budget source, missing inputs, and static source-derived findings (SpeedFixPlanner)

Data, best first: Lighthouse lab (`page['performance'][device]`, the parse_report shape), else the in-browser probe
(`page['runtime_performance'][device]`, measured_by='probe'), else measured_by='none' (budget_status
'not-measured'). Field INP comes ONLY from CrUX (`page['performance']['field_data'][device]`): lab or probe numbers
never fill `inp_ms_field`.

Budgets: when the writer is given budgets (budgets_for_repo: the client's lighthouserc.json over the defaults) each
row is checked against them, per-URL budgets included; otherwise the `perf['budget']` rows the exploration stage wrote
are used.
"""

from __future__ import annotations

import csv
import io
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from seo_agents.utils.env_config import crux_api_key, pagespeed_api_key

DEVICES = ('mobile', 'desktop')
CSV_COLUMNS = ('url', 'template', 'device', 'measured_by', 'lcp_ms', 'cls', 'tbt_ms', 'inp_ms_field', 'ttfb_ms', 'fcp_ms',
               'total_bytes', 'js_bytes', 'image_bytes', 'font_bytes', 'requests', 'lcp_element', 'render_blocking',
               'perf_score', 'seo_score', 'budget_status', 'budget_failures')
# row column -> budget key it is checked against
BUDGET_KEYS = {'lcp_ms': 'lcp_ms', 'cls': 'cls', 'tbt_ms': 'tbt_ms', 'fcp_ms': 'fcp_ms', 'ttfb_ms': 'ttfb_ms',
               'js_bytes': 'script_bytes', 'image_bytes': 'image_bytes', 'font_bytes': 'font_bytes',
               'total_bytes': 'total_bytes', 'requests': 'total_requests'}
RESOURCE_BUDGET_KEYS = {'stylesheet_bytes': 'stylesheet', 'document_bytes': 'document', 'third-party_bytes': 'third-party'}


def probe_as_lab(probe):
    """browser_web_vitals_probe.py result -> the parse_report shape (metrics + lcp_element); {} when there is none."""
    if not probe:
        return {}
    lcp = probe.get('lcp') or {}
    return {'metrics': {'lcp_ms': lcp.get('time_ms'), 'cls': probe.get('cls'), 'fcp_ms': probe.get('fcp_ms'),
                        'ttfb_ms': (probe.get('navigation') or {}).get('ttfb_ms'), 'tbt_ms': probe.get('total_blocking_ms')},
            'lcp_element': {'selector': lcp.get('element')}}


def _robots(page):
    robots = (page.get('head') or {}).get('robots')
    return str((robots.get('value') if isinstance(robots, dict) else robots) or '').lower()


def _budget_limits(budgets, per_url, device, url):
    limits = dict((budgets or {}).get(device) or {})
    path = urlsplit(url).path or '/'
    for entry in per_url or ():
        try:
            pattern = re.compile(entry['pattern'])
        except (re.error, KeyError, TypeError):
            continue
        # lighthouserc patterns match full URLs (^https?://host/...); try the path on a placeholder origin too
        if pattern.search(url) or pattern.search('https://site' + path):
            limits.update(entry.get('budgets') or {})
    return limits


def _failures(out, src, limits):
    fails = []
    resources = src.get('resource_summary') or {}
    for column, key in BUDGET_KEYS.items():
        value, limit = out.get(column), limits.get(key)
        if isinstance(value, (int, float)) and isinstance(limit, (int, float)) and value > limit:
            fails.append(key)
    for key, kind in RESOURCE_BUDGET_KEYS.items():
        value, limit = (resources.get(kind) or {}).get('transfer_bytes'), limits.get(key)
        if isinstance(value, (int, float)) and isinstance(limit, (int, float)) and value > limit:
            fails.append(key)
    return sorted(fails)


def row(page, device, budgets=None, per_url=None):
    """One CSV row (CSV_COLUMNS) for one page and device."""
    perf = page.get('performance') if isinstance(page.get('performance'), dict) else {}
    lab = perf.get(device) or {}
    probe = probe_as_lab(((page.get('runtime_performance') or {}).get(device)) or {})
    field = ((perf.get('field_data') or {}).get(device)) or {}
    lab = lab if isinstance(lab, dict) and lab.get('status') in {'success', 'partial'} else {}
    src = lab or probe
    metrics, res = src.get('metrics') or {}, src.get('resource_summary') or {}
    blocking = [item.get('url') for opp in lab.get('opportunities') or [] if opp.get('topic') == 'render_blocking'
                for item in opp.get('items') or []]
    field_inp = ((field.get('metrics') or {}).get('inp_ms') or {})
    out = {'url': page['url'], 'template': page.get('template') or page.get('route') or page['url'], 'device': device,
           'measured_by': 'lighthouse' if lab else ('probe' if probe else 'none'),
           'lcp_ms': metrics.get('lcp_ms'), 'cls': metrics.get('cls'), 'tbt_ms': metrics.get('tbt_ms'),
           'inp_ms_field': field_inp.get('p75') if isinstance(field_inp, dict) else None,  # CrUX p75 only
           'ttfb_ms': metrics.get('ttfb_ms'), 'fcp_ms': metrics.get('fcp_ms'),
           'total_bytes': lab.get('total_byte_weight'),
           'js_bytes': (res.get('script') or {}).get('transfer_bytes'),
           'image_bytes': (res.get('image') or {}).get('transfer_bytes'),
           'font_bytes': (res.get('font') or {}).get('transfer_bytes'),
           'requests': (res.get('total') or {}).get('requests'),
           'lcp_element': (src.get('lcp_element') or {}).get('selector'),
           'render_blocking': ' '.join(filter(None, blocking))[:500],
           'perf_score': (lab.get('scores') or {}).get('performance'),
           'seo_score': (lab.get('scores') or {}).get('seo')}
    if budgets is not None:
        fails = _failures(out, src, _budget_limits(budgets, per_url, device, page['url'])) if src else []
    else:
        fails = [r['metric'] for r in ((perf.get('budget') or {}).get(device) or []) if r.get('status') == 'exceeded']
    out['budget_status'] = 'not-measured' if out['measured_by'] == 'none' else ('fail' if fails else 'pass')
    out['budget_failures'] = ';'.join(fails)
    return out


def _reportable_pages(model_pages):
    """Every page; a template row only when no concrete instance of it was found (so it is listed, not measured)."""
    with_instances = {p.get('template') for p in model_pages if p.get('instance_status') == 'concrete'}
    return [p for p in model_pages if p.get('url') and not (p.get('instance_status') == 'template'
                                                            and p.get('template') in with_instances)]


class PerformanceReportWriter:
    """rows(model_pages) -> one dict per page and device; write(out_dir, model_pages, site) -> the three files."""

    def __init__(self, budgets=None, per_url_budgets=None, budget_source=None, environment=None):
        self.budgets = budgets
        self.per_url = per_url_budgets or []
        self.budget_source = budget_source or ('given budgets' if budgets else 'exploration perf[budget] (defaults)')
        self.environment = environment

    @classmethod
    def for_repo(cls, repo_root, environment=None):
        from seo_agents.shared.config.performance_budgets import budgets_for_repo
        budgets, per_url, source = budgets_for_repo(repo_root)
        return cls(budgets, per_url, source, environment)

    def rows(self, model_pages):
        for page in _reportable_pages(model_pages):
            for device in DEVICES:
                yield row(page, device, self.budgets, self.per_url)

    # ------------------------------------------------------------ what is missing
    def missing_inputs(self, model_pages, site=None):
        """Plain sentences naming exactly what was not available to this run."""
        site = site or {}
        missing = []
        pages = _reportable_pages(model_pages)
        if not any(isinstance(p.get('performance'), dict) and any((p['performance'].get(d) or {}).get('status')
                                                                     in {'success', 'partial'} for d in DEVICES) for p in pages):
            reason = ((site.get('web_vitals') or {}).get('reason') if isinstance(site.get('web_vitals'), dict) else None)
            missing.append('No Lighthouse lab data: ' + (reason or 'no served site URL was measured (no live or local '
                           'preview site was running, or the Lighthouse CLI is not installed).'))
        if not any(p.get('runtime_performance') for p in pages):
            missing.append('No in-browser probe data: no page was rendered in a browser (Playwright probe).')
        if not pagespeed_api_key(self.environment):
            missing.append('PAGESPEED_API_KEY is not set: PageSpeed Insights cannot stand in for a missing Lighthouse CLI.')
        if not (crux_api_key(self.environment) or pagespeed_api_key(self.environment)):
            missing.append('CRUX_API_KEY / PAGESPEED_API_KEY are not set: inp_ms_field (real-user INP, CrUX p75) stays empty.')
        return missing

    @staticmethod
    def not_measured_reason(page, device):
        perf = page.get('performance') if isinstance(page.get('performance'), dict) else {}
        lab = perf.get(device) or {}
        if page.get('instance_status') == 'template':
            return 'dynamic template with no concrete URL found to measure'
        if 'noindex' in _robots(page):
            return 'noindex page (not selected for measurement)'
        if (page.get('rendering') or {}).get('method') != 'measured':
            return 'source-only page: no served site was rendered'
        return lab.get('reason') or lab.get('error') or perf.get('reason') or 'not selected for Lighthouse and no probe data'

    # ------------------------------------------------------------ output
    def write(self, out_dir, model_pages, site=None, static_findings=None):
        """Write performance/pages.csv, pages.json and summary.md under `out_dir` (the output root). Returns paths."""
        target = Path(out_dir) / 'performance'
        target.mkdir(parents=True, exist_ok=True)
        pages = {p['url']: p for p in _reportable_pages(model_pages)}
        rows = list(self.rows(model_pages))
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=CSV_COLUMNS, lineterminator='\n')
        writer.writeheader()
        for item in rows:
            writer.writerow({k: '' if item.get(k) is None else item[k] for k in CSV_COLUMNS})
        (target / 'pages.csv').write_text(buffer.getvalue(), encoding='utf-8')
        detailed = []
        for item in rows:
            page = pages[item['url']]
            extra = {'noindex': 'noindex' in _robots(page)}
            if item['measured_by'] == 'none':
                extra['not_measured_reason'] = self.not_measured_reason(page, item['device'])
            detailed.append({**item, **extra})
        missing = self.missing_inputs(model_pages, site)
        payload = {'budget_source': self.budget_source, 'columns': list(CSV_COLUMNS), 'missing_inputs': missing,
                   'rows': detailed, 'static_findings': list(static_findings or [])}
        (target / 'pages.json').write_text(json.dumps(payload, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        (target / 'summary.md').write_text(self.summary(detailed, missing, static_findings), encoding='utf-8')
        return {name: target / name for name in ('pages.csv', 'pages.json', 'summary.md')}

    def summary(self, rows, missing, static_findings=None):
        lines = ['# Performance report', '', f'Budget source: {self.budget_source}', '',
                 f'Pages: {len({r["url"] for r in rows})}, rows: {len(rows)} (one per page and device).', '',
                 '## Pages measured by each method', '']
        methods = Counter((r['measured_by'], r['device']) for r in rows)
        lines += ['| device | lighthouse | probe | none |', '|---|---|---|---|']
        lines += [f'| {d} | {methods[("lighthouse", d)]} | {methods[("probe", d)]} | {methods[("none", d)]} |' for d in DEVICES]
        lines += ['', '## Budget status per device', '', '| device | pass | fail | not-measured |', '|---|---|---|---|']
        status = Counter((r['budget_status'], r['device']) for r in rows)
        lines += [f'| {d} | {status[("pass", d)]} | {status[("fail", d)]} | {status[("not-measured", d)]} |' for d in DEVICES]
        worst = sorted((r for r in rows if isinstance(r.get('lcp_ms'), (int, float))), key=lambda r: -r['lcp_ms'])[:10]
        lines += ['', '## 10 worst rows by LCP', '']
        lines += (['| url | device | lcp_ms | measured_by |', '|---|---|---|---|'] +
                  [f'| {r["url"]} | {r["device"]} | {r["lcp_ms"]} | {r["measured_by"]} |' for r in worst]) if worst else ['No LCP measured.']
        failing = {}
        for r in rows:
            for key in filter(None, (r.get('budget_failures') or '').split(';')):
                failing.setdefault(key, set()).add(r['template'])
        lines += ['', '## Failing budgets by template', '']
        lines += [f'- `{key}`: ' + ', '.join(f'`{t}`' for t in sorted(templates)) for key, templates in sorted(failing.items())] \
            or ['None (or nothing measured).']
        not_measured = [r for r in rows if r['measured_by'] == 'none']
        if not_measured:
            reasons = Counter(r.get('not_measured_reason') or 'not measured' for r in not_measured)
            lines += ['', '## Not measured', ''] + [f'- {count} rows: {reason}' for reason, count in reasons.most_common()]
        lines += ['', '## Missing inputs', ''] + ([f'- {m}' for m in missing] or ['None.'])
        if static_findings:
            lines += ['', '## Static findings from the source (no measurement needed)', '']
            lines += [f'- [{f.get("rule")}] {f.get("file") or ""}{":" + str(f["line"]) if f.get("line") else ""} '
                      f'{f.get("message") or ""}'.rstrip() for f in static_findings]
        return '\n'.join(lines) + '\n'

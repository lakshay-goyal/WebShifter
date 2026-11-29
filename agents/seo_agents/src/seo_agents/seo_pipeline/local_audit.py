"""Hermetic local audit: run the deterministic SEO checks on a repository path and flatten what they report.

    audit_findings(path, render=False, lessons=None) -> list[finding]

One finding per proposed change or advice row of every deterministic per-page check (SeoCheckFactory, model checks
and the QA consolidation skipped) and of the site-level engines (seo_reporting.site_level_checks):

    {check, file (repo-relative), line, severity, message, change (the proposed change dict or None),
     route, symbol, selector (when known), page_id, field}

No model, no network, no ~/.cache: exploration runs source-only (render/build/lighthouse/link checks off, gap workers
off) and its reports go to a temporary directory, never into the client tree. Used by the seeded-defect benchmark
(scripts/score_fixtures.py --defects) to score the engine against planted defects.
"""

from __future__ import annotations

import contextlib
import os
import re
import tempfile
from unittest import mock
from pathlib import Path

HERMETIC_ENV = {'SEO_GAP_WORKERS': '0', 'SEO_RENDER': '0', 'SEO_BUILD': '0', 'SEO_LIGHTHOUSE': '0',
                'SEO_CHECK_LINKS': '0', 'SEO_GAP_CACHE': '0', 'SEO_LLM_PROVIDER': 'none', 'SEO_MEASURE_PREBUILT': '0'}
HERMETIC_UNSET = ('OPENROUTER_API_KEY', 'SEO_SITE_URL', 'PAGESPEED_API_KEY', 'LANGSMITH_API_KEY', 'LANGCHAIN_API_KEY',
                  'ANTHROPIC_API_KEY', 'OPENAI_API_KEY')
SKIPPED_CHECKS = frozenset({'qa', 'fact_check'})
SEVERITY_RANK = {'info': 0, 'low': 1, 'minor': 1, 'medium': 2, 'major': 3, 'high': 3, 'critical': 4}


@contextlib.contextmanager
def hermetic_env():
    """Hermetic settings for one audit (restored afterwards): no model, no network lenses, a throwaway cache."""
    with tempfile.TemporaryDirectory() as cache, mock.patch.dict(os.environ, {**HERMETIC_ENV, 'SEO_ADAPTER_CACHE': cache}):
        for key in HERMETIC_UNSET:
            os.environ.pop(key, None)
        yield

def _rel(root, value):
    if not value:
        return None
    text = str(value).replace('\\', '/')
    root_text = str(Path(root).resolve()).replace('\\', '/') + '/'
    if text.startswith(root_text):
        text = text[len(root_text):]
    return text.lstrip('./') or None


def _first(*values):
    return next((v for v in values if v not in (None, '', [])), None)


def _location(row):
    """(file, line) of a change / advice / finding row, whatever shape the check used."""
    row = row or {}
    code = row.get('code') if isinstance(row.get('code'), dict) else {}
    target = row.get('target') if isinstance(row.get('target'), dict) else {}
    edit = row.get('edit') if isinstance(row.get('edit'), dict) else {}
    asset = row.get('asset') if isinstance(row.get('asset'), dict) else {}
    evidence = row.get('evidence') if isinstance(row.get('evidence'), dict) else {}
    file = _first(code.get('file'), target.get('file'), edit.get('file'), row.get('file'), asset.get('src'),
                  evidence.get('file'))
    line = _first(code.get('line'), target.get('line'), edit.get('line'), row.get('line'), evidence.get('line'))
    return file, line if isinstance(line, int) else None


def _message(row):
    parts = [row.get(k) for k in ('rule', 'topic', 'rationale', 'message', 'text', 'detail', 'summary', 'title')]
    parts += [row.get('field')] if isinstance(row.get('field'), str) else []
    return ' | '.join(str(p) for p in parts if isinstance(p, str) and p)


def _severity(row):
    value = row.get('severity') or row.get('impact') or row.get('priority') or 'minor'
    return str(value).lower() if isinstance(value, str) else 'minor'


def _symbol(row):
    for key in ('symbol', 'key', 'handle', 'name'):
        if isinstance(row.get(key), str):
            return row[key]
    return None


def finding(check, row, root, *, change=None, route=None, page_id=None):
    file, line = _location(row)
    return {'check': check, 'file': _rel(root, file), 'line': line, 'severity': _severity(row),
            'message': _message(row), 'change': change, 'route': _first(row.get('route'), row.get('url'), route),
            'symbol': _symbol(row), 'selector': row.get('selector'), 'page_id': page_id,
            'field': row.get('field') if isinstance(row.get('field'), str) else None}


def _route_of(ctx):
    url = ctx.get('url') or ctx.get('route') or ''
    match = re.match(r'^[a-z]+://[^/]+(/.*)?$', str(url))
    return (match.group(1) or '/') if match else (str(url) or None)


def explore(root, render=False, output_dir=None):
    from seo_agents.codebase_exploration.site_model.site_model_builder import explore_site
    return explore_site(str(root), render=render, build=False, measure=False, lighthouse=False, check_links=False,
                        run_gap_workers=False, output_dir=str(output_dir) if output_dir else None)


def page_findings(root, reports_dir):
    from seo_agents.exploration_report_reader.exploration_reports_loader import ExplorationReportsLoader
    from seo_agents.exploration_report_reader.page_context_builder import PageContextBuilder
    from seo_agents.seo_optimization.seo_check_framework.base_seo_check import check_result
    from seo_agents.seo_optimization.seo_check_framework.page_context import PageContext
    from seo_agents.seo_optimization.seo_check_framework.seo_check_factory import SeoCheckFactory

    loader = ExplorationReportsLoader()
    reports = loader.load(reports_dir)
    origin = loader.site_origin(reports, None)
    builder = PageContextBuilder()
    ids = list(reports.pages)
    contexts = {pid: builder.build(reports, pid, origin=origin, run_date='2026-01-01') for pid in ids}
    owner = next((pid for pid in ids if contexts[pid].get('is_home')), ids[0] if ids else None)
    for pid, ctx in contexts.items():
        ctx['site_items_owner'] = pid == owner
        ctx['repo_root'] = str(root)
    checks = [c for c in SeoCheckFactory().create_all_in_run_order()
              if not c.uses_model and c.name not in SKIPPED_CHECKS]
    out, errors = [], []
    for pid, ctx in contexts.items():
        prior, route = {}, _route_of(ctx)
        for check in checks:
            if any((prior.get(d) or {}).get('status') != 'done' for d in check.depends_on):
                prior[check.name] = check_result('skipped')
                continue
            try:
                if not check.applies(PageContext.of(ctx, prior)):
                    prior[check.name] = check_result('skipped')
                    continue
                result = check.run(ctx, prior, None)
            except Exception as error:  # noqa: BLE001 - one check must not stop the audit
                errors.append((check.name, pid, repr(error)[:200]))
                prior[check.name] = check_result('failed', errors=[repr(error)[:200]])
                continue
            prior[check.name] = result
            for change in (result.get('changes') or []) + (result.get('site_changes') or []):
                out.append(finding(check.name, change, root, change=change, route=route, page_id=pid))
            for row in result.get('advice') or []:
                if isinstance(row, dict):
                    out.append(finding(check.name, row, root, route=route, page_id=pid))
    return out, errors


def site_level_results(root, model):
    """{check id: result} of the site-level engines, as seo_reporting.site_level_checks.run_site_level_checks runs
    them (same order and inputs), kept per check so every change stays attributed to the engine that proposed it.
    Nothing is written (the report writers are not called)."""
    from seo_agents.codebase_exploration.build_stats.react_router_bundle_stats import route_bundle_stats
    from seo_agents.seo_optimization.internal_linking.internal_link_graph_planner import InternalLinkGraphPlanner
    from seo_agents.seo_optimization.technical_seo_checks import (client_source, faceted_navigation_check,
                                                                 product_lifecycle_check)
    from seo_agents.seo_optimization.technical_seo_checks.hydrogen_plumbing_fixer import plan_hydrogen_plumbing
    from seo_agents.seo_optimization.technical_seo_checks.speed_fix_planner import plan_speed_fixes
    from seo_agents.seo_optimization.technical_seo_checks.wordpress_plumbing_check import check_wordpress_plumbing

    repo_root = str(root)
    pages = model.get('pages') or {}
    pages = list(pages.values()) if isinstance(pages, dict) else list(pages)
    platform = client_source.detect_platform(repo_root)
    results, bundles = {}, None
    app = client_source.hydrogen_app_dir(repo_root) if platform == 'shopify-hydrogen' else None
    if app:
        bundles = route_bundle_stats(Path(repo_root) / app.rsplit('/app', 1)[0], budget_bytes=174_080)
    results['speed_fixes'] = plan_speed_fixes(repo_root, pages, bundles, platform)
    if platform == 'shopify-hydrogen':
        results['hydrogen_plumbing'] = plan_hydrogen_plumbing(repo_root)
    if platform == 'wordpress':
        results['wordpress_plumbing'] = check_wordpress_plumbing(repo_root, pages)
    results['faceted_navigation'] = faceted_navigation_check.check(pages, repo_root)
    lifecycle = product_lifecycle_check.check(pages, None, None, None,
                                              'wordpress' if platform == 'wordpress' else 'shopify')
    results['product_lifecycle'] = lifecycle
    planner = InternalLinkGraphPlanner(repo_root, platform)
    results['internal_link_graph'] = planner.plan(pages, model.get('site'), None, lifecycle['entries'])
    return results


def site_findings(root, model):
    out = []
    for name, result in site_level_results(root, model).items():
        for row in result.get('findings') or []:
            if isinstance(row, dict):
                out.append(finding(name, row, root))
        for change in result.get('changes') or []:
            out.append(finding(name, change, root, change=change))
    return out


def _apply_lessons(findings, lessons):
    if not lessons:
        return findings
    try:
        from seo_agents.shared.learnings.lesson_store import apply_lessons
    except ImportError:
        return findings
    kept, _suppressed = apply_lessons(findings, lessons)
    return list(kept)


def audit_findings(path, render=False, lessons=None, *, with_site=True, debug=None):
    """Flat finding list of the deterministic checks on the repository at `path` (hermetic; see module doc)."""
    from seo_agents.codebase_exploration.exploration_report_writers.exploration_writer import write_exploration

    root = Path(path).resolve()
    with hermetic_env(), tempfile.TemporaryDirectory() as tmp:
        reports_dir = Path(tmp) / 'seo_reports'
        model = explore(root, render=render, output_dir=reports_dir / 'site_model')
        if not (reports_dir / 'exploration').is_dir():
            write_exploration(model, reports_dir / 'exploration', root=root)
        found, errors = page_findings(root, reports_dir)
        if with_site:
            found += site_findings(root, model)
    if debug is not None:
        debug['errors'] = errors
    return _apply_lessons(found, lessons)


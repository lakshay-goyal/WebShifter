"""Run the site-level D checks once after exploration and write their outputs (the seo-audit entry calls this).

    run_site_level_checks(repo_root, model_pages, out_root=None, *, site=None, previous_pages=None,
                          keyword_plan=None, search_console=None, previous_run_at=None) -> summary dict

Writes under the output root (OutputLayout, default `<repo>/context/seo/`; never into client source):
    performance/pages.csv|json, summary.md      PerformanceReportWriter (D1), static speed findings included
    performance/bundles.json                    route JS from an existing build (D2)
    internal-links/plan.json, summary.md        InternalLinkGraphPlanner (D3)
    admin-migration/internal-links.json, redirects.json, scripts/*   (D3, D7; never executed)
    site-checks/changes.json                    every C1 change of D2-D7 ({"schema": "seo-change-v2", "changes"})
    site-checks/findings.json                   advice / static findings and passing items per check
"""

from __future__ import annotations

import json
from pathlib import Path

from seo_agents.codebase_exploration.build_stats.react_router_bundle_stats import route_bundle_stats, write_bundle_stats
from seo_agents.seo_optimization.internal_linking.internal_link_graph_planner import InternalLinkGraphPlanner
from seo_agents.seo_optimization.technical_seo_checks import (client_source, faceted_navigation_check,
                                                             product_lifecycle_check)
from seo_agents.seo_optimization.technical_seo_checks.c1_records import write_changes
from seo_agents.seo_optimization.technical_seo_checks.hydrogen_plumbing_fixer import plan_hydrogen_plumbing
from seo_agents.seo_optimization.technical_seo_checks.speed_fix_planner import plan_speed_fixes
from seo_agents.seo_optimization.technical_seo_checks.wordpress_plumbing_check import check_wordpress_plumbing
from seo_agents.seo_reporting.performance_report_writer import PerformanceReportWriter


def _output_root(repo_root, out_root):
    if out_root:
        return Path(out_root)
    try:
        from seo_agents.shared.workflow_support.output_layout import OutputLayout
        return OutputLayout.for_repo(repo_root).root
    except ImportError:  # layout module not available yet
        return Path(repo_root) / 'context' / 'seo'


def run_site_level_checks(repo_root, model_pages, out_root=None, *, site=None, previous_pages=None, keyword_plan=None,
                          search_console=None, previous_run_at=None):
    out = _output_root(repo_root, out_root)
    pages = list(model_pages or [])
    platform = client_source.detect_platform(repo_root)
    results = {}
    budgets_writer = PerformanceReportWriter.for_repo(repo_root)
    bundles = None
    app = client_source.hydrogen_app_dir(repo_root) if platform == 'shopify-hydrogen' else None
    if app:
        script_budget = int((budgets_writer.budgets or {}).get('mobile', {}).get('script_bytes') or 174_080)
        bundles = route_bundle_stats(Path(repo_root) / app.rsplit('/app', 1)[0], budget_bytes=script_budget)
        write_bundle_stats(out, bundles)
    results['speed_fixes'] = plan_speed_fixes(repo_root, pages, bundles, platform)
    if platform == 'shopify-hydrogen':
        results['hydrogen_plumbing'] = plan_hydrogen_plumbing(repo_root)
    if platform == 'wordpress':
        results['wordpress_plumbing'] = check_wordpress_plumbing(repo_root, pages)
    results['faceted_navigation'] = faceted_navigation_check.check(pages, repo_root)
    owner_csv = out / 'discontinued.csv'
    lifecycle = product_lifecycle_check.check(pages, previous_pages, owner_csv if owner_csv.is_file() else None,
                                              search_console, 'wordpress' if platform == 'wordpress' else 'shopify',
                                              previous_run_at=previous_run_at)
    results['product_lifecycle'] = lifecycle
    planner = InternalLinkGraphPlanner(repo_root, platform)
    link_plan = planner.plan(pages, site, keyword_plan, lifecycle['entries'])
    results['internal_link_graph'] = link_plan
    written = {'performance': budgets_writer.write(out, pages, site, results['speed_fixes']['findings']),
               'internal_links': planner.write(out, link_plan),
               'lifecycle': product_lifecycle_check.write(out, lifecycle)}
    changes, seen = [], set()
    for result in results.values():
        for change in result.get('changes') or []:
            if change['id'] not in seen:
                seen.add(change['id'])
                changes.append(change)
    written['changes'] = write_changes(out / 'site-checks' / 'changes.json', changes, platform=platform)
    findings = {name: {'findings': r.get('findings') or [], 'passing': r.get('passing') or []}
                for name, r in results.items()}
    findings_path = out / 'site-checks' / 'findings.json'
    findings_path.write_text(json.dumps(findings, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    written['findings'] = findings_path
    return {'platform': platform, 'output_root': str(out), 'changes': len(changes),
            'changes_by_check': {name: len(r.get('changes') or []) for name, r in results.items()},
            'files': {k: (str(v) if not isinstance(v, dict) else {n: str(p) for n, p in v.items()})
                      for k, v in written.items()}}

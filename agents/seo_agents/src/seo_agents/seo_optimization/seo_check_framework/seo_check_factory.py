"""Creates the SEO checks of the optimization stage, grouped by category, in the order the workflow runs them.

One LangGraph node per check (see seo_optimization_workflow.py). Three checks call a model (intent, page_plan,
image_alt); the rest are deterministic. Two checks are conditional (BaseSeoCheck.applies): fact_check runs on articles
only, hreflang_i18n on multi-locale / multi-market sites only; elsewhere the workflow records them as skipped
('not applicable').

Consolidated checks (21 -> 16 existing + 3 new = 19: image_format C2, url_structure C5, hardcoded C3): keyword placement is measured by page_plan (data['placement'],
on_page_seo_checks/keyword_placement.py), Open Graph / X card tags by head_hygiene, accessible link names by
link_hygiene; media_links is now image_alt; the E-E-A-T advice and security-header checks were dropped.

To add a check: write the class (subclass of BaseSeoCheck with name / skill / seo_category), add it to its category
tuple below, and put its `name` in CHECK_RUN_ORDER before 'qa' (or register it in EXTRA_CHECKS). QaConsolidationCheck
must stay last: it consolidates every earlier check generically. A check whose `depends_on` checks did not finish for a
page is skipped for that page, so a check must run after the checks it depends on.
"""

from __future__ import annotations

from seo_agents.seo_optimization.change_proposals.change_record_v2 import REQUIREMENT_BY_CHECK, requirement_for_check  # noqa: F401

from seo_agents.seo_optimization.on_page_seo_checks.content_quality_check import ContentQualityCheck
from seo_agents.seo_optimization.on_page_seo_checks.head_hygiene_check import HeadHygieneCheck
from seo_agents.seo_optimization.on_page_seo_checks.heading_structure_check import HeadingStructureCheck
from seo_agents.seo_optimization.on_page_seo_checks.image_alt_and_internal_links_check import ImageAltCheck
from seo_agents.seo_optimization.on_page_seo_checks.page_plan_check import PagePlanCheck
from seo_agents.seo_optimization.on_page_seo_checks.search_intent_check import SearchIntentCheck
from seo_agents.seo_optimization.quality_assurance_checks.fact_check_freshness_check import FactCheckFreshnessCheck
from seo_agents.seo_optimization.quality_assurance_checks.qa_consolidation_check import QaConsolidationCheck
from seo_agents.seo_optimization.technical_seo_checks.crawlability_check import CrawlabilityCheck
from seo_agents.seo_optimization.technical_seo_checks.hardcoded_content_check import HardcodedContentCheck
from seo_agents.seo_optimization.technical_seo_checks.hreflang_i18n_check import HreflangI18nCheck
from seo_agents.seo_optimization.technical_seo_checks.indexability_check import IndexabilityCheck
from seo_agents.seo_optimization.technical_seo_checks.link_hygiene_check import LinkHygieneCheck
from seo_agents.seo_optimization.technical_seo_checks.media_technical_check import MediaTechnicalCheck
from seo_agents.seo_optimization.technical_seo_checks.modern_image_format_check import ModernImageFormatCheck
from seo_agents.seo_optimization.technical_seo_checks.page_technical_basics_check import PageTechnicalBasicsCheck
from seo_agents.seo_optimization.technical_seo_checks.performance_check import PerformanceCheck
from seo_agents.seo_optimization.technical_seo_checks.structured_data_check import StructuredDataCheck
from seo_agents.seo_optimization.technical_seo_checks.url_structure_check import UrlStructureCheck

# ---------------------------------------------------------------- registry, grouped by category
ON_PAGE_CHECKS = (                 # content and HTML a writer edits on the page
    SearchIntentCheck,             # model (small)
    PagePlanCheck,                 # model (mid); measures keyword placement first (data['placement'])
    ImageAltCheck,                 # model (small); alt text (+ generic anchors / internal links until the spec D planner)
    HeadHygieneCheck,              # current title/description/meta hygiene + Open Graph / X card
    HeadingStructureCheck,         # H1 count/visibility, hierarchy
    ContentQualityCheck,           # thin / near-duplicate / readability / placeholder copy
)
TECHNICAL_CHECKS = (               # how search engines fetch, render, index and trust the page
    MediaTechnicalCheck,           # dimensions, lazy loading, weight (no format)
    ModernImageFormatCheck,        # C2: every image WebP / AVIF
    PageTechnicalBasicsCheck,
    UrlStructureCheck,             # C5: handle / slug rules, redirects, non-content routes noindex
    StructuredDataCheck,
    LinkHygieneCheck,              # rel, redirects, mixed/insecure, orphans, depth, accessible link names
    IndexabilityCheck,             # robots directives, canonical edge cases, robots.txt, redirect chains
    HreflangI18nCheck,             # hreflang + html lang validity (applies: multi-locale / multi-market sites)
    PerformanceCheck,              # Core Web Vitals, Lighthouse opportunities, compression/cache
    CrawlabilityCheck,             # robots.txt rules, sitemap, host redirects, crawl errors, favicon, 404
    HardcodedContentCheck,         # C3: copy / data hard-coded in templates -> admin binding + migration
)
QUALITY_ASSURANCE_CHECKS = (       # checks of the proposals the earlier checks generated
    FactCheckFreshnessCheck,       # applies: articles only
    QaConsolidationCheck,          # scope gate, dedup, the before/after checklist
)
CHECK_CLASSES_BY_CATEGORY = {
    'on_page': ON_PAGE_CHECKS,
    'technical': TECHNICAL_CHECKS,
    'quality_assurance': QUALITY_ASSURANCE_CHECKS,
}

# ---------------------------------------------------------------- run order (check `name` values)
CHECK_RUN_ORDER = (
    'intent',             # 1  on-page    SearchIntentCheck
    'page_plan',          # 2  on-page    PagePlanCheck (+ keyword placement measurement)
    'image_alt',          # 3  on-page    ImageAltCheck (was media_links)
    'media_technical',    # 4  technical  MediaTechnicalCheck (dims, lazy, weight; no format)
    'image_format',       # 5  technical  ModernImageFormatCheck (C2)
    'technical',          # 6  technical  PageTechnicalBasicsCheck (no slug rules)
    'url_structure',      # 7  technical  UrlStructureCheck (C5)
    'structured_data',    # 8  technical  StructuredDataCheck (template-bound, C4)
    'head_hygiene',       # 9  on-page    HeadHygieneCheck (+ social meta)
    'heading_structure',  # 10 on-page    HeadingStructureCheck
    'content_quality',    # 11 on-page    ContentQualityCheck
    'link_hygiene',       # 12 technical  LinkHygieneCheck (+ link accessibility)
    'indexability',       # 13 technical  IndexabilityCheck
    'hreflang_i18n',      # 14 technical  HreflangI18nCheck (applies: multi-market only)
    'performance',        # 15 technical  PerformanceCheck
    'crawlability',       # 16 technical  CrawlabilityCheck (no AMP, llms.txt, rel prev/next)
    'hardcoded',          # 17 technical  HardcodedContentCheck (C3)
    'fact_check',         # 18 QA         FactCheckFreshnessCheck (applies: articles only)
    'qa',                 # 19 QA         QaConsolidationCheck (must stay last: consolidates every check above)
)


# ---------------------------------------------------------------- registration point for checks of other areas
# One line per check: (CheckClass, 'name of the check it runs after'). The factory registers the class under its
# `seo_category` and inserts its `name` into the run order right after that check (before 'qa' when the anchor is
# not registered). Owners: spec D (speed / links) appends here; C-area checks go in the tuples above.
EXTRA_CHECKS: list[tuple[type, str]] = [
]

# C1 requirement tags (REQUIREMENT_BY_CHECK, requirement_for_check) are re-exported from change_record_v2 (see the imports).


def run_order_with_extras(run_order, extras):
    """`run_order` with each extra check's name inserted after its anchor (before 'qa' when the anchor is missing)."""
    order = [name for name in run_order]
    for check_class, after in extras:
        if check_class.name in order:
            continue
        index = order.index(after) + 1 if after in order else (order.index('qa') if 'qa' in order else len(order))
        order.insert(index, check_class.name)
    return tuple(order)


class SeoCheckFactory:
    """Factory: check name -> a new check instance; create_all_in_run_order() -> every check, in CHECK_RUN_ORDER."""

    def __init__(self, classes_by_category=None, run_order=CHECK_RUN_ORDER, extra_checks=None):
        extras = list(EXTRA_CHECKS if extra_checks is None else extra_checks) if classes_by_category is None else list(extra_checks or [])
        self.classes_by_category = {category: tuple(classes) + tuple(c for c, _ in extras if c.seo_category == category)
                                    for category, classes in (classes_by_category or CHECK_CLASSES_BY_CATEGORY).items()}
        self.run_order = run_order_with_extras(run_order, extras)
        self.classes_by_name = {}
        for category, classes in self.classes_by_category.items():
            for check_class in classes:
                if check_class.seo_category != category:
                    raise ValueError(f'{check_class.__name__}.seo_category is {check_class.seo_category!r}, '
                                     f'but it is registered under {category!r}')
                self.classes_by_name[check_class.name] = check_class
        if sorted(self.run_order) != sorted(self.classes_by_name):
            raise ValueError('CHECK_RUN_ORDER must list every registered check name exactly once')

    def create(self, name):
        """One new check instance by its `name` (e.g. 'intent', 'technical', 'qa')."""
        return self.classes_by_name[name]()

    def create_category(self, category):
        """New instances of one category's checks ('on_page' | 'technical' | 'quality_assurance'), in run order."""
        return tuple(self.create(name) for name in self.run_order
                     if self.classes_by_name[name].seo_category == category)

    def check_classes_in_run_order(self):
        """The registered check classes in run order (no instances; for reading name / uses_model)."""
        return tuple(self.classes_by_name[name] for name in self.run_order)

    def create_all_in_run_order(self):
        """Every check, in the order the workflow runs them (later checks read earlier results)."""
        return tuple(self.create(name) for name in self.run_order)

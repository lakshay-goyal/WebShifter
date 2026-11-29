"""Technical checks (seo_category 'technical'): how search engines fetch, render, index and trust the page.

Files, in run order:
    media_technical_check.py        4  'media_technical'  image width/height, lazy-loading, weight/format
    page_technical_basics_check.py  5  'technical'        canonical, robots, lang, viewport, soft 404, slug
    structured_data_check.py        6  'structured_data'  strict JSON-LD @id graph of what is visible
    link_hygiene_check.py           10 'link_hygiene'     rel, redirects, insecure links, orphans, depth, accessible names
    indexability_check.py           11 'indexability'     robots directives, canonical edge cases, redirect chains
    hreflang_i18n_check.py          12 'hreflang_i18n'    hreflang + <html lang> (multi-locale / multi-market sites only)
    performance_check.py            13 'performance'      Core Web Vitals per device (field > lab), root causes,
                                                          Lighthouse topics, budgets, regressions, caching
    crawlability_check.py           14 'crawlability'     robots.txt rules, sitemap, host redirects, crawl errors

Shared helpers (not checks):
    robots_txt_parsing.py           robots.txt parsers used by crawlability (diagnostics) and indexability (Allow/Disallow)
    web_vitals_diagnosis.py         Web Vitals root causes for performance_check (LCP phases, CLS culprits, interactions)
"""

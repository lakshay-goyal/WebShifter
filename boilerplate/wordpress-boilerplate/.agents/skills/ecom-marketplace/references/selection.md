# Plugin selection contract

Research current official sources: [WordPress Plugin Directory](https://wordpress.org/plugins/), [WooCommerce Marketplace](https://woocommerce.com/products/) and each candidate's own documentation, pricing, changelog and support policy. Source locations checked 2026-11-11; specific prices and eligibility must be checked at selection time.

1. Turn required behavior into mandatory/optional acceptance criteria, volume estimates, budget currency/time horizon and supported surfaces. Existing selected plugins must be inventoried to avoid duplicates/conflicts.
2. Compare candidates on every mandatory requirement and actual native Checkout Block/HPOS/WP/PHP/Woo compatibility where relevant. Check REST/headless/native exposure explicitly; a frontend widget may not work in a mobile client.
3. Record source URL, retrieval date, version, pricing currency, monthly/annual/one-time charges, renewals, site/license count, required premium tiers, usage/transaction fees, external provider costs, trial limits, add-ons and estimated support/integration work. Normalize total cost to the agreed horizon and client volume. Unknown charges remain unknown.
4. Inspect update history, support, security advisories and data handling. A free plugin that lacks required behavior or creates unmaintainable dependencies is not suitable. Do not rely solely on ratings/download counts.
5. Select the cheapest suitable maintained solution across mandatory requirements and total cost; explain tradeoffs and rejected options. Compare custom build and long-term ownership only when needed. Preserve a PRD requirement for custom ownership/plugin distribution.
6. Record recommendation separately from user-approved expenditure, installation, activation and acceptance evidence. Use a test site for coexistence checks, and preserve rollback/export paths. Do not enable overlapping analytics/security/checkout mechanisms without verifying interactions.

Candidate fields: id, requirement_ids, marketplace_url, vendor_sources, checked_at, version, mandatory_coverage, gaps, compatibility, admin_controls, costs, normalized_total, currency, horizon_months, volume_assumptions, maintenance, data_export, decision, rationale, installation_status, verification_evidence.

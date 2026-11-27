<!-- platform:shopify -->
# Shopify marketplace selection

Use this only for services in the actual client PRD. No app is universally recommended and no recorded price is permanently current.

1. Read mandatory requirement IDs, chosen storefront/native surfaces, existing services, forecast volumes, currency and budget. Inspect native Shopify capabilities first and existing approved subscriptions second.
2. Search the [official Shopify App Store](https://apps.shopify.com/). Inspect full listings and vendor primary documentation for candidate fit. Search results, stars and “free to install” labels do not establish price or compatibility.
3. For each realistic candidate, record listing/vendor URLs and retrieval date, mandatory requirement pass/fail/unknown, Hydrogen API/SDK integration, native compatibility, target eligibility, permissions/customer-data access, merchant settings, maintenance/support and uninstall/export behavior.
4. Compare recurring fees, billing currency, annual commitment, installation fees, metered/contact/order usage, transaction/revenue share, required higher plan, paid API access, implementation work and maintenance. Calculate expected and high-usage monthly/annual total cost from client assumptions. Unknowns stay unknown. If the free tier lacks required headless API access, it is not a qualifying free option.
5. Reject candidates missing mandatory requirements; select the least total-cost qualifying option within the client's constraints. Explain tradeoffs and sensitivity to usage. Prefer existing paid infrastructure when it reduces total cost without compromising requirements. An explicitly named provider is a constraint; alternatives require an explicit scope decision.
6. Prototype uncertain integration in a development environment before treating it as supported. Record authenticated API, webhook, native or theme-only limits. Theme app blocks do not automatically render inside Hydrogen.
7. Write a concrete selected plan, cost/limits and installation/activation procedure. Make any missing subscription/install permission explicit only after preparing that result. Do not install or subscribe outside existing authorization. If none qualifies, use ecom-service with a build-versus-buy rationale.

`context/services/marketplace.json` should contain requirement_ids, candidates, selected_candidate, selection_rationale, forecast_assumptions, unresolved_questions and verified_at. Each candidate retains evidence URLs, costs/units and compatibility details rather than a single unverifiable score. Revalidate price/availability immediately before purchasing or enabling a service.
<!-- /platform -->
<!-- platform:wordpress -->
# Plugin selection contract

Research current official sources: [WordPress Plugin Directory](https://wordpress.org/plugins/), [WooCommerce Marketplace](https://woocommerce.com/products/) and each candidate's own documentation, pricing, changelog and support policy. Source locations checked 2026-11-11; specific prices and eligibility must be checked at selection time.

1. Turn required behavior into mandatory/optional acceptance criteria, volume estimates, budget currency/time horizon and supported surfaces. Existing selected plugins must be inventoried to avoid duplicates/conflicts.
2. Compare candidates on every mandatory requirement and actual native Checkout Block/HPOS/WP/PHP/Woo compatibility where relevant. Check REST/headless/native exposure explicitly; a frontend widget may not work in a mobile client.
3. Record source URL, retrieval date, version, pricing currency, monthly/annual/one-time charges, renewals, site/license count, required premium tiers, usage/transaction fees, external provider costs, trial limits, add-ons and estimated support/integration work. Normalize total cost to the agreed horizon and client volume. Unknown charges remain unknown.
4. Inspect update history, support, security advisories and data handling. A free plugin that lacks required behavior or creates unmaintainable dependencies is not suitable. Do not rely solely on ratings/download counts.
5. Select the cheapest suitable maintained solution across mandatory requirements and total cost; explain tradeoffs and rejected options. Compare custom build and long-term ownership only when needed. Preserve a PRD requirement for custom ownership/plugin distribution.
6. Record recommendation separately from user-approved expenditure, installation, activation and acceptance evidence. Use a test site for coexistence checks, and preserve rollback/export paths. Do not enable overlapping analytics/security/checkout mechanisms without verifying interactions.

Candidate fields: id, requirement_ids, marketplace_url, vendor_sources, checked_at, version, mandatory_coverage, gaps, compatibility, admin_controls, costs, normalized_total, currency, horizon_months, volume_assumptions, maintenance, data_export, decision, rationale, installation_status, verification_evidence.
<!-- /platform -->

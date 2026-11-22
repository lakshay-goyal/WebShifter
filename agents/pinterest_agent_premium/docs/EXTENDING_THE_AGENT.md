# Add a capability through its class and factory registration

Business services receive dependencies through constructors. Sources, reasoning,
publication, catalog validation, content planning, metrics and landing-page review
have named constructor registries in `PinterestGrowthApplicationFactory`.
Choose the registered provider name in configuration. Implementations return the
same validated domain records; workflow nodes have no platform-specific branches.

## Add a new review feature without changing the graph

The `GrowthReviewFeature` port has one method: `prepare_review_findings(snapshot,
start, end, now)`. It receives the validated tenant snapshot and exact reporting
window. Register your class builder, select its name, and its result appears in
both JSON and Markdown reports under `additional_feature_results`.

```python
from datetime import UTC, datetime
from pathlib import Path

from pinterest_agent_premium.application_factories.pinterest_growth_application_factory import (
    PinterestGrowthApplicationFactory,
)
from pinterest_agent_premium.domain_models.growth_configuration_models import (
    PinterestGrowthConfiguration,
)


class MerchantCategoryCoverageReviewFeature:
    def prepare_review_findings(self, snapshot, start, end, now):
        return {
            "categories": sorted({product.category for product in snapshot.products}),
            "product_count": len(snapshot.products),
            "status": "measured_from_supplied_catalog",
        }


configuration = PinterestGrowthConfiguration.load_from_json_file(Path("client-config.json"))
configuration = PinterestGrowthConfiguration.model_validate(
    {
        **configuration.model_dump(),
        "extra_review_feature_names": ["merchant_category_coverage"],
    }
)
factory = PinterestGrowthApplicationFactory(configuration)
factory.review_features.register_constructor(
    "merchant_category_coverage", lambda config: MerchantCategoryCoverageReviewFeature()
)
application = factory.build_growth_application()
application.reviews.run_growth_review("weekly", datetime.now(UTC))
```

Use only tenant-scoped supplied evidence and return JSON-compatible values. Do not
place publication or ad spending inside a review feature: these require exact
selection, approval and their own deterministic execution paths. Unknown source
coverage stays unknown. Keep one cohesive responsibility per class.

## Replace a source or storage implementation

Implement `MerchantSnapshotSource.collect_merchant_snapshot(tenant_id)` and return
a validated `MerchantMarketingSnapshot`. Register its builder through
`factory.sources.register_constructor("warehouse", constructor)` and select
`source_provider: "warehouse"`. Read-only Pinterest reporting is a built-in
example; see [LIVE_REPORTING_SOURCE.md](LIVE_REPORTING_SOURCE.md).

Inject another repository through `PinterestGrowthApplicationFactory(configuration,
repository=your_repository)`. It must implement the small record, publication and
budget ports used by the application. Preserve transactionally claimed jobs,
immutable exact approvals, tenant boundaries, durable media deduplication,
uncertain holds and budget reservations. A plain dictionary is not a substitute
for durable production coordination.

Add behavior tests with a temporary database and fake model/HTTP boundaries. The
extension test demonstrates a new feature running through the compiled graph
without editing its nodes.

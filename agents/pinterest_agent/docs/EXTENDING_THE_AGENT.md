# Add a feature without editing the graph

Implement a cohesive class with the small `LaunchFeature` contract. Register the
builder under an explicit name and add that name to `extra_feature_names` in the
merchant config. The result appears in `additional_feature_results` in the handoff.

```python
from datetime import UTC, datetime
from pathlib import Path
from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.domain_models.pinterest_configuration_models import (
    PinterestLaunchConfiguration,
)


class ProductCategoryCoverageReportFeature:
    def prepare_deliverable(self, merchant, catalog, now):
        return {
            "categories": sorted({product.category for product in catalog.products}),
            "product_count": len(catalog.products),
            "status": "measured_from_supplied_catalog",
        }


config = PinterestLaunchConfiguration.load_from_json_file(Path("client-config.json"))
config = config.model_copy(
    update={"extra_feature_names": [*config.extra_feature_names, "category_coverage_report"]}
)
factory = PinterestLaunchApplicationFactory(config)
factory.extra_features.register_provider_builder(
    "category_coverage_report", lambda configuration: ProductCategoryCoverageReportFeature()
)
application = factory.build_application()
application.launch_workflow.prepare_launch_handoff(datetime.now(UTC))
```

New sources implement `MerchantCatalogReader.read_catalog_snapshot(merchant)` and
return a validated tenant-scoped `CatalogSnapshot`; register through
`factory.catalog_readers.register_provider_builder`. New intelligence adapters
implement `ProductCreativeSelector`; the drafting service independently validates
its product, keyword and fact-key selections before generating any copy.

Keep truthful unknown coverage and failure behavior in substitute adapters.
Add a behavior test with temporary state and no remote calls. See the extension
test in the test suite for a complete executable feature registration example.

Use the explicit `publication_repository` and `handoff_writer` arguments to
`build_application` to replace persistence/export. The repository port requires
immutable approvals, transactional claims and terminal uncertain outcomes.

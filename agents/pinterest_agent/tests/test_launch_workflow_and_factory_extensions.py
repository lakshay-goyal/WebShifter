import json
from datetime import timedelta
from pathlib import Path

import pytest
from conftest import NOW

from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.domain_models.merchant_catalog_models import MerchantProfile, ProductRecord
from pinterest_agent.domain_models.pinterest_configuration_models import (
    PinterestLaunchConfiguration,
)
from pinterest_agent.infrastructure_adapters.json_merchant_catalog_reader import (
    CommerceExportMerchantCatalogReader,
)


def test_complete_offline_handoff_preserves_unknowns_and_blocks_unavailable_product(application):
    state = application.launch_workflow.prepare_launch_handoff(NOW)
    result = state["result"]
    assert len(result.pin_drafts) == 1
    assert result.baseline["catalog_products"] == 2
    assert result.baseline["attributed_revenue"] is None
    assert all(task.status == "pending" for task in result.setup_tasks)
    assert (
        result.additional_feature_results["ads_setup_proposal"]["status"]
        == "proposal_only_not_activated"
    )
    assert result.boards[0].keyword_sources == ["synthetic-research-fixture:not-a-live-trend"]
    assert result.seasonal_calendar[0]["relative_interest"] is None
    root = Path(state["handoff_directory"])
    assert (root / "HANDOFF.md").exists()
    pin = result.pin_drafts[0]
    assert "utm_source=pinterest" in pin.destination_url
    assert "solid oak" in pin.description
    assert 'width="1000" height="1500"' in (root / pin.editable_template_path).read_text()
    assert "not API media" in (root / "HANDOFF.md").read_text()
    assert (
        application.publication_repository.read_publication_status(result.tenant_id, pin.pin_id)[
            "state"
        ]
        == "draft"
    )


def test_new_feature_is_registered_without_modifying_workflow(configuration):
    class CategoryCoverageFeature:
        def prepare_deliverable(self, merchant, catalog, now):
            return {"categories": sorted({item.category for item in catalog.products})}

    config = configuration.model_copy(update={"extra_feature_names": ["category_coverage"]})
    factory = PinterestLaunchApplicationFactory(config)
    factory.extra_features.register_provider_builder(
        "category_coverage", lambda config: CategoryCoverageFeature()
    )
    state = factory.build_application().launch_workflow.prepare_launch_handoff(NOW)
    assert state["result"].additional_feature_results == {
        "category_coverage": {"categories": ["Living Room"]}
    }


def test_stale_catalog_does_not_create_launch_drafts(application):
    result = application.launch_workflow.prepare_launch_handoff(NOW + timedelta(days=4))["result"]
    assert result.pin_drafts == []
    assert any(item.code == "stale_catalog" for item in result.findings)


def test_future_catalog_rejected(application, configuration):
    data = json.loads(configuration.catalog_path.read_text())
    data["collected_at"] = (NOW + timedelta(days=1)).isoformat()
    configuration.catalog_path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="future"):
        application.launch_workflow.prepare_launch_handoff(NOW)


def test_tenant_mismatch_rejected(application, configuration):
    data = json.loads(configuration.catalog_path.read_text())
    data["tenant_id"] = "other-client"
    configuration.catalog_path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="another tenant"):
        application.launch_workflow.prepare_launch_handoff(NOW)


@pytest.mark.parametrize(
    "url",
    [
        "",
        "http://example.com/p",
        "https://127.0.0.1/p",
        "https://localhost/p",
        "https://name:secret@example.com/p",
    ],
)
def test_private_or_invalid_destination_is_rejected(url):
    with pytest.raises(ValueError):
        ProductRecord(product_id="p1", title="Table", category="Furniture", product_url=url)


def test_future_research_evidence_rejected(application, configuration):
    data = json.loads(configuration.research_path.read_text())
    data[0]["observed_at"] = (NOW + timedelta(days=1)).isoformat()
    configuration.research_path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="future"):
        application.launch_workflow.prepare_launch_handoff(NOW)


def test_duplicate_product_ids_fail_before_artifacts(application, configuration):
    data = json.loads(configuration.catalog_path.read_text())
    data["products"].append(data["products"][0])
    configuration.catalog_path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="Duplicate product"):
        application.launch_workflow.prepare_launch_handoff(NOW)


def test_setup_verified_status_requires_evidence():
    with pytest.raises(ValueError, match="require a reference"):
        MerchantProfile(
            tenant_id="demo",
            brand_name="Brand",
            storefront_url="https://example.com",
            store_platform="shopify",
            market="US",
            setup_evidence=[{"task_id": "business_account", "status": "verified"}],
        )


def test_configuration_paths_resolve_against_config_file(tmp_path, configuration):
    values = configuration.model_dump(mode="json")
    values["catalog_path"] = "data/catalog.json"
    path = tmp_path / "config.json"
    path.write_text(json.dumps(values))
    result = PinterestLaunchConfiguration.load_from_json_file(path)
    assert result.catalog_path == tmp_path / "data/catalog.json"


def test_woocommerce_export_does_not_infer_image_rights(tmp_path, configuration):
    path = tmp_path / "woo.json"
    path.write_text(
        json.dumps(
            {
                "tenant_id": "demo-store",
                "collected_at": NOW.isoformat(),
                "products": [
                    {
                        "id": 1,
                        "name": "Table",
                        "permalink": "https://example.com/table",
                        "price": "20",
                        "stock_status": "instock",
                    }
                ],
            }
        )
    )
    merchant = configuration.merchant.model_copy(update={"store_platform": "woocommerce"})
    catalog = CommerceExportMerchantCatalogReader(path, "woocommerce").read_catalog_snapshot(
        merchant
    )
    assert catalog.products[0].image_rights_confirmed is False
    assert catalog.products[0].currency is None


def test_unflattened_shopify_variants_are_rejected(tmp_path, configuration):
    path = tmp_path / "shopify.json"
    path.write_text(
        json.dumps(
            {
                "tenant_id": "demo-store",
                "collected_at": NOW.isoformat(),
                "products": [{"variants": [{"price": "10"}]}],
            }
        )
    )
    with pytest.raises(ValueError, match="variants"):
        CommerceExportMerchantCatalogReader(path, "shopify").read_catalog_snapshot(
            configuration.merchant
        )

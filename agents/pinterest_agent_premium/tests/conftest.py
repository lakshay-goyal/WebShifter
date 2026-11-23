from datetime import UTC, datetime
from pathlib import Path

import pytest

from pinterest_agent_premium.domain_models.growth_configuration_models import (
    PinterestGrowthConfiguration,
)
from pinterest_agent_premium.domain_models.marketing_evidence_models import (
    MerchantMarketingSnapshot,
)
from pinterest_agent_premium.feature_services.catalog_quality_validation_service import (
    CatalogQualityValidationService,
)
from pinterest_agent_premium.feature_services.pinterest_content_planning_service import (
    PinterestContentPlanningService,
)
from pinterest_agent_premium.infrastructure_adapters.sqlite_marketing_record_repository import (
    SqliteMarketingRecordRepository,
)


@pytest.fixture
def now():
    return datetime(2026, 11, 22, 12, tzinfo=UTC)


@pytest.fixture
def snapshot():
    return MerchantMarketingSnapshot.model_validate_json(
        (Path(__file__).parents[1] / "examples/merchant_snapshot.json").read_text()
    )


@pytest.fixture
def configuration(tmp_path, snapshot):
    source = tmp_path / "snapshot.json"
    source.write_text(snapshot.model_dump_json())
    return PinterestGrowthConfiguration(
        tenant_id="demo",
        brand_name="Example Home",
        snapshot_path=str(source),
        database_path=str(tmp_path / "data.sqlite3"),
        report_directory=str(tmp_path / "reports"),
        allowed_product_hosts=("store.example.com",),
        allowed_image_hosts=("cdn.example.com",),
    )


@pytest.fixture
def repository(configuration):
    return SqliteMarketingRecordRepository(Path(configuration.database_path))


@pytest.fixture
def draft(configuration, snapshot, now, repository):
    planner = PinterestContentPlanningService(
        configuration, CatalogQualityValidationService(configuration)
    )
    result = planner.create_verified_product_pin_drafts(snapshot, now)[0]
    repository.save_pin_draft(result)
    return result

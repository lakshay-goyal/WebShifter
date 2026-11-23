"""The composition root owns concrete construction; workflows never branch on platforms."""

from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Generic, TypeVar

from ..feature_services.approved_pin_publishing_service import ApprovedPinPublishingService
from ..feature_services.catalog_quality_validation_service import CatalogQualityValidationService
from ..feature_services.paid_growth_readiness_planning_service import (
    PaidGrowthReadinessPlanningService,
)
from ..feature_services.pin_content_quality_validation_service import (
    PinContentQualityValidationService,
)
from ..feature_services.pinterest_content_planning_service import PinterestContentPlanningService
from ..feature_services.pinterest_landing_page_opportunity_service import (
    PinterestLandingPageOpportunityService,
)
from ..feature_services.pinterest_performance_metrics_calculator import (
    PinterestPerformanceMetricsCalculator,
)
from ..feature_services.selected_pin_approval_service import SelectedPinApprovalService
from ..infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
    AuthenticatedBoilerplateMarketingSnapshotSource,
)
from ..infrastructure_adapters.json_merchant_snapshot_source import JsonMerchantSnapshotSource
from ..infrastructure_adapters.openrouter_growth_recommendation_provider import (
    OfflineGrowthRecommendationProvider,
    OpenRouterGrowthRecommendationProvider,
)
from ..infrastructure_adapters.pinterest_api_reporting_snapshot_source import (
    PinterestApiReportingSnapshotSource,
    PinterestReportingSourceConfiguration,
)
from ..infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    DryRunPinPublisher,
    PinterestApiV5PinPublisher,
)
from ..infrastructure_adapters.portable_growth_report_writer import PortableGrowthReportWriter
from ..infrastructure_adapters.sqlite_marketing_record_repository import (
    SqliteMarketingRecordRepository,
)
from ..service_contracts.marketing_service_ports import GrowthReviewFeature
from ..workflow_graphs.pinterest_growth_review_workflow import PinterestGrowthReviewWorkflow

T = TypeVar("T")


class ServiceConstructorRegistry(Generic[T]):
    def __init__(self):
        self._constructors: dict[str, Callable[..., T]] = {}

    def register_constructor(self, name: str, constructor: Callable[..., T]) -> None:
        if not name or name in self._constructors:
            raise ValueError("Constructor name is empty or already registered")
        self._constructors[name] = constructor

    def build_registered_service(self, name: str, *dependencies) -> T:
        if name not in self._constructors:
            raise ValueError(f"Unknown service provider: {name}")
        return self._constructors[name](*dependencies)


@dataclass(frozen=True)
class PinterestGrowthApplication:
    reviews: PinterestGrowthReviewWorkflow
    approvals: SelectedPinApprovalService
    publishing: ApprovedPinPublishingService
    records: SqliteMarketingRecordRepository


class PinterestGrowthApplicationFactory:
    def __init__(self, configuration, repository=None):
        self._configuration = configuration
        self._repository = repository
        self.sources = ServiceConstructorRegistry()
        self.reasoners = ServiceConstructorRegistry()
        self.publishers = ServiceConstructorRegistry()
        self.catalog_validators = ServiceConstructorRegistry()
        self.content_planners = ServiceConstructorRegistry()
        self.metrics_calculators = ServiceConstructorRegistry()
        self.landing_page_reviewers = ServiceConstructorRegistry()
        self.review_features: ServiceConstructorRegistry[GrowthReviewFeature] = (
            ServiceConstructorRegistry()
        )
        self.sources.register_constructor(
            "json", lambda config: JsonMerchantSnapshotSource(Path(config.snapshot_path))
        )
        self.sources.register_constructor(
            "boilerplate_http",
            lambda config: AuthenticatedBoilerplateMarketingSnapshotSource(config.source_options),
        )
        self.sources.register_constructor(
            "pinterest_reporting", self._build_pinterest_reporting_source
        )
        self.sources.register_constructor(
            "boilerplate_pinterest_reporting", self._build_boilerplate_reporting_source
        )
        self.reasoners.register_constructor(
            "offline", lambda config, records: OfflineGrowthRecommendationProvider()
        )
        self.reasoners.register_constructor(
            "openrouter",
            lambda config, records: OpenRouterGrowthRecommendationProvider(config, records),
        )
        self.publishers.register_constructor("dry_run", lambda config: DryRunPinPublisher())
        self.publishers.register_constructor(
            "pinterest_v5",
            lambda config: PinterestApiV5PinPublisher(config.pinterest_token_environment),
        )
        self.catalog_validators.register_constructor(
            "default", lambda config: CatalogQualityValidationService(config)
        )
        self.content_planners.register_constructor(
            "default", lambda config, validator: PinterestContentPlanningService(config, validator)
        )
        self.metrics_calculators.register_constructor(
            "default", lambda config: PinterestPerformanceMetricsCalculator()
        )
        self.landing_page_reviewers.register_constructor(
            "default", lambda config: PinterestLandingPageOpportunityService()
        )

    @staticmethod
    def _build_boilerplate_reporting_source(configuration):
        options = dict(configuration.source_options.get("reporting", {}))
        if {"account_id", "token_environment"}.intersection(options):
            raise ValueError("Reporting account and token belong in server configuration")
        return PinterestApiReportingSnapshotSource(
            AuthenticatedBoilerplateMarketingSnapshotSource(configuration.source_options),
            PinterestReportingSourceConfiguration(
                account_id=configuration.pinterest_account_id,
                token_environment=configuration.pinterest_token_environment,
                **options,
            ),
        )

    @staticmethod
    def _build_pinterest_reporting_source(configuration):
        options = dict(configuration.source_options)
        if {"account_id", "token_environment"}.intersection(options):
            raise ValueError(
                "Reporting account and token reference belong in the main configuration"
            )
        reporting_configuration = PinterestReportingSourceConfiguration(
            account_id=configuration.pinterest_account_id,
            token_environment=configuration.pinterest_token_environment,
            **options,
        )
        return PinterestApiReportingSnapshotSource(
            JsonMerchantSnapshotSource(Path(configuration.snapshot_path)),
            reporting_configuration,
        )

    def build_growth_application(self) -> PinterestGrowthApplication:
        config = self._configuration
        if len(config.extra_review_feature_names) != len(set(config.extra_review_feature_names)):
            raise ValueError("Additional review feature names must be unique")
        records = self._repository or SqliteMarketingRecordRepository(Path(config.database_path))
        source = self.sources.build_registered_service(config.source_provider, config)
        reasoner = self.reasoners.build_registered_service(
            config.reasoning_provider, config, records
        )
        publisher = self.publishers.build_registered_service(config.publisher_provider, config)
        validator = self.catalog_validators.build_registered_service(
            config.catalog_validator_provider, config
        )
        planner = self.content_planners.build_registered_service(
            config.content_planner_provider, config, validator
        )
        metrics = self.metrics_calculators.build_registered_service(
            config.metrics_calculator_provider, config
        )
        writer = PortableGrowthReportWriter(Path(config.report_directory), config.brand_name)
        return PinterestGrowthApplication(
            reviews=PinterestGrowthReviewWorkflow(
                config,
                source,
                metrics,
                validator,
                planner,
                reasoner,
                records,
                writer,
                PaidGrowthReadinessPlanningService(),
                self.landing_page_reviewers.build_registered_service(
                    config.landing_page_reviewer_provider, config
                ),
                {
                    name: self.review_features.build_registered_service(name, config)
                    for name in config.extra_review_feature_names
                },
            ),
            approvals=SelectedPinApprovalService(config, records, records),
            publishing=ApprovedPinPublishingService(
                config,
                source,
                records,
                records,
                validator,
                publisher,
                PinContentQualityValidationService(),
            ),
            records=records,
        )

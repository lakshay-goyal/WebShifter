"""Composition root: choose adapters once; business capabilities stay platform-neutral."""

from dataclasses import dataclass

from pinterest_agent.application_factories.named_provider_builder_registry import (
    NamedProviderBuilderRegistry,
)
from pinterest_agent.feature_services.catalog_quality_validation_service import (
    CatalogQualityValidationService,
)
from pinterest_agent.feature_services.due_pin_scheduler_service import DuePinSchedulerService
from pinterest_agent.feature_services.grounded_pin_draft_creation_service import (
    GroundedPinDraftCreationService,
)
from pinterest_agent.feature_services.native_pinterest_setup_checklist_service import (
    NativePinterestSetupChecklistService,
)
from pinterest_agent.feature_services.pin_analytics_collection_service import (
    PinAnalyticsCollectionService,
)
from pinterest_agent.feature_services.pin_content_quality_validation_service import (
    PinContentQualityValidationService,
)
from pinterest_agent.feature_services.pinterest_baseline_and_ads_proposal_service import (
    OptionalPinterestAdsSetupProposalFeature,
    PinterestBaselineReportService,
)
from pinterest_agent.feature_services.pinterest_board_and_calendar_planning_service import (
    PinterestBoardAndCalendarPlanningService,
)
from pinterest_agent.feature_services.product_change_reconciliation_service import (
    ProductChangeReconciliationService,
)
from pinterest_agent.feature_services.selected_pin_launch_publication_service import (
    SelectedPinLaunchPublicationService,
)
from pinterest_agent.infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
    AuthenticatedBoilerplateCatalogReader,
    AuthenticatedBoilerplateKeywordReader,
    AuthenticatedBoilerplateSnapshotReader,
)
from pinterest_agent.infrastructure_adapters.editable_svg_pin_template_renderer import (
    EditableSvgPinTemplateRenderer,
)
from pinterest_agent.infrastructure_adapters.json_keyword_evidence_reader import (
    JsonKeywordEvidenceReader,
)
from pinterest_agent.infrastructure_adapters.json_merchant_catalog_reader import (
    CanonicalJsonMerchantCatalogReader,
    CommerceExportMerchantCatalogReader,
)
from pinterest_agent.infrastructure_adapters.openrouter_product_creative_selector import (
    BudgetedProductCreativeSelector,
    OfflineProductCreativeSelector,
    OpenRouterProductCreativeSelector,
)
from pinterest_agent.infrastructure_adapters.pillow_pin_creative_renderer import (
    PillowPinCreativeRenderer,
)
from pinterest_agent.infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    DryRunPinterestPinPublisher,
    PinterestApiV5PinAnalyticsReader,
    PinterestApiV5PinPublisher,
)
from pinterest_agent.infrastructure_adapters.pinterest_oauth_token_provider import (
    PinterestOAuthTokenProvider,
    SqlitePinterestTokenStore,
)
from pinterest_agent.infrastructure_adapters.portable_pinterest_handoff_writer import (
    PortablePinterestHandoffWriter,
)
from pinterest_agent.infrastructure_adapters.sqlite_pin_analytics_repository import (
    SqlitePinAnalyticsRepository,
)
from pinterest_agent.infrastructure_adapters.sqlite_pin_publication_repository import (
    SqlitePinPublicationRepository,
)
from pinterest_agent.workflow_graphs.pinterest_commerce_launch_workflow import (
    PinterestCommerceLaunchWorkflow,
)


@dataclass(frozen=True)
class PinterestLaunchApplication:
    launch_workflow: PinterestCommerceLaunchWorkflow
    publication_service: SelectedPinLaunchPublicationService
    publication_repository: SqlitePinPublicationRepository
    analytics_repository: SqlitePinAnalyticsRepository | None = None
    token_provider: PinterestOAuthTokenProvider | None = None
    scheduler_service: DuePinSchedulerService | None = None
    product_change_service: ProductChangeReconciliationService | None = None
    analytics_service: PinAnalyticsCollectionService | None = None


def build_tenant_token_provider(config, http_client=None) -> PinterestOAuthTokenProvider:
    """Encrypted OAuth store beside the publication DB; static token env is the fallback."""
    return PinterestOAuthTokenProvider(
        config.merchant.tenant_id,
        SqlitePinterestTokenStore(
            config.publishing_database_path.with_name("pinterest-oauth.sqlite3")
        ),
        config.pinterest_oauth_client_id_environment,
        config.pinterest_oauth_client_secret_environment,
        config.pinterest_token_encryption_key_environment,
        config.pinterest_token_environment,
        http_client,
    )


class PinterestLaunchApplicationFactory:
    def __init__(
        self,
        configuration,
        *,
        snapshot_reader=None,
        token_provider=None,
        pinterest_http_client=None,
        image_fetcher=None,
    ):
        self.configuration = configuration
        # One shared plugin-feed reader per application keeps a prepare to a single fetch.
        self.snapshot_reader = snapshot_reader
        if self.snapshot_reader is None and configuration.catalog_reader == "boilerplate_http":
            self.snapshot_reader = AuthenticatedBoilerplateSnapshotReader(
                configuration.source_options
            )
        self.token_provider = token_provider or build_tenant_token_provider(configuration)
        self.pinterest_http_client = pinterest_http_client
        self.image_fetcher = image_fetcher
        self.catalog_readers = NamedProviderBuilderRegistry()
        self.creative_selectors = NamedProviderBuilderRegistry()
        self.publishers = NamedProviderBuilderRegistry()
        self.extra_features = NamedProviderBuilderRegistry()
        self.catalog_readers.register_provider_builder(
            "canonical_json", lambda config: CanonicalJsonMerchantCatalogReader(config.catalog_path)
        )
        self.catalog_readers.register_provider_builder(
            "boilerplate_http",
            lambda config: AuthenticatedBoilerplateCatalogReader(
                config.source_options, snapshot_reader=self.snapshot_reader
            ),
        )
        self.catalog_readers.register_provider_builder(
            "shopify_export",
            lambda config: CommerceExportMerchantCatalogReader(config.catalog_path, "shopify"),
        )
        self.catalog_readers.register_provider_builder(
            "woocommerce_export",
            lambda config: CommerceExportMerchantCatalogReader(config.catalog_path, "woocommerce"),
        )
        self.creative_selectors.register_provider_builder(
            "offline", lambda config: OfflineProductCreativeSelector()
        )
        self.creative_selectors.register_provider_builder(
            "openrouter",
            lambda config: BudgetedProductCreativeSelector(
                OpenRouterProductCreativeSelector(
                    config.openrouter_model,
                    config.openrouter_api_key_environment,
                    config.max_model_calls_per_run,
                ),
                OfflineProductCreativeSelector(),
                config.prepare_model_time_budget_seconds,
            ),
        )
        self.publishers.register_provider_builder(
            "dry_run", lambda config: DryRunPinterestPinPublisher()
        )
        self.publishers.register_provider_builder(
            "live",
            lambda config: PinterestApiV5PinPublisher(
                self.token_provider, self.pinterest_http_client
            ),
        )
        self.extra_features.register_provider_builder(
            "ads_setup_proposal", lambda config: OptionalPinterestAdsSetupProposalFeature()
        )

    def build_application(self, *, publication_repository=None, handoff_writer=None):
        config = self.configuration
        catalog_reader = self.catalog_readers.build_registered_provider(
            config.catalog_reader, config
        )
        selector = self.creative_selectors.build_registered_provider(
            config.intelligence_provider, config
        )
        publisher = self.publishers.build_registered_provider(config.publication_mode, config)
        validator = CatalogQualityValidationService(config.max_catalog_age_hours)
        repository = publication_repository or SqlitePinPublicationRepository(
            config.publishing_database_path
        )
        writer = handoff_writer or PortablePinterestHandoffWriter(
            config.output_directory, EditableSvgPinTemplateRenderer()
        )
        features = {
            name: self.extra_features.build_registered_provider(name, config)
            for name in config.extra_feature_names
        }
        analytics_repository = SqlitePinAnalyticsRepository(config.publishing_database_path)
        renderer = (
            PillowPinCreativeRenderer(config.output_directory, self.image_fetcher)
            if config.creative_renderer == "pillow"
            else None
        )
        publication_service = SelectedPinLaunchPublicationService(
            config,
            repository,
            catalog_reader,
            validator,
            publisher,
            PinContentQualityValidationService(),
            event_recorder=analytics_repository,
            creative_root=config.output_directory / config.merchant.tenant_id,
        )
        analytics_service = PinAnalyticsCollectionService(
            config,
            repository,
            PinterestApiV5PinAnalyticsReader(self.token_provider, self.pinterest_http_client)
            if config.publication_mode == "live"
            else None,
            analytics_repository,
        )
        return PinterestLaunchApplication(
            launch_workflow=PinterestCommerceLaunchWorkflow(
                config,
                catalog_reader,
                (
                    AuthenticatedBoilerplateKeywordReader(
                        config.source_options,
                        config.merchant.tenant_id,
                        snapshot_reader=self.snapshot_reader,
                    )
                    if config.catalog_reader == "boilerplate_http"
                    else JsonKeywordEvidenceReader(config.research_path)
                ),
                validator,
                NativePinterestSetupChecklistService(),
                PinterestBoardAndCalendarPlanningService(config.max_research_age_days),
                GroundedPinDraftCreationService(selector, renderer, config.copy_locale),
                PinterestBaselineReportService(analytics_repository),
                writer,
                repository,
                features,
            ),
            publication_service=publication_service,
            publication_repository=repository,
            analytics_repository=analytics_repository,
            token_provider=self.token_provider,
            scheduler_service=DuePinSchedulerService(
                config, repository, publication_service, analytics_service
            ),
            product_change_service=ProductChangeReconciliationService(
                config, repository, catalog_reader, validator, analytics_repository
            ),
            analytics_service=analytics_service,
        )

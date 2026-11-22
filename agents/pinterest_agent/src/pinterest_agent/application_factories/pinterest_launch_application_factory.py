"""Composition root: choose adapters once; business capabilities stay platform-neutral."""

from dataclasses import dataclass

from pinterest_agent.application_factories.named_provider_builder_registry import (
    NamedProviderBuilderRegistry,
)
from pinterest_agent.feature_services.catalog_quality_validation_service import (
    CatalogQualityValidationService,
)
from pinterest_agent.feature_services.grounded_pin_draft_creation_service import (
    GroundedPinDraftCreationService,
)
from pinterest_agent.feature_services.native_pinterest_setup_checklist_service import (
    NativePinterestSetupChecklistService,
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
from pinterest_agent.feature_services.selected_pin_launch_publication_service import (
    SelectedPinLaunchPublicationService,
)
from pinterest_agent.infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
    AuthenticatedBoilerplateCatalogReader,
    AuthenticatedBoilerplateKeywordReader,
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
    OfflineProductCreativeSelector,
    OpenRouterProductCreativeSelector,
)
from pinterest_agent.infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    DryRunPinterestPinPublisher,
    PinterestApiV5PinPublisher,
)
from pinterest_agent.infrastructure_adapters.portable_pinterest_handoff_writer import (
    PortablePinterestHandoffWriter,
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


class PinterestLaunchApplicationFactory:
    def __init__(self, configuration):
        self.configuration = configuration
        self.catalog_readers = NamedProviderBuilderRegistry()
        self.creative_selectors = NamedProviderBuilderRegistry()
        self.publishers = NamedProviderBuilderRegistry()
        self.extra_features = NamedProviderBuilderRegistry()
        self.catalog_readers.register_provider_builder(
            "canonical_json", lambda config: CanonicalJsonMerchantCatalogReader(config.catalog_path)
        )
        self.catalog_readers.register_provider_builder(
            "boilerplate_http",
            lambda config: AuthenticatedBoilerplateCatalogReader(config.source_options),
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
            lambda config: OpenRouterProductCreativeSelector(
                config.openrouter_model,
                config.openrouter_api_key_environment,
                config.max_model_calls_per_run,
            ),
        )
        self.publishers.register_provider_builder(
            "dry_run", lambda config: DryRunPinterestPinPublisher()
        )
        self.publishers.register_provider_builder(
            "live", lambda config: PinterestApiV5PinPublisher(config.pinterest_token_environment)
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
        return PinterestLaunchApplication(
            launch_workflow=PinterestCommerceLaunchWorkflow(
                config,
                catalog_reader,
                (
                    AuthenticatedBoilerplateKeywordReader(
                        config.source_options, config.merchant.tenant_id
                    )
                    if config.catalog_reader == "boilerplate_http"
                    else JsonKeywordEvidenceReader(config.research_path)
                ),
                validator,
                NativePinterestSetupChecklistService(),
                PinterestBoardAndCalendarPlanningService(config.max_research_age_days),
                GroundedPinDraftCreationService(selector),
                PinterestBaselineReportService(),
                writer,
                repository,
                features,
            ),
            publication_service=SelectedPinLaunchPublicationService(
                config,
                repository,
                catalog_reader,
                validator,
                publisher,
                PinContentQualityValidationService(),
            ),
            publication_repository=repository,
        )

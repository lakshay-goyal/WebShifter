"""Application factory."""

from __future__ import annotations

from collections.abc import Callable

from whatsapp_agent_premium.application.client_automation_service import (
    ClientWhatsAppAutomationService,
)
from whatsapp_agent_premium.application.environment_credentials import EnvironmentCredentialReader
from whatsapp_agent_premium.application.execution_route_validation import (
    ExecutionRouteCompatibilityValidator,
)
from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings
from whatsapp_agent_premium.campaigns.campaign_approval_and_dispatch import (
    CampaignApprovalAndDispatchService,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    UnsupportedExecutionRouteError,
)
from whatsapp_agent_premium.data_models.integration_options import WorkflowExecutionRoute
from whatsapp_agent_premium.data_sources.combined_client_data_sources import (
    CombinedClientDataSource,
)
from whatsapp_agent_premium.data_sources.source_factory import ClientDataSourceFactory
from whatsapp_agent_premium.messaging.event_ingestion_and_receipts import (
    StoreAndWhatsAppEventIngestionService,
)
from whatsapp_agent_premium.messaging.meta_cloud_message_delivery import (
    MetaCloudWhatsAppDeliveryClient,
)
from whatsapp_agent_premium.messaging.offline_message_delivery import (
    OfflineWhatsAppDeliveryClient,
)
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.sqlite_tenant_repository import (
    SqliteTenantRecordRepository,
)
from whatsapp_agent_premium.persistence.supabase_postgres_repository import (
    SupabasePostgresTenantRecordRepository,
)
from whatsapp_agent_premium.privacy.customer_data_protection import (
    CustomerDataCollectionAndPrivacyService,
)
from whatsapp_agent_premium.reporting.crm_webhook_delivery import CrmWebhookReportDeliveryClient
from whatsapp_agent_premium.reporting.offline_performance_review import (
    OfflinePerformanceReviewGenerator,
)
from whatsapp_agent_premium.reporting.openai_performance_review import (
    OpenAIPerformanceReviewGenerator,
)
from whatsapp_agent_premium.reporting.performance_metric_calculations import (
    WhatsAppPerformanceMetricsCalculator,
)
from whatsapp_agent_premium.reporting.report_file_publishing import PerformanceReportFilePublisher
from whatsapp_agent_premium.reporting.scheduled_performance_review import (
    ScheduledPerformanceReviewWorkflow,
)


class RegisteredComponentFactory:
    """Store named constructors so a new implementation can be added without changing business services."""

    def __init__(self, builders: dict[str, Callable]):
        self.builders = dict(builders)

    def register_component_builder(self, name: str, builder: Callable):
        """Register a named constructor; reject duplicate registrations."""
        if name in self.builders:
            raise ConfigurationError("Builder already registered")
        self.builders[name] = builder

    def create_registered_component(self, name: str, *args):
        """Call the selected registered constructor without implementing business workflows."""
        if name not in self.builders:
            raise ConfigurationError(f"Unavailable implementation: {name}")
        return self.builders[name](*args)


class WhatsAppDeliveryClientFactory(RegisteredComponentFactory):
    """Construct offline or Meta delivery clients from client connection settings."""

    def __init__(self):
        super().__init__(
            {
                "dry_run": lambda tenant_settings, credentials: OfflineWhatsAppDeliveryClient(
                    tenant_settings.whatsapp
                ),
                "META_CLOUD_API": lambda tenant_settings, credentials: (
                    MetaCloudWhatsAppDeliveryClient(tenant_settings.whatsapp, credentials)
                ),
            }
        )


class PerformanceReviewGeneratorFactory(RegisteredComponentFactory):
    """Construct offline or lazily initialized OpenAI performance reviewers."""

    def __init__(self):
        super().__init__(
            {
                "offline": lambda tenant_settings, credentials: OfflinePerformanceReviewGenerator(),
                "openai": lambda tenant_settings, credentials: LazyOpenAIPerformanceReviewGenerator(
                    tenant_settings, credentials
                ),
            }
        )


class LazyOpenAIPerformanceReviewGenerator:
    """Daily collection remains usable even when no model credential is loaded."""

    def __init__(self, tenant, credentials):
        self.tenant, self.credentials = tenant, credentials
        self.delegate = None
        self.last_usage = {}

    def generate_performance_review(self, analysis, cadence):
        """Interpret calculated performance and return reviewable recommendations without sending messages."""
        if self.delegate is None:
            self.delegate = OpenAIPerformanceReviewGenerator(
                self.tenant.openai_model,
                self.credentials.get_environment_secret(self.tenant.openai_key_env),
            )
        result = self.delegate.generate_performance_review(analysis, cadence)
        self.last_usage = self.delegate.last_usage
        return result


class ExecutionRuntimeFactory(RegisteredComponentFactory):
    """Construct only explicitly registered workflow execution runtimes."""

    def __init__(self):
        super().__init__(
            {WorkflowExecutionRoute.MANAGED_RUNTIME.value: ClientWhatsAppAutomationService}
        )

    def create_execution_runtime(self, route, **dependencies):
        """Construct the selected supported runtime or fail explicitly without fallback."""
        name = route.value if isinstance(route, WorkflowExecutionRoute) else route
        if name not in self.builders:
            raise UnsupportedExecutionRouteError("Only MANAGED_RUNTIME executes premium jobs")
        return self.builders[name](**dependencies)


class ClientAutomationApplicationFactory:
    """Construct and connect the dependencies needed to operate one isolated client."""

    def __init__(self, config: PremiumApplicationSettings, credentials=None, repository=None):
        self.config = config
        self.credentials = credentials or EnvironmentCredentialReader()
        self.providers = WhatsAppDeliveryClientFactory()
        self.agents = PerformanceReviewGeneratorFactory()
        self.runtimes = ExecutionRuntimeFactory()
        if repository is not None:
            self.repository = repository
        elif config.database == "sqlite":
            self.repository = SqliteTenantRecordRepository(config.database_path)
        elif config.database == "supabase":
            self.repository = SupabasePostgresTenantRecordRepository(
                self.credentials.get_environment_secret(config.database_url_env)
            )
        else:
            raise ConfigurationError("Database must be sqlite or supabase")
        self.telemetry = AuditLoggingAndTracingService(self.repository)
        self._instances = {}

    def build_client_automation_service(self, tenant_id: str) -> ClientWhatsAppAutomationService:
        """Return the configured client service with its source, policy, storage and reporting dependencies."""
        if tenant_id in self._instances:
            return self._instances[tenant_id]
        tenant = self.config.get_tenant_settings(tenant_id)
        ExecutionRouteCompatibilityValidator().validate_execution_route_and_provider(tenant)
        source = CombinedClientDataSource(
            [
                ClientDataSourceFactory.create_client_data_source(source, self.credentials)
                for source in tenant.sources
            ]
        )
        snapshots = CustomerDataCollectionAndPrivacyService(
            source, self.repository, tenant.retention_days
        )
        provider = self.providers.create_registered_component(
            tenant.whatsapp.provider.value if tenant.policy.live_sending else "dry_run",
            tenant,
            self.credentials,
        )
        reasoner = self.agents.create_registered_component(
            tenant.reasoner, tenant, self.credentials
        )
        publisher = PerformanceReportFilePublisher(self.config.output_dir)
        graph = ScheduledPerformanceReviewWorkflow(
            tenant,
            snapshots,
            WhatsAppPerformanceMetricsCalculator(),
            reasoner,
            self.repository,
            publisher,
            self.telemetry,
        )
        campaigns = CampaignApprovalAndDispatchService(
            tenant, self.repository, snapshots, provider, self.telemetry
        )
        events = StoreAndWhatsAppEventIngestionService(
            tenant, self.repository, snapshots, self.telemetry
        )
        delivery = None
        if tenant.report_webhook_url:
            delivery = CrmWebhookReportDeliveryClient(
                tenant.report_webhook_url,
                self.credentials.get_environment_secret(tenant.report_webhook_token_env),
            )
        runtime = self.runtimes.create_execution_runtime(
            tenant.execution_route,
            tenant=tenant,
            repository=self.repository,
            snapshots=snapshots,
            campaigns=campaigns,
            review_graph=graph,
            events=events,
            telemetry=self.telemetry,
            publisher=publisher,
            delivery=delivery,
        )
        self._instances[tenant_id] = runtime
        return runtime

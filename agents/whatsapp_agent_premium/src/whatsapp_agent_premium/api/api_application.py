"""Create the HTTP application and connect its feature-specific route groups."""

from fastapi import FastAPI, Header

from whatsapp_agent_premium.api.request_correlation import (
    attach_correlation_id_and_limit_request_size,
)
from whatsapp_agent_premium.api.routes.campaign_and_worker_routes import (
    CampaignAndWorkerApiRoutes,
)
from whatsapp_agent_premium.api.routes.campaign_experiment_routes import (
    CampaignExperimentApiRoutes,
)
from whatsapp_agent_premium.api.routes.connection_and_health_routes import (
    ConnectionAndHealthApiRoutes,
)
from whatsapp_agent_premium.api.routes.contact_privacy_routes import ContactPrivacyApiRoutes
from whatsapp_agent_premium.api.routes.customer_assistance_routes import (
    CustomerAssistanceApiRoutes,
)
from whatsapp_agent_premium.api.routes.performance_report_routes import (
    PerformanceReportApiRoutes,
)
from whatsapp_agent_premium.api.routes.provider_webhook_routes import ProviderWebhookApiRoutes
from whatsapp_agent_premium.api.service_error_responses import ServiceExceptionResponseMapper
from whatsapp_agent_premium.api.tenant_authentication import TenantApiTokenAuthenticator
from whatsapp_agent_premium.application.application_factory import (
    ClientAutomationApplicationFactory,
)
from whatsapp_agent_premium.data_models.application_exceptions import PremiumServiceError


def create_whatsapp_premium_api(application_factory: ClientAutomationApplicationFactory) -> FastAPI:
    """Build the API while keeping authentication and feature routes easy to locate."""
    application = FastAPI(title="WhatsApp Agent Premium", version="0.1.0")
    authentication = TenantApiTokenAuthenticator(application_factory)
    application.add_exception_handler(
        PremiumServiceError, ServiceExceptionResponseMapper.render_expected_service_error
    )
    application.middleware("http")(attach_correlation_id_and_limit_request_size)

    def require_tenant_viewer_access(tenant_id: str, authorization: str = Header(default="")):
        """Accept this tenant's viewer or operator token for read operations."""
        return authentication.require_tenant_role_access(tenant_id, authorization, operator=False)

    def require_tenant_operator_access(tenant_id: str, authorization: str = Header(default="")):
        """Require this tenant's operator token for changes and job execution."""
        return authentication.require_tenant_role_access(tenant_id, authorization, operator=True)

    route_groups = (
        ConnectionAndHealthApiRoutes,
        PerformanceReportApiRoutes,
        CampaignAndWorkerApiRoutes,
        CustomerAssistanceApiRoutes,
        ContactPrivacyApiRoutes,
        CampaignExperimentApiRoutes,
        ProviderWebhookApiRoutes,
    )
    for route_group_class in route_groups:
        route_group = route_group_class(
            application_factory, require_tenant_viewer_access, require_tenant_operator_access
        )
        application.include_router(route_group.router)
    return application

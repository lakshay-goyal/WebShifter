"""Execution route validation."""

from __future__ import annotations

from typing import ClassVar

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    UnsupportedExecutionRouteError,
)
from whatsapp_agent_premium.data_models.integration_options import (
    WhatsAppDeliveryProvider,
    WorkflowExecutionRoute,
)


class ExecutionRouteCompatibilityValidator:
    """Reject unavailable runtimes and incompatible execution/provider combinations."""

    pairs: ClassVar[dict] = {
        WorkflowExecutionRoute.MANAGED_RUNTIME: WhatsAppDeliveryProvider.META_CLOUD_API,
        WorkflowExecutionRoute.SHOPIFY_NATIVE: WhatsAppDeliveryProvider.SHOPIFY_MESSAGING,
        WorkflowExecutionRoute.STORE_PLUGIN: WhatsAppDeliveryProvider.META_CLOUD_API,
    }

    def validate_execution_route_and_provider(
        self, tenant: ClientTenantSettings, require_execution: bool = False
    ) -> None:
        """Reject incompatible providers, unavailable execution routes and incomplete live-send connections."""
        if self.pairs[tenant.execution_route] != tenant.whatsapp.provider:
            raise ConfigurationError("Incompatible execution route and WhatsApp provider")
        if require_execution and tenant.execution_route != WorkflowExecutionRoute.MANAGED_RUNTIME:
            raise UnsupportedExecutionRouteError("This execution route is configuration-only")
        if tenant.policy.live_sending:
            if not tenant.whatsapp.ownership_verified or tenant.whatsapp.conflicting_provider:
                raise ConfigurationError(
                    "Verified account ownership and no provider conflict required"
                )
            if not tenant.whatsapp.waba_id or not tenant.whatsapp.phone_number_id:
                raise ConfigurationError("WhatsApp account and phone IDs required")

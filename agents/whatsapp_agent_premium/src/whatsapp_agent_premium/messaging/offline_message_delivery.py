"""Offline message delivery."""

from __future__ import annotations

from whatsapp_agent_premium.application.settings_models import WhatsAppConnectionSettings
from whatsapp_agent_premium.data_models.application_exceptions import (
    TenantRecordNotFoundError,
)
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    WhatsAppMessageSubmission,
    WhatsAppMessageTemplate,
    WhatsAppSubmissionResult,
)
from whatsapp_agent_premium.messaging.meta_cloud_message_delivery import (
    MetaCloudWhatsAppDeliveryClient,
)


class OfflineWhatsAppDeliveryClient:
    """Synthetic approval exists only in the offline test adapter."""

    def __init__(
        self,
        config: WhatsAppConnectionSettings | None = None,
        templates: list[WhatsAppMessageTemplate] | None = None,
    ):
        self.config = config or WhatsAppConnectionSettings(waba_id="demo")
        defaults = [
            WhatsAppMessageTemplate(
                name="premium_update",
                language="en_US",
                category="MARKETING",
                status="APPROVED",
                body="{{1}}",
                parameter_count=1,
                waba_id=self.config.waba_id,
            )
        ]
        self.templates = {
            (template.name, template.language): template
            for template in (templates if templates is not None else defaults)
        }

    def get_current_template_approval(self, name: str, language: str) -> WhatsAppMessageTemplate:
        """Return a configured fictional template for offline tests; this is not real provider approval."""
        try:
            return self.templates[(name, language)].model_copy(deep=True)
        except KeyError as exc:
            raise TenantRecordNotFoundError(
                "Offline template not found; configure a synthetic template"
            ) from exc

    def submit_whatsapp_message(
        self, request: WhatsAppMessageSubmission
    ) -> WhatsAppSubmissionResult:
        """Return a simulated dry-run result without contacting Meta or a recipient."""
        MetaCloudWhatsAppDeliveryClient._build_whatsapp_submission_payload(request)
        return WhatsAppSubmissionResult(status="dry_run", reason="No external message was sent")

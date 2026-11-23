"""Marketing template drafting."""

from __future__ import annotations

import re

from whatsapp_agent_premium.data_models.application_exceptions import MessagePolicyViolationError
from whatsapp_agent_premium.data_models.marketing_campaign_records import WhatsAppMessageTemplate


class VerifiedProductTemplateDraftService:
    def draft_template_from_verified_product_facts(
        self, name: str, language: str, waba_id: str, verified_facts: dict[str, str]
    ) -> WhatsAppMessageTemplate:
        """Create a factual draft without introducing prices, offers or policies."""
        if not re.fullmatch(r"[a-z0-9_]{1,512}", name):
            raise MessagePolicyViolationError("Use a lowercase provider template name")
        if not verified_facts or any(not str(value).strip() for value in verified_facts.values()):
            raise MessagePolicyViolationError("A template draft requires verified facts")
        body = "\n".join(f"{key}: {value}" for key, value in verified_facts.items())
        body += "\nReply STOP to stop promotional messages."
        if len(body) > 1024 or "{{" in body:
            raise MessagePolicyViolationError(
                "Draft facts exceed limits or contain unbound placeholders"
            )
        return WhatsAppMessageTemplate(
            name=name,
            language=language,
            category="MARKETING",
            status="DRAFT",
            body=body,
            waba_id=waba_id,
        )

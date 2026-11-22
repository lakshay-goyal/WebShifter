"""Cross channel recommendations."""

from __future__ import annotations


class MarketingChannelRecommendationService:
    """Channel recommendations preserve independent permissions and recent outreach."""

    def recommend_marketing_channel(
        self,
        objective: str,
        whatsapp_consent: bool,
        email_consent: bool,
        recent_offer_channels: list[str] | None = None,
    ) -> dict:
        if recent_offer_channels:
            return {
                "channel": None,
                "reason": "A recent matching offer was already observed; suppress duplicates.",
            }
        if objective in {"newsletter", "long_form_education"} and email_consent:
            return {
                "channel": "email",
                "reason": "The permitted long-form channel fits this objective.",
            }
        if whatsapp_consent:
            return {
                "channel": "whatsapp",
                "reason": "Explicit WhatsApp permission exists; send policy still applies.",
            }
        if email_consent:
            return {"channel": "email", "reason": "Only email permission exists."}
        return {"channel": None, "reason": "No authorized marketing channel was supplied."}

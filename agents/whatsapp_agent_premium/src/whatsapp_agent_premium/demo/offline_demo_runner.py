"""Offline demo runner."""

from __future__ import annotations

import json
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.demo.synthetic_client_data import SyntheticClientDataFactory


class OfflinePremiumServiceDemo:
    def run_offline_premium_service_demo(self, output_dir="var/demo"):
        """Generate synthetic data, a weekly report and a simulated approved campaign with no network calls."""
        from whatsapp_agent_premium.application.application_factory import (
            ClientAutomationApplicationFactory,
        )

        now = get_current_utc_time()
        output = Path(output_dir).resolve()
        output.mkdir(parents=True, exist_ok=True)
        fixture = output / "snapshot.json"
        fixture.write_text(
            json.dumps(SyntheticClientDataFactory().create_synthetic_client_snapshot(now), indent=2)
        )
        config = PremiumApplicationSettings(
            database_path=str(output / "demo.sqlite3"),
            output_dir=str(output / "reports"),
            tenants=[
                {
                    "id": "demo",
                    "name": "Synthetic Demo",
                    "sources": [{"kind": "json", "options": {"path": str(fixture)}}],
                    "whatsapp": {"waba_id": "demo-waba"},
                    "policy": {
                        "live_sending": False,
                        "allowed_countries": ["IN"],
                        "monthly_budget": "100",
                        "approved_rate_ceiling": "1",
                        "quiet_start_hour": 0,
                        "quiet_end_hour": 0,
                    },
                }
            ],
        )
        runtime = ClientAutomationApplicationFactory(config).build_client_automation_service("demo")
        report = runtime.generate_client_performance_report(
            "weekly", TimeWindow(start=now - timedelta(days=7), end=now), now
        )
        briefs = runtime.propose_customer_journey_campaigns(now)
        campaign = OutboundMarketingCampaign(
            id="demo-" + report.id,
            tenant_id="demo",
            objective="Synthetic survey",
            template_name="premium_update",
            language="en_US",
            contact_ids=["demo-c2"],
            parameters={"demo-c2": ["Our demo running shoe is available."]},
            product_ids=["demo-shoe"],
            scheduled_at=now,
            expires_at=now + timedelta(hours=1),
            max_cost_per_message=Decimal(1),
            currency="INR",
        )
        draft = runtime.campaigns.create_campaign_draft(campaign, now)
        runtime.campaigns.approve_reviewed_campaign(
            campaign.id, draft["digest"], "Synthetic demo reviewer", now
        )
        dispatched = runtime.campaigns.dispatch_due_approved_campaign_messages(
            get_current_utc_time()
        )
        result = {
            "report_id": report.id,
            "report_paths": runtime.publisher.publish_performance_report_files(report),
            "journey_briefs": len(briefs),
            "outbox_states": [r["status"] for r in dispatched],
            "live_sending": False,
            "openai_called": False,
            "meta_called": False,
        }
        (output / "verification.json").write_text(json.dumps(result, indent=2))
        return result

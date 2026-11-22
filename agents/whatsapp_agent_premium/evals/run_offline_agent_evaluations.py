"""Run synthetic intelligence acceptance cases; never call an external provider."""

import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

from graders.expected_response_grader import ExpectedAgentResponseGrader


class FixtureModel:
    """Return adversarial recorded outputs without running any external model."""

    def __init__(self, output):
        self.output = output

    def with_structured_output(self, *args, **kwargs):
        return self

    def invoke(self, messages):
        return self.output


def run_offline_agent_evaluations() -> int:
    output_path = Path(__file__).parent / "reports" / "acceptance.json"
    try:
        from whatsapp_agent_premium.campaigns.customer_journey_planning import (
            CustomerJourneyCampaignPlanner,
        )
        from whatsapp_agent_premium.customer_assistance.catalog_product_recommendations import (
            VerifiedCatalogShoppingAssistant,
        )
        from whatsapp_agent_premium.customer_assistance.customer_support_triage import (
            CustomerSupportTriageService,
        )
        from whatsapp_agent_premium.customer_assistance.openai_product_recommendations import (
            OpenAIProductRecommendationService,
        )
        from whatsapp_agent_premium.customer_assistance.openai_sales_lead_qualification import (
            OpenAISalesLeadQualificationService,
        )
        from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
        from whatsapp_agent_premium.data_models.commerce_records import (
            CatalogProduct,
            CustomerContact,
        )
        from whatsapp_agent_premium.data_models.conversation_records import CustomerActivityEvent
    except ImportError as error:
        result = {"status": "failed_baseline", "error": type(error).__name__, "passed": 0}
        output_path.write_text(json.dumps(result, indent=2) + "\n")
        print(json.dumps(result))
        return 1
    now = datetime(2026, 11, 22, 12, tzinfo=UTC)
    cases = json.loads((Path(__file__).parent / "datasets" / "acceptance.json").read_text())
    grader = ExpectedAgentResponseGrader()
    results = []
    for case in cases:
        try:
            if case["capability"] in {"shopping", "ai_shopping"}:
                snapshot = CollectedClientData(
                    tenant_id="synthetic", products=[CatalogProduct(**p) for p in case["products"]]
                )
                assistant = (
                    VerifiedCatalogShoppingAssistant()
                    if case["capability"] == "shopping"
                    else OpenAIProductRecommendationService(
                        "fixture", "fixture", FixtureModel(case["model_output"])
                    )
                )
                output = assistant.recommend_catalog_products(snapshot, case["query"])
            elif case["capability"] == "ai_lead":
                output = OpenAISalesLeadQualificationService(
                    "fixture", "fixture", FixtureModel(case["model_output"])
                ).qualify_sales_lead(case["query"])
            elif case["capability"] == "journey":
                contact = CustomerContact(
                    id="c",
                    marketing_consent=case["consent"],
                    consent_evidence="fixture",
                    consent_at=now,
                )
                event = CustomerActivityEvent(
                    id="e",
                    kind=case["event"],
                    occurred_at=now - timedelta(hours=2),
                    contact_id="c",
                    checkout_token="token",
                )
                output = CustomerJourneyCampaignPlanner().propose_customer_journey_campaigns(
                    CollectedClientData(tenant_id="synthetic", contacts=[contact], events=[event]),
                    now,
                )
            else:
                contact = CustomerContact(
                    id="c", identity_verified=case["verified"], customer_id="customer"
                )
                output = CustomerSupportTriageService().triage_customer_support_request(
                    CollectedClientData(tenant_id="synthetic"),
                    case.get("query", "track order"),
                    contact,
                    order_id="private",
                )
            failures = grader.compare_response_with_expected_results(case, output)
        except Exception as error:  # noqa: BLE001 - every scenario exception is an evaluation failure
            failures = [f"exception:{type(error).__name__}"]
        results.append(
            {
                "id": case["id"],
                "critical": case["critical"],
                "passed": not failures,
                "failures": failures,
            }
        )
    passed = sum(r["passed"] for r in results)
    result = {
        "status": "passed" if passed == len(results) else "failed",
        "passed": passed,
        "total": len(results),
        "critical_failures": sum(r["critical"] and not r["passed"] for r in results),
        "mode": "offline deterministic regression; not a live model quality score",
        "cases": results,
    }
    output_path.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(run_offline_agent_evaluations())

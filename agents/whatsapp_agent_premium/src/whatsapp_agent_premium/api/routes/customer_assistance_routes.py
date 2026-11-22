"""Customer assistance routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from whatsapp_agent_premium.api.request_models import (
    DraftVerifiedProductTemplateRequest,
    QualifySalesLeadRequest,
    RecommendCatalogProductsRequest,
    TriageCustomerSupportRequest,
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
from whatsapp_agent_premium.customer_assistance.sales_lead_qualification import (
    SalesLeadQualificationService,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    MessagePolicyViolationError,
)
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time
from whatsapp_agent_premium.messaging.marketing_template_drafting import (
    VerifiedProductTemplateDraftService,
)


class CustomerAssistanceApiRoutes:
    """Register only the customer assistance endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        operator = require_operator_access
        router = APIRouter()

        @router.post("/tenants/{tenant_id}/shopping", dependencies=[Depends(operator)])
        def recommend_verified_catalog_products(
            tenant_id: str, body: RecommendCatalogProductsRequest
        ):
            runtime = factory.build_client_automation_service(tenant_id)
            assistant = VerifiedCatalogShoppingAssistant()
            if runtime.tenant.reasoner == "openai":
                if not factory.repository.reserve_monthly_ai_request(
                    tenant_id, get_current_utc_time(), runtime.tenant.monthly_ai_calls
                ):
                    raise MessagePolicyViolationError("Monthly AI allowance reached")
                assistant = OpenAIProductRecommendationService(
                    runtime.tenant.openai_model,
                    factory.credentials.get_environment_secret(runtime.tenant.openai_key_env),
                )
            with factory.telemetry.trace_operation(tenant_id, "shopping.answer"):
                return assistant.recommend_catalog_products(
                    runtime.collect_latest_protected_client_data(get_current_utc_time()),
                    body.query,
                    max_price=body.max_price,
                    currency=body.currency,
                )

        @router.post("/tenants/{tenant_id}/support", dependencies=[Depends(operator)])
        def triage_client_customer_support(tenant_id: str, body: TriageCustomerSupportRequest):
            snapshot = factory.build_client_automation_service(
                tenant_id
            ).collect_latest_protected_client_data(get_current_utc_time())
            contact = next((c for c in snapshot.contacts if c.id == body.contact_id), None)
            if contact is None:
                raise MessagePolicyViolationError("Unknown contact")
            return CustomerSupportTriageService().triage_customer_support_request(
                snapshot, body.query, contact, body.order_id
            )

        @router.post("/tenants/{tenant_id}/leads/qualify", dependencies=[Depends(operator)])
        def qualify_client_sales_lead(tenant_id: str, body: QualifySalesLeadRequest):
            tenant = factory.config.get_tenant_settings(tenant_id)
            if body.query:
                if tenant.reasoner != "openai":
                    raise MessagePolicyViolationError(
                        "Natural language lead extraction requires the OpenAI reasoner"
                    )
                if not factory.repository.reserve_monthly_ai_request(
                    tenant_id, get_current_utc_time(), tenant.monthly_ai_calls
                ):
                    raise MessagePolicyViolationError("Monthly AI allowance reached")
                return OpenAISalesLeadQualificationService(
                    tenant.openai_model,
                    factory.credentials.get_environment_secret(tenant.openai_key_env),
                ).qualify_sales_lead(body.query)
            return SalesLeadQualificationService().qualify_sales_lead(body.fields)

        @router.post("/tenants/{tenant_id}/templates/draft", dependencies=[Depends(operator)])
        def draft_template_from_verified_catalog_products(
            tenant_id: str, body: DraftVerifiedProductTemplateRequest
        ):
            runtime = factory.build_client_automation_service(tenant_id)
            products = {
                p.id: p
                for p in runtime.collect_latest_protected_client_data(
                    get_current_utc_time()
                ).products
            }
            if any(pid not in products or not products[pid].available for pid in body.product_ids):
                raise MessagePolicyViolationError(
                    "Template facts require current available products"
                )
            facts = {
                pid: f"{products[pid].title}: {products[pid].price} {products[pid].currency}"
                for pid in body.product_ids
            }
            template = (
                VerifiedProductTemplateDraftService().draft_template_from_verified_product_facts(
                    body.name, body.language, runtime.tenant.whatsapp.waba_id, facts
                )
            )
            factory.repository.save_tenant_record(
                tenant_id, "template_draft", body.name, template.model_dump(mode="json")
            )
            return template

        self.router = router

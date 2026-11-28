"""Injected LangGraph preparation workflow; no node grants publication approval."""

from datetime import datetime
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from pinterest_agent.domain_models.merchant_catalog_models import (
    CatalogSnapshot,
    KeywordOpportunity,
)
from pinterest_agent.domain_models.pinterest_launch_models import (
    LaunchDeliverables,
    QualityFinding,
)


class PinterestLaunchWorkflowState(TypedDict, total=False):
    now: datetime
    catalog: CatalogSnapshot
    opportunities: list[KeywordOpportunity]
    result: LaunchDeliverables
    handoff_directory: str


class PinterestCommerceLaunchWorkflow:
    def __init__(
        self,
        configuration,
        catalog_reader,
        research_reader,
        catalog_validator,
        setup_service,
        planning_service,
        drafting_service,
        baseline_service,
        handoff_writer,
        publication_repository,
        extra_features,
    ):
        self.configuration = configuration
        self.catalog_reader = catalog_reader
        self.research_reader = research_reader
        self.catalog_validator = catalog_validator
        self.setup_service = setup_service
        self.planning_service = planning_service
        self.drafting_service = drafting_service
        self.baseline_service = baseline_service
        self.handoff_writer = handoff_writer
        self.publication_repository = publication_repository
        self.extra_features = extra_features
        graph = StateGraph(PinterestLaunchWorkflowState)
        graph.add_node("collect_merchant_evidence", self.collect_merchant_evidence)
        graph.add_node("prepare_validated_launch", self.prepare_validated_launch)
        graph.add_node("export_portable_handoff", self.export_portable_handoff)
        graph.add_edge(START, "collect_merchant_evidence")
        graph.add_edge("collect_merchant_evidence", "prepare_validated_launch")
        graph.add_edge("prepare_validated_launch", "export_portable_handoff")
        graph.add_edge("export_portable_handoff", END)
        self.compiled_graph = graph.compile()

    def collect_merchant_evidence(self, state):
        now = state["now"]
        if now.tzinfo is None:
            raise ValueError("Workflow now must include a timezone")
        merchant = self.configuration.merchant
        if any(item.verified_at and item.verified_at > now for item in merchant.setup_evidence):
            raise ValueError("Setup verification evidence is dated in the future")
        return {
            "catalog": self.catalog_reader.read_catalog_snapshot(merchant),
            "opportunities": self.planning_service.select_current_keyword_evidence(
                self.research_reader.read_keyword_opportunities(), now
            ),
        }

    def prepare_validated_launch(self, state):
        merchant = self.configuration.merchant
        catalog, opportunities, now = state["catalog"], state["opportunities"], state["now"]
        findings = self.catalog_validator.inspect_catalog(merchant, catalog, now)
        eligible = self.catalog_validator.select_eligible_products(catalog, findings)
        cap = self.configuration.max_pin_drafts
        per_product = self.configuration.pins_per_product
        # At most one model selection per product; the run cap counts every creative variant.
        products = eligible[: max(1, -(-cap // per_product))]
        allowed_hosts = self.catalog_validator.approved_image_hosts(merchant)
        drafts = []
        for product in products:
            remaining = cap - len(drafts)
            if remaining <= 0:
                break
            created, warnings = self.drafting_service.create_product_pin_drafts(
                merchant,
                product,
                opportunities,
                self.configuration.creative_variants[: min(per_product, remaining)],
                allowed_hosts,
            )
            drafts.extend(created[:remaining])
            findings.extend(
                QualityFinding(
                    code="creative_unavailable",
                    severity="warning",
                    message=message[:300],
                    product_id=product.product_id,
                )
                for message in warnings
            )
        self.drafting_service.validate_unique_pin_media(drafts)
        result = LaunchDeliverables(
            tenant_id=merchant.tenant_id,
            generated_at=now,
            intelligence_mode=self.configuration.intelligence_provider,
            findings=findings,
            setup_tasks=self.setup_service.prepare_setup_tasks(merchant),
            boards=self.planning_service.prepare_board_plans(merchant, products, opportunities),
            pin_drafts=drafts,
            seasonal_calendar=self.planning_service.prepare_seasonal_calendar(opportunities),
            baseline=self.baseline_service.calculate_setup_baseline(catalog, products, findings),
            additional_feature_results={
                name: feature.prepare_deliverable(merchant, catalog, now)
                for name, feature in self.extra_features.items()
            },
        )
        self.publication_repository.save_pin_drafts(drafts)
        return {"result": result}

    def export_portable_handoff(self, state):
        return {
            "handoff_directory": self.handoff_writer.write_handoff_bundle(
                self.configuration.merchant, state["result"]
            )
        }

    def prepare_launch_handoff(self, now: datetime) -> PinterestLaunchWorkflowState:
        return self.compiled_graph.invoke({"now": now})

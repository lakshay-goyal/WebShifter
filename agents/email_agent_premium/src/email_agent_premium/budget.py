"""Per-tenant hard call allowances; failed requests consume a reserved call too."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from .domain import TenantConfig
from .ports import BudgetRepository


class AICallBudget:
    def __init__(self, config: TenantConfig, repository: BudgetRepository):
        self.config, self.repository = config, repository

    def reserve(self, purpose: str) -> str:
        now = datetime.now(UTC)
        month = now.strftime("%Y-%m")
        self.repository.reserve_ai_call(
            self.config.id, month, self.config.monthly_ai_call_limit, now
        )
        identifier = uuid4().hex
        self.repository.put(
            self.config.id,
            "ai_call",
            identifier,
            {
                "purpose": purpose,
                "model": self.config.model,
                "at": now.isoformat(),
                "status": "reserved",
            },
        )
        return identifier

    def finish(self, identifier: str, usage: dict) -> None:
        self.repository.put(
            self.config.id,
            "ai_call",
            identifier,
            {"status": "completed", "model": self.config.model, "usage": usage},
        )


class BudgetedReasoner:
    def __init__(self, reasoner, budget: AICallBudget):
        self.reasoner, self.budget = reasoner, budget

    def review(self, analysis, snapshot):
        identifier = self.budget.reserve("review")
        insights = self.reasoner.review(analysis, snapshot)
        self.budget.finish(identifier, insights.usage)
        return insights


class BudgetedComposer:
    def __init__(self, composer, budget: AICallBudget):
        self.composer, self.budget = composer, budget

    def compose(self, brief, snapshot):
        identifier = self.budget.reserve("campaign")
        content = self.composer.compose(brief, snapshot)
        invoker = getattr(self.composer, "invoker", None)
        self.budget.finish(identifier, getattr(invoker, "last_usage", {}) or {})
        return content

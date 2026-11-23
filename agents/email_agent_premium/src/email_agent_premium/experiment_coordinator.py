"""Persisted experiment plans coordinate drafts, approvals and measured outcomes."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from .analytics.experiments import ExperimentObservation, ExperimentService
from .analytics.service import _net, _paid, _unique
from .domain import CampaignBrief, CampaignDraft, TenantConfig
from .ports import ApplicationRepository
from .services import CampaignService, SnapshotService


class ExperimentCoordinator:
    """An immutable intention-to-treat plan; holdout IDs never enter a draft."""

    PRIMARY_METRICS = frozenset(
        {"conversion_rate", "revenue_per_customer", "contribution_per_customer"}
    )

    def __init__(
        self,
        config: TenantConfig,
        repository: ApplicationRepository,
        campaigns: CampaignService,
        snapshots: SnapshotService,
        experiments: ExperimentService | None = None,
    ):
        self.config = config
        self.repository = repository
        self.campaigns = campaigns
        self.snapshots = snapshots
        self.experiments = experiments or ExperimentService()

    @staticmethod
    def _digest(value: dict[str, Any]) -> str:
        return hashlib.sha256(
            json.dumps(value, sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()

    def prepare(
        self,
        experiment_id: str,
        control_brief: CampaignBrief,
        variant_brief: CampaignBrief,
        customer_ids: list[str],
        start: datetime,
        end: datetime,
        now: datetime,
        primary_metric: str = "conversion_rate",
    ) -> dict[str, Any]:
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,100}", experiment_id):
            raise ValueError(
                "Experiment ID must contain only letters, numbers, underscores or hyphens"
            )
        if any(value.tzinfo is None for value in (start, end, now)) or end <= start:
            raise ValueError("Experiment requires ordered timezone-aware start/end/now timestamps")
        if primary_metric not in self.PRIMARY_METRICS:
            raise ValueError(f"Unsupported experiment primary metric: {primary_metric}")
        if (
            not customer_ids
            or len(customer_ids) != len(set(customer_ids))
            or any(not isinstance(identifier, str) or not identifier for identifier in customer_ids)
        ):
            raise ValueError("Experiment requires a nonempty audience with unique customer IDs")
        specification = {
            "tenant_id": self.config.id,
            "experiment_id": experiment_id,
            "control_brief": control_brief.model_dump(mode="json"),
            "variant_brief": variant_brief.model_dump(mode="json"),
            "customer_ids": sorted(customer_ids),
            "start": start.isoformat(),
            "end": end.isoformat(),
            "primary_metric": primary_metric,
            "currency": self.config.currency,
            "holdout_fraction": self.experiments.holdout_fraction,
            "minimum_per_arm": self.experiments.minimum_per_arm,
        }
        digest = self._digest(specification)
        with self.repository.lease(
            self.config.id, f"experiment-prepare:{experiment_id}", now
        ) as acquired:
            if not acquired:
                raise ValueError("Experiment preparation is already running")
            existing = self.repository.get(self.config.id, "experiment", experiment_id)
            if existing:
                if existing["spec_digest"] != digest:
                    raise ValueError(
                        "Experiment specification is immutable; use a new experiment ID"
                    )
                self._validate_record(existing)
                if existing.get("status") == "prepared":
                    return existing
            else:
                if start < now:
                    raise ValueError(
                        "A new experiment must be prepared before its observation window starts"
                    )
                snapshot = self.snapshots.refresh(now)
                if snapshot.tenant_id != self.config.id:
                    raise ValueError("Experiment snapshot tenant mismatch")
                if not snapshot.coverage.get("customers", False):
                    raise ValueError("Experiment requires current customer/consent coverage")
                customers = {customer.id: customer for customer in snapshot.customers}
                for customer_id in customer_ids:
                    customer = customers.get(customer_id)
                    if (
                        customer is None
                        or customer.marketing_consent is not True
                        or customer.suppressed
                        or not customer.email
                        or self.repository.get(self.config.id, "suppression", customer_id)
                    ):
                        raise ValueError(
                            "Experiment audience contains an unknown or ineligible customer"
                        )
                assignments = {
                    identifier: self.experiments.assign(self.config.id, experiment_id, identifier)
                    for identifier in sorted(customer_ids)
                }
                if not any(arm != "holdout" for arm in assignments.values()):
                    raise ValueError(
                        "Experiment has no control or variant participants; increase the audience"
                    )
                existing = {
                    "experiment_id": experiment_id,
                    "tenant_id": self.config.id,
                    "specification": specification,
                    "spec_digest": digest,
                    "assignments": assignments,
                    "draft_ids": {},
                    "draft_digests": {},
                    "created_at": now.isoformat(),
                    "status": "preparing",
                }
                self.repository.put(self.config.id, "experiment", experiment_id, existing)

            for arm, brief in (("control", control_brief), ("variant", variant_brief)):
                audience = sorted(
                    identifier
                    for identifier, assigned in existing["assignments"].items()
                    if assigned == arm
                )
                if not audience or arm in existing["draft_ids"]:
                    continue
                draft = self.campaigns.draft(brief, audience, now, scheduled_at=start)
                if draft.tenant_id != self.config.id or sorted(draft.customer_ids) != audience:
                    raise ValueError("Campaign service returned a mismatched experiment draft")
                existing["draft_ids"][arm] = draft.id
                existing["draft_digests"][arm] = self._digest(
                    draft.model_dump(mode="json", exclude={"status"})
                )
                self.repository.put(self.config.id, "experiment", experiment_id, existing)
            existing["status"] = "prepared"
            self.repository.put(self.config.id, "experiment", experiment_id, existing)
            self.repository.audit(
                self.config.id,
                "experiment.prepared",
                {
                    "experiment_id": experiment_id,
                    "spec_digest": digest,
                    "arm_sizes": {
                        arm: list(existing["assignments"].values()).count(arm)
                        for arm in ("holdout", "control", "variant")
                    },
                },
            )
            return existing

    def _validate_record(self, record: dict[str, Any]) -> None:
        spec = record["specification"]
        if (
            record["tenant_id"] != self.config.id
            or spec["tenant_id"] != self.config.id
            or record["experiment_id"] != spec["experiment_id"]
            or record["spec_digest"] != self._digest(spec)
        ):
            raise ValueError("Experiment tenant or immutable specification digest mismatch")
        if spec["currency"] != self.config.currency:
            raise ValueError("Experiment currency changed; use the original tenant configuration")
        if set(record["assignments"]) != set(spec["customer_ids"]):
            raise ValueError("Experiment assignments do not match its immutable audience")
        allocator = ExperimentService(spec["minimum_per_arm"], spec["holdout_fraction"])
        if any(
            allocator.assign(self.config.id, record["experiment_id"], customer_id) != arm
            for customer_id, arm in record["assignments"].items()
        ):
            raise ValueError("Experiment assignments changed")
        if any(arm not in {"control", "variant"} for arm in record["draft_ids"]):
            raise ValueError("Holdout or unknown experiment arm cannot have a campaign draft")
        expected_arms = {arm for arm in record["assignments"].values() if arm != "holdout"}
        if record.get("status") == "prepared" and set(record["draft_ids"]) != expected_arms:
            raise ValueError("Prepared experiment is missing an active arm draft")

    def get(self, experiment_id: str) -> dict[str, Any]:
        record = self.repository.get(self.config.id, "experiment", experiment_id)
        if record is None:
            raise ValueError("Unknown experiment")
        if record["experiment_id"] != experiment_id:
            raise ValueError("Stored experiment ID does not match the requested experiment")
        self._validate_record(record)
        if record.get("status") != "prepared":
            raise ValueError(
                "Experiment preparation is incomplete; resume prepare with the unchanged specification"
            )
        return record

    def _drafts(self, record: dict[str, Any]) -> dict[str, CampaignDraft]:
        drafts = {}
        for arm, draft_id in record["draft_ids"].items():
            draft = self.campaigns.get(draft_id)
            expected = sorted(
                identifier
                for identifier, assignment in record["assignments"].items()
                if assignment == arm
            )
            if (
                draft.id != draft_id
                or draft.tenant_id != self.config.id
                or sorted(draft.customer_ids) != expected
                or self._digest(draft.model_dump(mode="json", exclude={"status"}))
                != record["draft_digests"].get(arm)
            ):
                raise ValueError(
                    "Experiment draft content or audience changed; create a new experiment"
                )
            drafts[arm] = draft
        return drafts

    def queue(self, experiment_id: str, now: datetime) -> dict[str, Any]:
        if now.tzinfo is None:
            raise ValueError("Experiment queue time must include a timezone")
        record = self.get(experiment_id)
        if now >= datetime.fromisoformat(record["specification"]["end"]):
            raise ValueError("Experiment observation window has ended")
        drafts = self._drafts(record)
        queued, awaiting_approval = {}, []
        for arm, draft in drafts.items():
            if self.campaigns.approvals.is_approved(draft):
                queued[arm] = self.campaigns.queue(draft.id, now)
            else:
                awaiting_approval.append(arm)
        return {
            "experiment_id": experiment_id,
            "queued": queued,
            "awaiting_approval": awaiting_approval,
            "holdout_participants": list(record["assignments"].values()).count("holdout"),
        }

    def evaluate(self, experiment_id: str, now: datetime) -> dict[str, Any]:
        if now.tzinfo is None:
            raise ValueError("Experiment evaluation time must include a timezone")
        record = self.get(experiment_id)
        self._drafts(record)
        spec = record["specification"]
        start, end = datetime.fromisoformat(spec["start"]), datetime.fromisoformat(spec["end"])
        if now < start:
            raise ValueError("Experiment observation window has not started")
        snapshot = self.snapshots.refresh(now)
        if snapshot.tenant_id != self.config.id:
            raise ValueError("Experiment snapshot tenant mismatch")
        if (
            not snapshot.coverage.get("orders", False)
            or now - timedelta(days=self.config.history_days) > start
            or snapshot.collected_at < start
        ):
            return {
                "experiment_id": experiment_id,
                "status": "insufficient_data",
                "results": None,
                "reason": "Complete order coverage for the observation window is unavailable",
            }
        cutoff = min(now, end, snapshot.collected_at)
        orders_by_customer = {identifier: [] for identifier in record["assignments"]}
        for order in _unique(snapshot.orders):
            if (
                order.customer_id in orders_by_customer
                and start <= order.occurred_at < cutoff
                and order.currency == spec["currency"]
                and _paid(order)
            ):
                orders_by_customer[order.customer_id].append(order)
        observations = []
        for identifier, arm in record["assignments"].items():
            orders = orders_by_customer[identifier]
            net = sum((_net(order) for order in orders), Decimal(0))
            contribution = (
                sum((order.contribution for order in orders), Decimal(0))
                if all(
                    order.contribution is not None
                    and order.refunded == 0
                    and order.status != "refunded"
                    for order in orders
                )
                else None
            )
            observations.append(ExperimentObservation(identifier, arm, net > 0, net, contribution))
        evaluator = ExperimentService(spec["minimum_per_arm"], spec["holdout_fraction"])
        results = evaluator.evaluate(
            observations, window_closed=now >= end and snapshot.collected_at >= end
        )
        if spec["primary_metric"] != "conversion_rate":
            results["winner"] = None
            results["limitations"].append(
                "The declared monetary primary metric is descriptive; no monetary significance test or winner is produced."
            )
        for arm in results["arms"].values():
            size = arm["participants"]
            arm["revenue_per_customer"] = str(Decimal(arm["revenue"]) / size) if size else None
            arm["contribution_per_customer"] = (
                str(Decimal(arm["contribution"]) / size)
                if size and arm["contribution"] is not None
                else None
            )
        messages = {message.id: message for message in snapshot.messages}
        valid_messages = {}
        for message in messages.values():
            arm = record["assignments"].get(message.customer_id)
            if (
                arm in record["draft_ids"]
                and message.campaign_id == record["draft_ids"][arm]
                and message.category == "marketing"
                and start <= message.sent_at < cutoff
            ):
                valid_messages[message.id] = message
        delivered = set()
        for event in snapshot.events:
            message = valid_messages.get(event.message_id)
            if (
                event.kind == "delivered"
                and message is not None
                and message.sent_at <= event.occurred_at < cutoff
                and (event.customer_id is None or event.customer_id == message.customer_id)
                and (event.campaign_id is None or event.campaign_id == message.campaign_id)
            ):
                delivered.add(message.id)
        for arm, metrics in results["arms"].items():
            arm_messages = [
                message
                for message in valid_messages.values()
                if record["assignments"][message.customer_id] == arm
            ]
            metrics["observed_accepted_messages"] = len(arm_messages)
            metrics["observed_delivered_messages"] = sum(
                message.id in delivered for message in arm_messages
            )
            metrics["observed_sent_customers"] = len(
                {message.customer_id for message in arm_messages}
            )
        results["limitations"] += [
            "Intention-to-treat includes every assigned customer, even if no message was sent or delivered; other channels may contaminate the comparison.",
            "Accepted and delivered counts are observations from the exact experiment draft/message ledger, not assumed sends from assignments.",
            "Zero observed deliveries does not prove non-delivery when tracking or correlation is incomplete.",
            "Outcomes sum configured-currency paid orders net of recorded refunds during [start, end); foreign currencies and unmatched customers are excluded.",
        ]
        payload = {
            "experiment_id": experiment_id,
            "status": "evaluated",
            "spec_digest": record["spec_digest"],
            "primary_metric": spec["primary_metric"],
            "currency": spec["currency"],
            "observation_cutoff": cutoff.isoformat(),
            "results": results,
        }
        self.repository.put(self.config.id, "experiment_result", experiment_id, payload)
        return payload

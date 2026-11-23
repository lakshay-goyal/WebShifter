from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from email_agent_premium.analytics.experiments import ExperimentService
from email_agent_premium.domain import (
    CampaignBrief,
    CampaignContent,
    CampaignDraft,
    Customer,
    Event,
    Message,
    Order,
    Snapshot,
    TenantConfig,
)
from email_agent_premium.experiment_coordinator import ExperimentCoordinator
from email_agent_premium.storage import SQLiteRepository

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)
START = NOW + timedelta(hours=1)
END = START + timedelta(days=7)


class FakeSnapshots:
    def __init__(self, data):
        self.data = data

    def refresh(self, now):
        return self.data.model_copy(update={"collected_at": now})


class FakeCampaigns:
    def __init__(self, repository):
        self.repository = repository
        self.records = {}
        self.approved = set()
        self.approvals = SimpleNamespace(is_approved=lambda draft: draft.id in self.approved)

    def draft(self, brief, customer_ids, now, scheduled_at=None):
        identifier = f"draft-{len(self.records)}"
        result = CampaignDraft(
            id=identifier,
            tenant_id="demo",
            brief=brief,
            content=CampaignContent(subject="Hello", paragraphs=["Approved update."]),
            customer_ids=customer_ids,
            created_at=now,
            scheduled_at=scheduled_at,
            expires_at=scheduled_at + timedelta(days=2),
        )
        self.records[identifier] = result
        return result

    def get(self, identifier):
        return self.records[identifier]

    def queue(self, identifier, now):
        draft = self.records[identifier]
        assert identifier in self.approved
        return self.repository.enqueue(draft, now)


@pytest.fixture
def context(tmp_path):
    config = TenantConfig(id="demo", name="Demo", sources=[])
    repository = SQLiteRepository(tmp_path / "experiment.sqlite3")
    customers = [
        Customer(id=f"u{index}", email=f"u{index}@example.com", marketing_consent=True)
        for index in range(100)
    ]
    data = Snapshot(
        tenant_id="demo",
        collected_at=NOW,
        customers=customers,
        coverage={"customers": True, "orders": True, "messages": True, "events": True},
    )
    snapshots = FakeSnapshots(data)
    campaigns = FakeCampaigns(repository)
    coordinator = ExperimentCoordinator(
        config, repository, campaigns, snapshots, ExperimentService(minimum_per_arm=2)
    )
    brief = CampaignBrief(kind="newsletter", objective="Approved update", segment="subscribers")
    return SimpleNamespace(
        config=config,
        repository=repository,
        snapshots=snapshots,
        campaigns=campaigns,
        coordinator=coordinator,
        brief=brief,
        customers=[customer.id for customer in customers],
    )


def prepare(ctx, **kwargs):
    values = {
        "experiment_id": "test",
        "control_brief": ctx.brief,
        "variant_brief": ctx.brief.model_copy(update={"tone": "warm"}),
        "customer_ids": ctx.customers,
        "start": START,
        "end": END,
        "now": NOW,
    }
    values.update(kwargs)
    return ctx.coordinator.prepare(**values)


def test_preparation_persists_immutable_assignments_and_only_active_drafts(context):
    record = prepare(context)
    assert record["status"] == "prepared"
    assert set(record["draft_ids"]) == {"control", "variant"}
    holdout = {cid for cid, arm in record["assignments"].items() if arm == "holdout"}
    assert holdout
    for arm, identifier in record["draft_ids"].items():
        audience = set(context.campaigns.get(identifier).customer_ids)
        assert not holdout & audience
        assert audience == {
            cid for cid, assigned in record["assignments"].items() if assigned == arm
        }
    repeated = prepare(context)
    assert repeated == record
    assert len(context.campaigns.records) == 2
    with pytest.raises(ValueError, match="immutable"):
        prepare(context, primary_metric="revenue_per_customer")
    assert context.repository.outbox("demo") == []


def test_queue_waits_for_individual_approvals_never_enqueues_holdouts(context):
    record = prepare(context)
    initial = context.coordinator.queue("test", NOW)
    assert sorted(initial["awaiting_approval"]) == ["control", "variant"]
    assert initial["queued"] == {}
    context.campaigns.approved.add(record["draft_ids"]["control"])
    result = context.coordinator.queue("test", NOW)
    assert result["queued"]["control"] > 0
    assert result["awaiting_approval"] == ["variant"]
    context.campaigns.approved.add(record["draft_ids"]["variant"])
    context.coordinator.queue("test", NOW)
    queued = context.repository.outbox("demo")
    assert {row["customer_id"] for row in queued} == {
        cid for cid, arm in record["assignments"].items() if arm != "holdout"
    }
    assert all(row["due_at"] == START.isoformat() for row in queued)
    assert sum(context.coordinator.queue("test", NOW)["queued"].values()) == 0


def test_altered_draft_ids_audiences_or_specifications_are_rejected(context):
    record = prepare(context)
    control = context.campaigns.records[record["draft_ids"]["control"]]
    control.customer_ids.append(
        next(cid for cid, arm in record["assignments"].items() if arm == "holdout")
    )
    with pytest.raises(ValueError, match="changed"):
        context.coordinator.queue("test", NOW)
    assert context.repository.outbox("demo") == []
    stored = context.repository.get("demo", "experiment", "test")
    stored["specification"]["currency"] = "EUR"
    context.repository.put("demo", "experiment", "test", stored)
    with pytest.raises(ValueError, match="digest"):
        context.coordinator.get("test")


@pytest.mark.parametrize(
    "overrides",
    [
        {"customer_ids": []},
        {"customer_ids": ["u1", "u1"]},
        {"customer_ids": ["missing"]},
        {"end": START},
        {"start": NOW - timedelta(seconds=1)},
        {"primary_metric": "open_rate"},
        {"experiment_id": "../bad"},
        {"start": START.replace(tzinfo=None)},
    ],
)
def test_invalid_plans_have_no_drafts_or_sends(context, overrides):
    with pytest.raises(ValueError):
        prepare(context, **overrides)
    assert not context.campaigns.records
    assert context.repository.outbox("demo") == []


def test_unsubscribed_or_mismatched_tenant_and_all_holdout_audiences_rejected(context):
    context.snapshots.data.customers[0].marketing_consent = False
    with pytest.raises(ValueError, match="ineligible"):
        prepare(context)
    context.snapshots.data.customers[0].marketing_consent = True
    context.snapshots.data.tenant_id = "other"
    with pytest.raises(ValueError, match="tenant"):
        prepare(context)
    context.snapshots.data.tenant_id = "demo"
    holdout = next(
        cid
        for cid in context.customers
        if context.coordinator.experiments.assign("demo", "test", cid) == "holdout"
    )
    with pytest.raises(ValueError, match="no control or variant"):
        prepare(context, customer_ids=[holdout])


def test_intention_to_treat_evaluation_counts_orders_not_assignment_as_sends(context):
    record = prepare(context)
    assignments = record["assignments"]
    control = next(cid for cid, arm in assignments.items() if arm == "control")
    variant = next(cid for cid, arm in assignments.items() if arm == "variant")
    holdout = next(cid for cid, arm in assignments.items() if arm == "holdout")

    def order(identifier, customer_id, amount, **kwargs):
        return Order(
            id=identifier,
            customer_id=customer_id,
            occurred_at=kwargs.pop("occurred_at", START + timedelta(days=1)),
            total=amount,
            currency=kwargs.pop("currency", "USD"),
            **kwargs,
        )

    one = order("valid", variant, "100", refunded="20")
    context.snapshots.data.orders = [
        one,
        one,
        order("control", control, "30"),
        order("holdout", holdout, "10"),
        order("wrong", "unknown", "10000"),
        order("foreign", variant, "10000", currency="EUR"),
        order("boundary", variant, "10000", occurred_at=END),
        order("pending", variant, "10000", status="pending"),
        order("refunded", variant, "10000", status="refunded"),
    ]
    message = Message(
        id="valid-message",
        customer_id=variant,
        campaign_id=record["draft_ids"]["variant"],
        sent_at=START,
    )
    wrong = Message(
        id="wrong-message",
        customer_id=holdout,
        campaign_id=record["draft_ids"]["variant"],
        sent_at=START,
    )
    context.snapshots.data.messages = [message, wrong]
    context.snapshots.data.events = [
        Event(
            id="delivery",
            kind="delivered",
            occurred_at=START + timedelta(minutes=1),
            message_id=message.id,
            customer_id=variant,
            campaign_id=message.campaign_id,
        ),
        Event(
            id="wrong-delivery",
            kind="delivered",
            occurred_at=START + timedelta(minutes=1),
            message_id=message.id,
            customer_id=control,
            campaign_id=message.campaign_id,
        ),
    ]
    result = context.coordinator.evaluate("test", END + timedelta(hours=1))["results"]
    assert result["window_closed"] is True
    assert result["arms"]["variant"]["revenue"] == "80"
    assert result["arms"]["control"]["revenue"] == "30"
    assert result["arms"]["holdout"]["revenue"] == "10"
    assert sum(arm["participants"] for arm in result["arms"].values()) == len(assignments)
    assert result["arms"]["variant"]["observed_accepted_messages"] == 1
    assert result["arms"]["variant"]["observed_delivered_messages"] == 1
    assert result["arms"]["holdout"]["observed_accepted_messages"] == 0
    assert result["arms"]["variant"]["contribution"] is None


def test_open_window_unknown_coverage_and_monetary_primary_never_declare_winner(context):
    prepare(context, primary_metric="revenue_per_customer")
    result = context.coordinator.evaluate("test", START + timedelta(days=1))["results"]
    assert result["window_closed"] is False
    assert result["winner"] is None
    context.snapshots.data.coverage["orders"] = False
    result = context.coordinator.evaluate("test", END)
    assert result["status"] == "insufficient_data"
    assert result["results"] is None
    with pytest.raises(ValueError, match="not started"):
        context.coordinator.evaluate("test", NOW)
    with pytest.raises(ValueError, match="ended"):
        context.coordinator.queue("test", END)


def test_experiment_state_is_tenant_scoped(context):
    prepare(context)
    other = ExperimentCoordinator(
        context.config.model_copy(update={"id": "other"}),
        context.repository,
        context.campaigns,
        context.snapshots,
    )
    with pytest.raises(ValueError, match="Unknown"):
        other.get("test")


def test_wrong_record_key_and_missing_active_draft_are_rejected(context):
    record = prepare(context)
    context.repository.put("demo", "experiment", "copied", record)
    with pytest.raises(ValueError, match="ID"):
        context.coordinator.get("copied")
    record["draft_ids"].pop("variant")
    context.repository.put("demo", "experiment", "test", record)
    with pytest.raises(ValueError, match="missing"):
        context.coordinator.get("test")

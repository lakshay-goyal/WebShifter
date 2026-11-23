"""Shared validated contracts. All identifiers are scoped to one tenant."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Customer(Record):
    id: str
    email: str | None = None
    first_name: str = ""
    marketing_consent: bool | None = None
    consent_updated_at: AwareDatetime | None = None
    suppressed: bool = False
    traits: dict[str, Any] = Field(default_factory=dict)


class Product(Record):
    id: str
    title: str
    url: str
    price: Decimal = Field(ge=0)
    currency: str
    inventory: int | None = None
    available: bool = False
    categories: list[str] = Field(default_factory=list)
    margin: Decimal | None = None
    replenishment_days: int | None = Field(default=None, gt=0)


class Order(Record):
    id: str
    customer_id: str
    occurred_at: AwareDatetime
    total: Decimal = Field(ge=0)
    currency: str
    product_ids: list[str] = Field(default_factory=list)
    status: str = "paid"
    refunded: Decimal = Field(default=Decimal(0), ge=0)
    contribution: Decimal | None = None
    campaign_id: str | None = None
    discount: Decimal = Field(default=Decimal(0), ge=0)


class Message(Record):
    id: str
    customer_id: str
    campaign_id: str
    sent_at: AwareDatetime
    category: Literal["marketing", "transactional"] = "marketing"
    workflow_id: str | None = None
    template_version: str | None = None
    variant: str | None = None
    sending_cost: Decimal | None = None
    provider_id: str | None = None


EventKind = Literal[
    "accepted",
    "sent",
    "delivered",
    "delayed",
    "failed",
    "bounced",
    "complained",
    "opened",
    "clicked",
    "unsubscribed",
    "subscribed",
    "replied",
    "viewed",
    "cart.abandoned",
    "checkout.abandoned",
    "checkout.recovered",
    "order.placed",
    "quote.requested",
    "account.approved",
    "birthday",
    "anniversary",
    "reward.earned",
    "referral.completed",
    "price.dropped",
    "back_in_stock",
]


class Event(Record):
    id: str
    kind: EventKind
    occurred_at: AwareDatetime
    customer_id: str | None = None
    message_id: str | None = None
    campaign_id: str | None = None
    source: str = "export"
    properties: dict[str, Any] = Field(default_factory=dict)


class WorkflowHealth(Record):
    workflow_id: str
    queued: int = Field(default=0, ge=0)
    failed: int = Field(default=0, ge=0)
    completed: int = Field(default=0, ge=0)
    oldest_due_at: AwareDatetime | None = None


class Snapshot(Record):
    tenant_id: str
    collected_at: AwareDatetime
    customers: list[Customer] = Field(default_factory=list)
    products: list[Product] = Field(default_factory=list)
    orders: list[Order] = Field(default_factory=list)
    messages: list[Message] = Field(default_factory=list)
    events: list[Event] = Field(default_factory=list)
    workflows: list[WorkflowHealth] = Field(default_factory=list)
    coverage: dict[str, bool] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)
    source: str = "unknown"


class Period(Record):
    start: AwareDatetime
    end: AwareDatetime

    @model_validator(mode="after")
    def ordered(self) -> Period:
        if self.end <= self.start:
            raise ValueError("period end must follow start")
        return self


class Segment(Record):
    name: str
    customer_ids: list[str]
    description: str


class Finding(Record):
    code: str
    severity: Literal["info", "warning", "critical"]
    detail: str
    evidence: list[str] = Field(default_factory=list)


class Analysis(Record):
    tenant_id: str
    period: Period
    metrics: dict[str, Any]
    previous_metrics: dict[str, Any] = Field(default_factory=dict)
    changes: dict[str, Any] = Field(default_factory=dict)
    campaigns: dict[str, Any] = Field(default_factory=dict)
    segments: list[Segment] = Field(default_factory=list)
    findings: list[Finding] = Field(default_factory=list)
    recommendations: dict[str, list[str]] = Field(default_factory=dict)
    limitations: list[str] = Field(default_factory=list)


class Hypothesis(Record):
    title: str
    evidence: list[str]
    confidence: Literal["low", "medium", "high"]
    proposed_action: str
    primary_metric: str
    success_criterion: str
    owner: str = "agency operator"


class InsightBundle(Record):
    summary: str
    hypotheses: list[Hypothesis] = Field(default_factory=list)
    next_actions: list[str] = Field(default_factory=list)
    calendar: list[dict[str, str]] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    model: str = "offline"
    usage: dict[str, Any] = Field(default_factory=dict)


class CampaignBrief(Record):
    kind: str
    objective: str
    segment: str
    product_ids: list[str] = Field(default_factory=list)
    verified_facts: dict[str, str] = Field(default_factory=dict)
    tone: str = "clear and helpful"


class CampaignContent(Record):
    subject: str = Field(min_length=1, max_length=200)
    preview: str = Field(default="", max_length=250)
    paragraphs: list[str] = Field(min_length=1, max_length=12)
    cta_label: str = "Explore"
    product_ids: list[str] = Field(default_factory=list)
    fact_ids: list[str] = Field(default_factory=list)

    @field_validator("subject", "preview", "cta_label")
    @classmethod
    def no_newlines(cls, value: str) -> str:
        if "\r" in value or "\n" in value:
            raise ValueError("header-like values must have no newlines")
        return value


class CampaignDraft(Record):
    id: str
    tenant_id: str
    brief: CampaignBrief
    content: CampaignContent
    customer_ids: list[str]
    created_at: AwareDatetime
    scheduled_at: AwareDatetime
    expires_at: AwareDatetime
    status: Literal["draft", "approved", "queued", "cancelled"] = "draft"


class Envelope(Record):
    tenant_id: str
    recipient: str
    sender: str
    subject: str
    html: str
    text: str
    reply_to: str | None = None
    headers: dict[str, str] = Field(default_factory=dict)


class SourceConfig(Record):
    kind: str
    options: dict[str, Any] = Field(default_factory=dict)


class TenantConfig(Record):
    id: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")
    name: str
    currency: str = "USD"
    timezone: str = "UTC"
    sources: list[SourceConfig]
    sender: str = ""
    reply_to: str | None = None
    postal_address: str = ""
    store_url: str = ""
    unsubscribe_url: str = ""
    preferences_url: str = ""
    report_recipients: list[str] = Field(default_factory=list)
    reasoner: str = "offline"
    composer: str = "offline"
    provider: str = "dry_run"
    model: str = "gpt-4.1-mini"
    provider_key_env: str = "RESEND_API_KEY"
    openai_key_env: str = "OPENAI_API_KEY"
    webhook_secret_env: str = "RESEND_WEBHOOK_SECRET"
    api_token_env: str = "EMAIL_PREMIUM_API_TOKEN"
    read_token_env: str = "EMAIL_PREMIUM_READ_TOKEN"
    link_secret_env: str = "EMAIL_PREMIUM_LINK_SECRET"
    live_sending: bool = False
    daily_cap: int = Field(default=1, ge=1, le=10)
    weekly_cap: int = Field(default=3, ge=1, le=30)
    quiet_start: int = Field(default=21, ge=0, le=23)
    quiet_end: int = Field(default=8, ge=0, le=23)
    freshness_hours: int = Field(default=24, ge=1, le=168)
    attribution_days: int = Field(default=7, ge=1, le=30)
    history_days: int = Field(default=180, ge=14, le=3650)
    retention_days: int = Field(default=180, ge=14, le=3650)
    monthly_ai_call_limit: int = Field(default=100, ge=0, le=10000)
    sending_cost_per_email: Decimal | None = None
    management_cost_per_week: Decimal | None = None
    approved_facts: dict[str, str] = Field(default_factory=dict)

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value: str) -> str:
        from zoneinfo import ZoneInfo

        ZoneInfo(value)
        return value

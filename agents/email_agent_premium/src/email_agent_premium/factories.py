"""The sole composition root. Registries are open to new provider classes."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Generic, TypeVar

from .ai import (
    CampaignContentValidator,
    OfflineContentComposer,
    OfflineReasoner,
    OpenAIContentComposer,
    OpenAIReasoner,
)
from .analytics import JourneyPlanner, PremiumAnalysisService
from .bridge_services import TenantPreferenceService
from .budget import AICallBudget, BudgetedComposer, BudgetedReasoner
from .config import EnvironmentSecrets, ServiceConfig
from .connectors import (
    CompositeSnapshotSource,
    FixtureSnapshotSource,
    HTTPSnapshotSource,
    JsonSnapshotSource,
    ShopifySnapshotSource,
    WooCommerceSnapshotSource,
)
from .delivery import (
    BrandedEmailRenderer,
    DryRunDeliveryProvider,
    RecipientLinkBuilder,
    ResendDeliveryProvider,
)
from .domain import TenantConfig
from .graph import PremiumReviewGraph
from .policy import ApprovalService, SendPolicy
from .ports import (
    AnalysisService,
    ApplicationRepository,
    ContentService,
    DeliveryProvider,
    PrivacyAdministration,
    ReasoningService,
    SnapshotSource,
)
from .privacy import PrivacyService
from .reporting import FileReportPublisher, MarkdownReportRenderer
from .services import CampaignService, OutboxWorker, ReviewJobService, SnapshotService
from .storage import SQLiteRepository

T = TypeVar("T")


class ComponentRegistry(Generic[T]):
    def __init__(self):
        self._builders: dict[str, Callable[..., T]] = {}

    def register(self, name: str, builder: Callable[..., T], *, replace: bool = False) -> None:
        if name in self._builders and not replace:
            raise ValueError(f"component already registered: {name}")
        self._builders[name] = builder

    def create(self, name: str, *args, **kwargs) -> T:
        try:
            builder = self._builders[name]
        except KeyError:
            raise ValueError(
                f"unknown component {name}; choose from {sorted(self._builders)}"
            ) from None
        return builder(*args, **kwargs)


class DeferredResendProvider:
    is_dry_run = False

    def __init__(self, config: TenantConfig, secrets: EnvironmentSecrets):
        self.config, self.secrets = config, secrets
        self.provider = None

    def send(self, envelope, idempotency_key: str) -> str:
        if self.provider is None:
            self.provider = ResendDeliveryProvider(
                self.secrets.require(self.config.provider_key_env)
            )
        return self.provider.send(envelope, idempotency_key)


class ConfiguredEmailRenderer:
    def __init__(self, secrets: EnvironmentSecrets):
        self.secrets = secrets

    def render(self, content, snapshot, config, recipient):
        signer = RecipientLinkBuilder(self.secrets.require(config.link_secret_env))
        return BrandedEmailRenderer(signer).render(content, snapshot, config, recipient)


@dataclass
class TenantApplication:
    config: TenantConfig
    repository: ApplicationRepository
    reviews: ReviewJobService
    snapshots: SnapshotService
    campaigns: CampaignService
    approvals: ApprovalService
    worker: OutboxWorker
    journeys: JourneyPlanner
    analyzer: AnalysisService
    provider: DeliveryProvider
    privacy: PrivacyAdministration


class ApplicationFactory:
    def __init__(
        self,
        config: ServiceConfig,
        secrets: EnvironmentSecrets | None = None,
        repository: ApplicationRepository | None = None,
        privacy: PrivacyAdministration | None = None,
    ):
        self.config = config
        self.secrets = secrets or EnvironmentSecrets()
        self.repository = (
            repository
            if repository is not None
            else SQLiteRepository(config.data_dir / "premium.sqlite3")
        )
        if privacy is None and not isinstance(self.repository, SQLiteRepository):
            raise ValueError("custom repositories must supply their privacy administration adapter")
        self.privacy = (
            privacy if privacy is not None else PrivacyService(self.repository, config.data_dir)
        )
        self.preferences = TenantPreferenceService(config, self.repository)
        self.sources = ComponentRegistry[SnapshotSource]()
        self.reasoners = ComponentRegistry[ReasoningService]()
        self.composers = ComponentRegistry[ContentService]()
        self.senders = ComponentRegistry[DeliveryProvider]()
        self.analyzers = ComponentRegistry[AnalysisService]()
        self._register_defaults()

    def _register_defaults(self) -> None:
        self.sources.register(
            "fixture", lambda source: FixtureSnapshotSource(source.options["path"])
        )
        self.sources.register("export", lambda source: JsonSnapshotSource(source.options["path"]))
        self.sources.register("http_snapshot", lambda source: HTTPSnapshotSource(source.options))
        self.sources.register("shopify", lambda source: ShopifySnapshotSource(source.options))
        self.sources.register(
            "woocommerce", lambda source: WooCommerceSnapshotSource(source.options)
        )
        self.reasoners.register("offline", lambda config: OfflineReasoner())
        self.reasoners.register("openai", lambda config: OpenAIReasoner(config))
        self.composers.register("offline", lambda config: OfflineContentComposer(config))
        self.composers.register("openai", lambda config: OpenAIContentComposer(config))
        self.senders.register(
            "dry_run",
            lambda config: DryRunDeliveryProvider(self.config.data_dir / "previews" / config.id),
        )
        self.senders.register("resend", lambda config: DeferredResendProvider(config, self.secrets))
        self.analyzers.register("premium", lambda config: PremiumAnalysisService(config))

    def build(self, tenant_id: str, *, analyzer: str = "premium") -> TenantApplication:
        if self.repository.get(tenant_id, "tenant_erased", "active"):
            raise ValueError("tenant has been erased; provision a new tenant")
        state = self.repository.get(tenant_id, "integration_state", "active") or {}
        if state.get("paused"):
            raise ValueError("premium integration is paused")
        config = self.preferences.tenant(tenant_id)
        if not config.sources:
            raise ValueError("tenant must configure at least one source")
        source = CompositeSnapshotSource(
            [self.sources.create(item.kind, item) for item in config.sources]
        )
        analysis_service = self.analyzers.create(analyzer, config)
        reasoner = self.reasoners.create(config.reasoner, config)
        composer = self.composers.create(config.composer, config)
        budget = AICallBudget(config, self.repository)
        if config.reasoner != "offline":
            reasoner = BudgetedReasoner(reasoner, budget)
        if config.composer != "offline":
            composer = BudgetedComposer(composer, budget)
        provider = self.senders.create(config.provider, config)
        validator = CampaignContentValidator(config)
        snapshots = SnapshotService(config, source, self.repository)
        approvals = ApprovalService(self.repository, config)
        campaigns = CampaignService(
            config, composer, validator, snapshots, self.repository, approvals
        )
        policy = SendPolicy(self.repository, config, approvals)
        worker = OutboxWorker(
            config,
            snapshots,
            campaigns,
            policy,
            validator,
            ConfiguredEmailRenderer(self.secrets),
            provider,
            self.repository,
        )
        graph = PremiumReviewGraph(
            source,
            analysis_service,
            reasoner,
            self.repository,
            FileReportPublisher(self.config.data_dir / "reports", MarkdownReportRenderer()),
        )
        return TenantApplication(
            config,
            self.repository,
            ReviewJobService(config, graph, self.repository, self.privacy),
            snapshots,
            campaigns,
            approvals,
            worker,
            JourneyPlanner(config),
            analysis_service,
            provider,
            self.privacy,
        )

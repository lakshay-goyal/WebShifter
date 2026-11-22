"""Composable deterministic marketing intelligence."""

from .experiments import ExperimentService
from .journeys import (
    CampaignCalendarService,
    JourneyCatalog,
    JourneyPlanner,
    JourneyProposal,
    PostPurchaseJourneyService,
    RecoveryStrategyService,
)
from .service import (
    AnomalyDetector,
    AttributionService,
    MetricCalculator,
    PremiumAnalysisService,
    ProductRecommendationService,
    RfmSegmentationService,
)

__all__ = [
    "AnomalyDetector",
    "AttributionService",
    "CampaignCalendarService",
    "ExperimentService",
    "JourneyCatalog",
    "JourneyPlanner",
    "JourneyProposal",
    "MetricCalculator",
    "PostPurchaseJourneyService",
    "PremiumAnalysisService",
    "ProductRecommendationService",
    "RecoveryStrategyService",
    "RfmSegmentationService",
]

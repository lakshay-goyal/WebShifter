# Data models

Define validated data shapes and small interchangeable service contracts.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [application_exceptions.py](application_exceptions.py): `PremiumServiceError`, `ConfigurationError`, `UnsupportedExecutionRouteError`, `DataCollectionError`, `MessagePolicyViolationError`, `TenantRecordNotFoundError`, `OperationConflictError`, `AuthenticationFailedError`.
- [collected_client_data.py](collected_client_data.py): `CollectedClientData`.
- [commerce_records.py](commerce_records.py): `CustomerContact`, `CatalogProduct`, `CustomerOrder`.
- [conversation_records.py](conversation_records.py): `ConversationMessage`, `ConversationInteraction`, `CustomerActivityEvent`.
- [integration_options.py](integration_options.py): `WorkflowExecutionRoute`, `WhatsAppDeliveryProvider`, `CommercePlatform`.
- [marketing_campaign_records.py](marketing_campaign_records.py): `WhatsAppMessageTemplate`, `OutboundMarketingCampaign`, `WhatsAppMessageSubmission`, `WhatsAppSubmissionResult`, `MessageSendPermission`.
- [performance_report_records.py](performance_report_records.py): `PerformanceImprovementRecommendation`, `PerformanceAnalysis`, `PerformanceReview`, `ClientPerformanceReport`.
- [service_interfaces.py](service_interfaces.py): `ClientDataSource`, `PerformanceMetricsCalculator`, `PerformanceReviewGenerator`, `WhatsAppDeliveryClient`, `PerformanceReportDeliveryClient`.
- [time_windows.py](time_windows.py): `TimeWindow`.
- [validated_model_base.py](validated_model_base.py): `ValidatedDataModel`.

Keep new files and classes specific to this responsibility. See the project naming guide.

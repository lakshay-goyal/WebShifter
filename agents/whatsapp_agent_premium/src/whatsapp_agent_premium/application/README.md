# Application

Construct and coordinate the services needed by one isolated client.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [application_factory.py](application_factory.py): `RegisteredComponentFactory`, `WhatsAppDeliveryClientFactory`, `PerformanceReviewGeneratorFactory`, `LazyOpenAIPerformanceReviewGenerator`, `ExecutionRuntimeFactory`, `ClientAutomationApplicationFactory`.
- [client_automation_service.py](client_automation_service.py): `ClientWhatsAppAutomationService`.
- [environment_credentials.py](environment_credentials.py): `EnvironmentCredentialReader`.
- [execution_route_validation.py](execution_route_validation.py): `ExecutionRouteCompatibilityValidator`.
- [settings_models.py](settings_models.py): `DataSourceSettings`, `WhatsAppConnectionSettings`, `MessageSendingPolicySettings`, `ClientTenantSettings`, `PremiumApplicationSettings`.

Keep new files and classes specific to this responsibility. See the project naming guide.

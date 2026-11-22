# Api

HTTP entry points, authentication and feature-specific endpoint registration.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [api_application.py](api_application.py): Create the HTTP application and connect its feature-specific route groups..
- [request_correlation.py](request_correlation.py): Give each HTTP request a trace identifier and reject oversized request bodies..
- [request_models.py](request_models.py): `GeneratePerformanceReviewRequest`, `ApproveMarketingCampaignRequest`, `ChangeMessagingPauseRequest`, `ChangeHumanHandoffRequest`, `SendRequestedServiceReplyRequest`, `RecommendCatalogProductsRequest`, `TriageCustomerSupportRequest`, `QualifySalesLeadRequest`, `DraftVerifiedProductTemplateRequest`, `CreateCampaignExperimentRequest`.
- [service_error_responses.py](service_error_responses.py): `ServiceExceptionResponseMapper`.
- [tenant_authentication.py](tenant_authentication.py): `TenantApiTokenAuthenticator`.
- [verified_webhook_request_reader.py](verified_webhook_request_reader.py): Verified webhook request reader..

Endpoint groups live under [routes/](routes/), named for the feature they expose.

Keep new files and classes specific to this responsibility. See the project naming guide.

# Code map: find each implementation

Start with [the beginner walkthrough](../START_HERE.md) if the architecture is unfamiliar.
All source paths below are relative to `src/whatsapp_agent_premium/`. Public method
names identify the operation; follow a file link for its arguments, docstring and tests.

## Application

Construct and coordinate the services needed by one isolated client.

### [application/application_factory.py](../src/whatsapp_agent_premium/application/application_factory.py)

Store named constructors so a new implementation can be added without changing business services.

Classes: `RegisteredComponentFactory`, `WhatsAppDeliveryClientFactory`, `PerformanceReviewGeneratorFactory`, `LazyOpenAIPerformanceReviewGenerator`, `ExecutionRuntimeFactory`, `ClientAutomationApplicationFactory`.

Entry points: `register_component_builder()`, `create_registered_component()`, `generate_performance_review()`, `create_execution_runtime()`, `build_client_automation_service()`.

### [application/client_automation_service.py](../src/whatsapp_agent_premium/application/client_automation_service.py)

Coordinate one client's reporting, campaigns, assistance, privacy and operational jobs.

Classes: `ClientWhatsAppAutomationService`.

Entry points: `collect_latest_protected_client_data()`, `generate_client_performance_report()`, `deliver_saved_performance_report()`, `propose_customer_journey_campaigns()`, `set_contact_human_handoff()`, `send_requested_service_reply()`, `erase_client_contact_data()`, `remove_expired_client_history()`.

### [application/environment_credentials.py](../src/whatsapp_agent_premium/application/environment_credentials.py)

Read server-only secrets from configured environment variable names.

Classes: `EnvironmentCredentialReader`.

Entry points: `get_environment_secret()`.

### [application/execution_route_validation.py](../src/whatsapp_agent_premium/application/execution_route_validation.py)

Reject unavailable runtimes and incompatible execution/provider combinations.

Classes: `ExecutionRouteCompatibilityValidator`.

Entry points: `validate_execution_route_and_provider()`.

### [application/settings_models.py](../src/whatsapp_agent_premium/application/settings_models.py)

Select a read-only source and the options required to construct it.

Classes: `DataSourceSettings`, `WhatsAppConnectionSettings`, `MessageSendingPolicySettings`, `ClientTenantSettings`, `PremiumApplicationSettings`.

Entry points: `validate_client_timezone()`, `validate_unique_tenants_and_credentials()`, `get_tenant_settings()`, `load_from_json_file()`.

## Api

HTTP entry points, authentication and feature-specific endpoint registration.

### [api/api_application.py](../src/whatsapp_agent_premium/api/api_application.py)

Create the HTTP application and connect its feature-specific route groups.

Entry points: `create_whatsapp_premium_api()`.

### [api/request_correlation.py](../src/whatsapp_agent_premium/api/request_correlation.py)

Give each HTTP request a trace identifier and reject oversized request bodies.

Entry points: `attach_correlation_id_and_limit_request_size()`.

### [api/request_models.py](../src/whatsapp_agent_premium/api/request_models.py)

HTTP input identifying the cadence and exact reporting time window.

Classes: `GeneratePerformanceReviewRequest`, `ApproveMarketingCampaignRequest`, `ChangeMessagingPauseRequest`, `ChangeHumanHandoffRequest`, `SendRequestedServiceReplyRequest`, `RecommendCatalogProductsRequest`, `TriageCustomerSupportRequest`, `QualifySalesLeadRequest`, `DraftVerifiedProductTemplateRequest`, `CreateCampaignExperimentRequest`.

### [api/routes/campaign_and_worker_routes.py](../src/whatsapp_agent_premium/api/routes/campaign_and_worker_routes.py)

Register only the campaign and worker endpoints.

Classes: `CampaignAndWorkerApiRoutes`.

### [api/routes/campaign_experiment_routes.py](../src/whatsapp_agent_premium/api/routes/campaign_experiment_routes.py)

Register only the campaign experiment endpoints.

Classes: `CampaignExperimentApiRoutes`.

### [api/routes/connection_and_health_routes.py](../src/whatsapp_agent_premium/api/routes/connection_and_health_routes.py)

Register only the connection and health endpoints.

Classes: `ConnectionAndHealthApiRoutes`.

### [api/routes/contact_privacy_routes.py](../src/whatsapp_agent_premium/api/routes/contact_privacy_routes.py)

Register only the contact privacy endpoints.

Classes: `ContactPrivacyApiRoutes`.

### [api/routes/customer_assistance_routes.py](../src/whatsapp_agent_premium/api/routes/customer_assistance_routes.py)

Register only the customer assistance endpoints.

Classes: `CustomerAssistanceApiRoutes`.

### [api/routes/performance_report_routes.py](../src/whatsapp_agent_premium/api/routes/performance_report_routes.py)

Register only the performance report endpoints.

Classes: `PerformanceReportApiRoutes`.

### [api/routes/provider_webhook_routes.py](../src/whatsapp_agent_premium/api/routes/provider_webhook_routes.py)

Register only the provider webhook endpoints.

Classes: `ProviderWebhookApiRoutes`.

### [api/service_error_responses.py](../src/whatsapp_agent_premium/api/service_error_responses.py)

Service error responses.

Classes: `ServiceExceptionResponseMapper`.

Entry points: `render_expected_service_error()`.

### [api/tenant_authentication.py](../src/whatsapp_agent_premium/api/tenant_authentication.py)

Tenant authentication.

Classes: `TenantApiTokenAuthenticator`.

Entry points: `require_tenant_role_access()`.

### [api/verified_webhook_request_reader.py](../src/whatsapp_agent_premium/api/verified_webhook_request_reader.py)

Verified webhook request reader.

Entry points: `read_bounded_and_verified_json_request()`.

## Campaigns

Plan, approve and submit marketing campaigns, journeys and experiments.

### [campaigns/campaign_approval_and_dispatch.py](../src/whatsapp_agent_premium/campaigns/campaign_approval_and_dispatch.py)

Manage immutable campaign drafts, operator approval and safe scheduled submission.

Classes: `CampaignApprovalAndDispatchService`.

Entry points: `create_campaign_draft()`, `approve_reviewed_campaign()`, `cancel_campaign_and_pending_messages()`, `dispatch_due_approved_campaign_messages()`.

### [campaigns/customer_journey_planning.py](../src/whatsapp_agent_premium/campaigns/customer_journey_planning.py)

Map explicitly observed lifecycle events onto reviewable campaign objectives.

Classes: `CustomerJourneyProposalStrategy`, `EventBasedCustomerJourneyStrategy`, `InactiveCustomerWinBackStrategy`, `CustomerJourneyCampaignPlanner`.

Entry points: `propose_customer_journey_campaigns()`, `propose_customer_journey_campaigns()`, `propose_customer_journey_campaigns()`, `propose_customer_journey_campaigns()`.

### [campaigns/experiment_approval_and_outcomes.py](../src/whatsapp_agent_premium/campaigns/experiment_approval_and_outcomes.py)

Persist approved experiment assignments and evaluate verified purchase outcomes.

Classes: `ExperimentApprovalAndOutcomeService`.

Entry points: `create_experiment_plan()`, `approve_experiment_plan()`, `validate_campaign_experiment_assignment()`, `evaluate_verified_experiment_outcomes()`.

### [campaigns/experiment_assignment_and_statistics.py](../src/whatsapp_agent_premium/campaigns/experiment_assignment_and_statistics.py)

An experiment plan is reviewable data; this class never sends or promotes.

Classes: `ExperimentAssignmentAndStatisticsService`.

Entry points: `assign_contact_to_experiment_group()`, `create_frozen_experiment_assignment_plan()`, `evaluate_control_variant_and_holdout_results()`.

## Customer assistance

Ground product recommendations, buying-interest extraction and support triage.

### [customer_assistance/catalog_product_recommendations.py](../src/whatsapp_agent_premium/customer_assistance/catalog_product_recommendations.py)

Rank real catalog matches and quote source values verbatim.

Classes: `VerifiedCatalogShoppingAssistant`.

Entry points: `recommend_catalog_products()`, `compare_verified_catalog_products()`.

### [customer_assistance/cross_channel_recommendations.py](../src/whatsapp_agent_premium/customer_assistance/cross_channel_recommendations.py)

Channel recommendations preserve independent permissions and recent outreach.

Classes: `MarketingChannelRecommendationService`.

Entry points: `recommend_marketing_channel()`.

### [customer_assistance/customer_support_triage.py](../src/whatsapp_agent_premium/customer_assistance/customer_support_triage.py)

Read-only order facts require a resource-bound verified customer association.

Classes: `CustomerSupportTriageService`.

Entry points: `triage_customer_support_request()`.

### [customer_assistance/openai_product_recommendations.py](../src/whatsapp_agent_premium/customer_assistance/openai_product_recommendations.py)

The model chooses IDs; source records alone supply all displayed facts.

Classes: `OpenAIProductSelectionOutput`, `OpenAIProductRecommendationService`.

Entry points: `recommend_catalog_products()`.

### [customer_assistance/openai_sales_lead_qualification.py](../src/whatsapp_agent_premium/customer_assistance/openai_sales_lead_qualification.py)

Extract explicitly stated buying details, then apply transparent scoring.

Classes: `ExtractedSalesLeadFields`, `OpenAISalesLeadQualificationService`.

Entry points: `qualify_sales_lead()`.

### [customer_assistance/openai_structured_client.py](../src/whatsapp_agent_premium/customer_assistance/openai_structured_client.py)

Remove obvious contact data and credential-shaped tokens from model queries.

Classes: `ModelInputPrivacyRedactor`, `SchemaBoundOpenAIClientFactory`.

Entry points: `redact_private_data_from_model_input()`, `create_schema_bound_openai_client()`.

### [customer_assistance/sales_lead_qualification.py](../src/whatsapp_agent_premium/customer_assistance/sales_lead_qualification.py)

Explainable buying-interest scoring from explicitly supplied business fields.

Classes: `SalesLeadQualificationService`.

Entry points: `qualify_sales_lead()`.

## Data sources

Read store and conversation evidence without changing external applications.

### [data_sources/authenticated_http_reads.py](../src/whatsapp_agent_premium/data_sources/authenticated_http_reads.py)

Bound requests and scrub provider errors so credentials never enter logs.

Classes: `AuthenticatedReadOnlyHttpClient`.

Entry points: `validate_public_https_source_url()`, `request_read_only_json_response()`.

### [data_sources/collected_data_merging.py](../src/whatsapp_agent_premium/data_sources/collected_data_merging.py)

Avoid accidental last-source-wins data loss and permission escalation.

Classes: `CollectedClientDataMerger`.

Entry points: `merge_collected_client_data()`.

### [data_sources/collected_data_validation.py](../src/whatsapp_agent_premium/data_sources/collected_data_validation.py)

Check canonical source records, stable identities and the expected tenant.

Classes: `CollectedClientDataValidator`.

Entry points: `validate_collected_client_data()`.

### [data_sources/combined_client_data_sources.py](../src/whatsapp_agent_premium/data_sources/combined_client_data_sources.py)

Collect several read-only sources and combine them without silently resolving conflicts.

Classes: `CombinedClientDataSource`.

Entry points: `collect_client_data()`.

### [data_sources/https_feed_data_source.py](../src/whatsapp_agent_premium/data_sources/https_feed_data_source.py)

Read a bounded, authenticated and paginated canonical client-data feed.

Classes: `AuthenticatedHttpsClientDataSource`.

Entry points: `collect_client_data()`.

### [data_sources/json_file_data_source.py](../src/whatsapp_agent_premium/data_sources/json_file_data_source.py)

Read canonical client data from a local JSON export without inventing freshness.

Classes: `JsonFileClientDataSource`.

Entry points: `collect_client_data()`.

### [data_sources/plugin_conversation_exports.py](../src/whatsapp_agent_premium/data_sources/plugin_conversation_exports.py)

Downloaded exports omit the separate consent ledger; consent stays unknown.

Classes: `PluginConversationExportNormalizer`, `PluginConversationExportDataSource`.

Entry points: `normalize_plugin_conversation_export()`, `collect_client_data()`.

### [data_sources/shopify_commerce_data_source.py](../src/whatsapp_agent_premium/data_sources/shopify_commerce_data_source.py)

Collect current catalog/contacts and bounded observed order/checkout history.

Classes: `ShopifyCommerceReadQueries`, `ShopifyCommerceDataSource`.

Entry points: `collect_client_data()`.

### [data_sources/source_factory.py](../src/whatsapp_agent_premium/data_sources/source_factory.py)

Register new builders; each accepts options, credentials and optional HTTP client.

Classes: `ClientDataSourceFactory`.

Entry points: `register_data_source_builder()`, `create_client_data_source()`.

## Data models

Define validated data shapes and small interchangeable service contracts.

### [data_models/application_exceptions.py](../src/whatsapp_agent_premium/data_models/application_exceptions.py)

Application exceptions.

Classes: `PremiumServiceError`, `ConfigurationError`, `UnsupportedExecutionRouteError`, `DataCollectionError`, `MessagePolicyViolationError`, `TenantRecordNotFoundError`, `OperationConflictError`, `AuthenticationFailedError`.

### [data_models/collected_client_data.py](../src/whatsapp_agent_premium/data_models/collected_client_data.py)

A tenant-scoped collection of commerce and conversation records with freshness and coverage.

Classes: `CollectedClientData`.

### [data_models/commerce_records.py](../src/whatsapp_agent_premium/data_models/commerce_records.py)

A WhatsApp contact with separate consent, verified identity and human-handoff state.

Classes: `CustomerContact`, `CatalogProduct`, `CustomerOrder`.

### [data_models/conversation_records.py](../src/whatsapp_agent_premium/data_models/conversation_records.py)

One observed inbound or outbound message and its delivery evidence.

Classes: `ConversationMessage`, `ConversationInteraction`, `CustomerActivityEvent`.

### [data_models/integration_options.py](../src/whatsapp_agent_premium/data_models/integration_options.py)

Where workflow logic executes, independently of the store and delivery provider.

Classes: `WorkflowExecutionRoute`, `WhatsAppDeliveryProvider`, `CommercePlatform`.

### [data_models/marketing_campaign_records.py](../src/whatsapp_agent_premium/data_models/marketing_campaign_records.py)

A named template and its account, language, category and observed provider approval.

Classes: `WhatsAppMessageTemplate`, `OutboundMarketingCampaign`, `WhatsAppMessageSubmission`, `WhatsAppSubmissionResult`, `MessageSendPermission`.

Entry points: `validate_schedule_and_unique_audience()`.

### [data_models/performance_report_records.py](../src/whatsapp_agent_premium/data_models/performance_report_records.py)

A reviewable improvement proposal with evidence, owner and a measurable success rule.

Classes: `PerformanceImprovementRecommendation`, `PerformanceAnalysis`, `PerformanceReview`, `ClientPerformanceReport`.

### [data_models/service_interfaces.py](../src/whatsapp_agent_premium/data_models/service_interfaces.py)

Service interfaces.

Classes: `ClientDataSource`, `PerformanceMetricsCalculator`, `PerformanceReviewGenerator`, `WhatsAppDeliveryClient`, `PerformanceReportDeliveryClient`.

Entry points: `collect_client_data()`, `calculate_performance_metrics()`, `generate_performance_review()`, `submit_whatsapp_message()`, `get_current_template_approval()`, `deliver_performance_report()`.

### [data_models/time_windows.py](../src/whatsapp_agent_premium/data_models/time_windows.py)

A timezone-aware interval including start and excluding end.

Classes: `TimeWindow`.

Entry points: `get_current_utc_time()`, `validate_chronological_time_window()`, `contains_timestamp()`.

### [data_models/validated_model_base.py](../src/whatsapp_agent_premium/data_models/validated_model_base.py)

Base for validated records; reject unknown fields so integration mistakes fail clearly.

Classes: `ValidatedDataModel`.

## Messaging

Authorize submissions, communicate with Meta and process signed provider evidence.

### [messaging/event_ingestion_and_receipts.py](../src/whatsapp_agent_premium/messaging/event_ingestion_and_receipts.py)

Coordinate event dedupe, STOP overlays and monotonic receipt application.

Classes: `StoreAndWhatsAppEventIngestionService`.

Entry points: `ingest_verified_meta_webhook()`, `ingest_verified_shopify_webhook()`, `reconcile_pending_delivery_receipts()`.

### [messaging/marketing_template_drafting.py](../src/whatsapp_agent_premium/messaging/marketing_template_drafting.py)

Marketing template drafting.

Classes: `VerifiedProductTemplateDraftService`.

Entry points: `draft_template_from_verified_product_facts()`.

### [messaging/meta_cloud_message_delivery.py](../src/whatsapp_agent_premium/messaging/meta_cloud_message_delivery.py)

Transport only: callers must use the policy gateway and durable outbox.

Classes: `MetaCloudWhatsAppDeliveryClient`.

Entry points: `get_current_template_approval()`, `verify_phone_number_belongs_to_waba()`, `submit_whatsapp_message()`.

### [messaging/meta_webhook_event_parsing.py](../src/whatsapp_agent_premium/messaging/meta_webhook_event_parsing.py)

Customer/provider phone identifiers remain unverified contact identifiers.

Classes: `MetaWhatsAppWebhookEventParser`.

Entry points: `parse_meta_webhook_events()`.

### [messaging/offline_message_delivery.py](../src/whatsapp_agent_premium/messaging/offline_message_delivery.py)

Synthetic approval exists only in the offline test adapter.

Classes: `OfflineWhatsAppDeliveryClient`.

Entry points: `get_current_template_approval()`, `submit_whatsapp_message()`.

### [messaging/send_permission_checks.py](../src/whatsapp_agent_premium/messaging/send_permission_checks.py)

A known phone number or identity link is never marketing consent.

Classes: `WhatsAppMarketingConsentValidator`, `ApprovedMarketingTemplateValidator`, `WhatsAppSendPermissionChecker`.

Entry points: `has_explicit_marketing_consent()`, `find_template_permission_violations()`, `check_marketing_message_permission()`, `check_requested_service_reply_permission()`.

### [messaging/webhook_signature_verification.py](../src/whatsapp_agent_premium/messaging/webhook_signature_verification.py)

Webhook signature verification.

Classes: `WebhookSignatureVerifier`.

Entry points: `verify_meta_webhook_signature()`, `verify_shopify_webhook_signature()`, `verify_meta_subscription_challenge()`.

## Reporting

Calculate performance, generate scheduled reviews and produce report documents.

### [reporting/crm_webhook_delivery.py](../src/whatsapp_agent_premium/reporting/crm_webhook_delivery.py)

POST aggregate reports only to a configured authenticated CRM endpoint.

Classes: `CrmWebhookReportDeliveryClient`.

Entry points: `deliver_performance_report()`.

### [reporting/offline_performance_review.py](../src/whatsapp_agent_premium/reporting/offline_performance_review.py)

Useful deterministic daily overview and a network-free development mode.

Classes: `OfflinePerformanceReviewGenerator`.

Entry points: `generate_performance_review()`.

### [reporting/openai_performance_review.py](../src/whatsapp_agent_premium/reporting/openai_performance_review.py)

LangChain adapter restricted to numeric business aggregates and proposals.

Classes: `OpenAIImprovementRecommendationOutput`, `OpenAIPerformanceReviewOutput`, `OpenAIPerformanceReviewGenerator`.

Entry points: `build_privacy_safe_aggregate_metrics()`, `generate_performance_review()`.

### [reporting/performance_metric_calculations.py](../src/whatsapp_agent_premium/reporting/performance_metric_calculations.py)

Calculate observed cohorts; never substitute modeled engagement for data.

Classes: `WhatsAppPerformanceMetricsCalculator`.

Entry points: `calculate_performance_metrics()`.

### [reporting/report_document_rendering.py](../src/whatsapp_agent_premium/reporting/report_document_rendering.py)

Report document rendering.

Classes: `PerformanceReportDocumentRenderer`.

Entry points: `render_performance_report_markdown()`, `render_performance_report_html()`.

### [reporting/report_file_publishing.py](../src/whatsapp_agent_premium/reporting/report_file_publishing.py)

Report file publishing.

Classes: `PerformanceReportFilePublisher`.

Entry points: `publish_performance_report_files()`.

### [reporting/scheduled_performance_review.py](../src/whatsapp_agent_premium/reporting/scheduled_performance_review.py)

Scheduled performance review.

Classes: `PerformanceReviewWorkflowState`, `ScheduledPerformanceReviewWorkflow`.

Entry points: `collect_client_data()`, `calculate_report_metrics_and_budget_alerts()`, `generate_performance_review()`, `save_and_publish_performance_report()`, `run_scheduled_performance_review()`.

## Persistence

Read and write tenant-scoped records through interchangeable SQL backends.

### [persistence/sqlite_tenant_repository.py](../src/whatsapp_agent_premium/persistence/sqlite_tenant_repository.py)

Persist tenant records in a local SQLite database with transactional write locks.

Classes: `SqliteTenantRecordRepository`.

### [persistence/supabase_postgres_repository.py](../src/whatsapp_agent_premium/persistence/supabase_postgres_repository.py)

Direct Supabase Postgres connection; private schema outside the Data API.

Classes: `SupabasePostgresTenantRecordRepository`.

### [persistence/tenant_repository_contract.py](../src/whatsapp_agent_premium/persistence/tenant_repository_contract.py)

Tenant repository contract.

Classes: `TenantRecordRepository`.

Entry points: `tenant_transaction()`, `save_tenant_record()`, `get_required_tenant_record()`, `get_optional_tenant_record()`, `list_tenant_records()`, `delete_tenant_record()`, `list_tenant_record_keys()`, `claim_scheduled_job()`, `record_scheduled_job_outcome()`, `reserve_message_budget_and_frequency()`, `get_message_frequency_and_reserved_spend()`, `reserve_monthly_ai_request()`.

### [persistence/transactional_sql_repository.py](../src/whatsapp_agent_premium/persistence/transactional_sql_repository.py)

Common behavior over a tiny transactional SQL adapter.

Classes: `TransactionalSqlTenantRepository`.

Entry points: `tenant_transaction()`, `save_tenant_record()`, `get_required_tenant_record()`, `get_optional_tenant_record()`, `list_tenant_records()`, `list_tenant_record_keys()`, `delete_tenant_record()`, `claim_scheduled_job()`, `record_scheduled_job_outcome()`, `get_message_frequency_and_reserved_spend()`, `reserve_message_budget_and_frequency()`, `reserve_monthly_ai_request()`.

## Privacy

Preserve contact opt-outs, takeover, erasure and retention across collection.

### [privacy/customer_data_protection.py](../src/whatsapp_agent_premium/privacy/customer_data_protection.py)

Collect data while preserving consent suppression, human handoff, erasure and retention.

Classes: `CustomerDataCollectionAndPrivacyService`.

Entry points: `create_tenant_privacy_fingerprint()`, `normalize_phone_number_digits()`, `is_contact_marketing_suppressed()`, `is_contact_erased()`, `suppress_contact_marketing()`, `apply_latest_contact_safety_updates()`, `collect_client_data()`, `erase_contact_and_dependent_records()`.

## Observability

Persist privacy-aware audit records and trace named operations.

### [observability/audit_logging_and_tracing.py](../src/whatsapp_agent_premium/observability/audit_logging_and_tracing.py)

Save allowlisted operational audit records and create OpenTelemetry trace spans.

Classes: `AuditLoggingAndTracingService`.

Entry points: `record_audit_event()`, `trace_operation()`.

## Scheduling

Calculate completed reporting windows in the client timezone.

### [scheduling/reporting_periods.py](../src/whatsapp_agent_premium/scheduling/reporting_periods.py)

Reporting periods.

Classes: `CompletedReportingPeriodCalculator`.

Entry points: `calculate_previous_completed_reporting_period()`.

## Demo

Generate fictional data and exercise the complete service without network calls.

### [demo/offline_demo_runner.py](../src/whatsapp_agent_premium/demo/offline_demo_runner.py)

Offline demo runner.

Classes: `OfflinePremiumServiceDemo`.

Entry points: `run_offline_premium_service_demo()`.

### [demo/synthetic_client_data.py](../src/whatsapp_agent_premium/demo/synthetic_client_data.py)

Synthetic client data.

Classes: `SyntheticClientDataFactory`.

Entry points: `create_synthetic_client_snapshot()`.

## Command line interface

Translate terminal commands and cron invocations into client-service operations.

### [command_line_interface.py](../src/whatsapp_agent_premium/command_line_interface.py)

Translate operator commands and cron invocations into named client operations.

Classes: `WhatsAppPremiumCommandLine`.

Entry points: `start_whatsapp_premium_command_line()`, `build_command_line_parser()`, `execute_requested_command()`, `run_command_line()`.

## Tests and evaluations

Tests mirror the main feature folders: `tests/api`, `tests/campaigns`,
`tests/customer_assistance`, `tests/data_sources`, `tests/messaging`,
`tests/persistence`, `tests/reporting` and `tests/integration`.

Run `python evals/run_offline_agent_evaluations.py` for the independent synthetic
agent checks. The runner reads `evals/datasets/acceptance.json` and uses
`evals/graders/expected_response_grader.py`.

## Premium store plugin bridge

[PremiumPluginFeedDataSource](../src/whatsapp_agent_premium/data_sources/premium_plugin_feed.py) reads the versioned, tenant/account-bound Shopify/WordPress feeds. `collect_client_data()` gathers all pages before normalizing consent, identity and history. Construction is registered as `premium_plugin` in `ClientDataSourceFactory`.

[Plugin setup and shared contracts](../integrations/boilerplates/README.md) describes the two dashboard adapters and operation catalog. `PerformanceReportApiRoutes` additionally exposes authenticated `/scheduled-reviews/{cadence}` using completed local reporting periods and existing job deduplication.

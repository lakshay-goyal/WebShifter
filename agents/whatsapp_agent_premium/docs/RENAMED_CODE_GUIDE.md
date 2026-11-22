# Find code under its new name

The refactor changes Python module paths and class/method names. Existing command
words, HTTP URLs, JSON field names, provider payloads and saved-record formats remain stable.
Imports in tests, evaluations and the installed command have been migrated. There
are no duplicate implementations or old-name forwarding modules to navigate.

If you wrote external Python code importing an earlier internal module, update
that import using this guide. The machine-readable map is
[refactor_name_mapping.json](refactor_name_mapping.json).

## Previous file → current feature file

- `api.py` → [api/api_application.py](../src/whatsapp_agent_premium/api/api_application.py), [api/request_models.py](../src/whatsapp_agent_premium/api/request_models.py), [api/service_error_responses.py](../src/whatsapp_agent_premium/api/service_error_responses.py), [api/tenant_authentication.py](../src/whatsapp_agent_premium/api/tenant_authentication.py), [api/verified_webhook_request_reader.py](../src/whatsapp_agent_premium/api/verified_webhook_request_reader.py).
- `campaigns.py` → [campaigns/campaign_approval_and_dispatch.py](../src/whatsapp_agent_premium/campaigns/campaign_approval_and_dispatch.py).
- `cli.py` → [command_line_interface.py](../src/whatsapp_agent_premium/command_line_interface.py).
- `config.py` → [application/environment_credentials.py](../src/whatsapp_agent_premium/application/environment_credentials.py), [application/execution_route_validation.py](../src/whatsapp_agent_premium/application/execution_route_validation.py), [application/settings_models.py](../src/whatsapp_agent_premium/application/settings_models.py).
- `demo.py` → [demo/offline_demo_runner.py](../src/whatsapp_agent_premium/demo/offline_demo_runner.py), [demo/synthetic_client_data.py](../src/whatsapp_agent_premium/demo/synthetic_client_data.py).
- `domain.py` → [data_models/collected_client_data.py](../src/whatsapp_agent_premium/data_models/collected_client_data.py), [data_models/commerce_records.py](../src/whatsapp_agent_premium/data_models/commerce_records.py), [data_models/conversation_records.py](../src/whatsapp_agent_premium/data_models/conversation_records.py), [data_models/integration_options.py](../src/whatsapp_agent_premium/data_models/integration_options.py), [data_models/marketing_campaign_records.py](../src/whatsapp_agent_premium/data_models/marketing_campaign_records.py), [data_models/performance_report_records.py](../src/whatsapp_agent_premium/data_models/performance_report_records.py), [data_models/time_windows.py](../src/whatsapp_agent_premium/data_models/time_windows.py), [data_models/validated_model_base.py](../src/whatsapp_agent_premium/data_models/validated_model_base.py).
- `errors.py` → [data_models/application_exceptions.py](../src/whatsapp_agent_premium/data_models/application_exceptions.py).
- `events.py` → [messaging/event_ingestion_and_receipts.py](../src/whatsapp_agent_premium/messaging/event_ingestion_and_receipts.py).
- `experiments.py` → [campaigns/experiment_approval_and_outcomes.py](../src/whatsapp_agent_premium/campaigns/experiment_approval_and_outcomes.py).
- `factories.py` → [application/application_factory.py](../src/whatsapp_agent_premium/application/application_factory.py).
- `graph.py` → [reporting/scheduled_performance_review.py](../src/whatsapp_agent_premium/reporting/scheduled_performance_review.py).
- `intelligence/ai_assistants.py` → [customer_assistance/openai_product_recommendations.py](../src/whatsapp_agent_premium/customer_assistance/openai_product_recommendations.py), [customer_assistance/openai_sales_lead_qualification.py](../src/whatsapp_agent_premium/customer_assistance/openai_sales_lead_qualification.py), [customer_assistance/openai_structured_client.py](../src/whatsapp_agent_premium/customer_assistance/openai_structured_client.py).
- `intelligence/analytics.py` → [reporting/performance_metric_calculations.py](../src/whatsapp_agent_premium/reporting/performance_metric_calculations.py).
- `intelligence/assistants.py` → [customer_assistance/catalog_product_recommendations.py](../src/whatsapp_agent_premium/customer_assistance/catalog_product_recommendations.py), [customer_assistance/cross_channel_recommendations.py](../src/whatsapp_agent_premium/customer_assistance/cross_channel_recommendations.py), [customer_assistance/customer_support_triage.py](../src/whatsapp_agent_premium/customer_assistance/customer_support_triage.py), [customer_assistance/sales_lead_qualification.py](../src/whatsapp_agent_premium/customer_assistance/sales_lead_qualification.py).
- `intelligence/experiments.py` → [campaigns/experiment_assignment_and_statistics.py](../src/whatsapp_agent_premium/campaigns/experiment_assignment_and_statistics.py).
- `intelligence/journeys.py` → [campaigns/customer_journey_planning.py](../src/whatsapp_agent_premium/campaigns/customer_journey_planning.py).
- `intelligence/reasoning.py` → [reporting/offline_performance_review.py](../src/whatsapp_agent_premium/reporting/offline_performance_review.py), [reporting/openai_performance_review.py](../src/whatsapp_agent_premium/reporting/openai_performance_review.py).
- `messaging/policy.py` → [messaging/send_permission_checks.py](../src/whatsapp_agent_premium/messaging/send_permission_checks.py).
- `messaging/providers.py` → [messaging/meta_cloud_message_delivery.py](../src/whatsapp_agent_premium/messaging/meta_cloud_message_delivery.py), [messaging/offline_message_delivery.py](../src/whatsapp_agent_premium/messaging/offline_message_delivery.py).
- `messaging/templates.py` → [messaging/marketing_template_drafting.py](../src/whatsapp_agent_premium/messaging/marketing_template_drafting.py).
- `messaging/webhooks.py` → [messaging/meta_webhook_event_parsing.py](../src/whatsapp_agent_premium/messaging/meta_webhook_event_parsing.py), [messaging/webhook_signature_verification.py](../src/whatsapp_agent_premium/messaging/webhook_signature_verification.py).
- `ports.py` → [data_models/service_interfaces.py](../src/whatsapp_agent_premium/data_models/service_interfaces.py).
- `privacy.py` → [privacy/customer_data_protection.py](../src/whatsapp_agent_premium/privacy/customer_data_protection.py).
- `reporting.py` → [reporting/crm_webhook_delivery.py](../src/whatsapp_agent_premium/reporting/crm_webhook_delivery.py), [reporting/report_document_rendering.py](../src/whatsapp_agent_premium/reporting/report_document_rendering.py), [reporting/report_file_publishing.py](../src/whatsapp_agent_premium/reporting/report_file_publishing.py).
- `repository.py` → [persistence/sqlite_tenant_repository.py](../src/whatsapp_agent_premium/persistence/sqlite_tenant_repository.py), [persistence/supabase_postgres_repository.py](../src/whatsapp_agent_premium/persistence/supabase_postgres_repository.py), [persistence/tenant_repository_contract.py](../src/whatsapp_agent_premium/persistence/tenant_repository_contract.py), [persistence/transactional_sql_repository.py](../src/whatsapp_agent_premium/persistence/transactional_sql_repository.py).
- `scheduling.py` → [scheduling/reporting_periods.py](../src/whatsapp_agent_premium/scheduling/reporting_periods.py).
- `services.py` → [application/client_automation_service.py](../src/whatsapp_agent_premium/application/client_automation_service.py).
- `sources/__init__.py` → [application/environment_credentials.py](../src/whatsapp_agent_premium/application/environment_credentials.py), [application/settings_models.py](../src/whatsapp_agent_premium/application/settings_models.py), [data_models/application_exceptions.py](../src/whatsapp_agent_premium/data_models/application_exceptions.py), [data_models/service_interfaces.py](../src/whatsapp_agent_premium/data_models/service_interfaces.py), [data_sources/combined_client_data_sources.py](../src/whatsapp_agent_premium/data_sources/combined_client_data_sources.py), [data_sources/https_feed_data_source.py](../src/whatsapp_agent_premium/data_sources/https_feed_data_source.py), [data_sources/json_file_data_source.py](../src/whatsapp_agent_premium/data_sources/json_file_data_source.py), [data_sources/plugin_conversation_exports.py](../src/whatsapp_agent_premium/data_sources/plugin_conversation_exports.py), [data_sources/shopify_commerce_data_source.py](../src/whatsapp_agent_premium/data_sources/shopify_commerce_data_source.py), [data_sources/source_factory.py](../src/whatsapp_agent_premium/data_sources/source_factory.py).
- `sources/common.py` → [data_sources/authenticated_http_reads.py](../src/whatsapp_agent_premium/data_sources/authenticated_http_reads.py), [data_sources/collected_data_merging.py](../src/whatsapp_agent_premium/data_sources/collected_data_merging.py), [data_sources/collected_data_validation.py](../src/whatsapp_agent_premium/data_sources/collected_data_validation.py), [data_sources/combined_client_data_sources.py](../src/whatsapp_agent_premium/data_sources/combined_client_data_sources.py).
- `sources/plugin.py` → [data_sources/plugin_conversation_exports.py](../src/whatsapp_agent_premium/data_sources/plugin_conversation_exports.py).
- `sources/shopify.py` → [data_sources/shopify_commerce_data_source.py](../src/whatsapp_agent_premium/data_sources/shopify_commerce_data_source.py).
- `sources/snapshot.py` → [data_sources/https_feed_data_source.py](../src/whatsapp_agent_premium/data_sources/https_feed_data_source.py), [data_sources/json_file_data_source.py](../src/whatsapp_agent_premium/data_sources/json_file_data_source.py).
- `telemetry.py` → [observability/audit_logging_and_tracing.py](../src/whatsapp_agent_premium/observability/audit_logging_and_tracing.py).

## Main class and method changes

| Previous name | Descriptive name |
|---|---|
| `ApplicationFactory.build()` | `ClientAutomationApplicationFactory.build_client_automation_service()` |
| `CampaignService.draft()` | `CampaignApprovalAndDispatchService.create_campaign_draft()` |
| `CampaignService.approve()` | `CampaignApprovalAndDispatchService.approve_reviewed_campaign()` |
| `CampaignService.dispatch()` | `CampaignApprovalAndDispatchService.dispatch_due_approved_campaign_messages()` |
| `PremiumReviewGraph.run()` | `ScheduledPerformanceReviewWorkflow.run_scheduled_performance_review()` |
| `AnalyticsService.analyze()` | `WhatsAppPerformanceMetricsCalculator.calculate_performance_metrics()` |
| `SnapshotService.collect()` | `CustomerDataCollectionAndPrivacyService.collect_client_data()` |
| `SqliteRepository.get()` | `SqliteTenantRecordRepository.get_required_tenant_record()` |
| `SqliteRepository.maybe_get()` | `SqliteTenantRecordRepository.get_optional_tenant_record()` |
| `CredentialService.get()` | `EnvironmentCredentialReader.get_environment_secret()` |
| `MetaCloudProvider.send()` | `MetaCloudWhatsAppDeliveryClient.submit_whatsapp_message()` |
| `PolicyGateway.evaluate()` | `WhatsAppSendPermissionChecker.check_marketing_message_permission()` |
| `OpenAIShoppingAssistant.answer()` | `OpenAIProductRecommendationService.recommend_catalog_products()` |
| `ReportPublisher.publish()` | `PerformanceReportFilePublisher.publish_performance_report_files()` |
| `create_app()` | `create_whatsapp_premium_api()` |

## Command and evaluation entry points

- The installed command remains `whatsapp-premium`.
- Its Python entry point is `command_line_interface.start_whatsapp_premium_command_line()`.
- `python -m whatsapp_agent_premium` reaches the same entry point.
- Offline evaluations now run with `python evals/run_offline_agent_evaluations.py`.
- Existing source JSON, database files and report files remain readable.

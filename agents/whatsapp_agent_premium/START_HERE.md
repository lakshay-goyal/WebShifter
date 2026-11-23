# Start here: understand the project without knowing how it was built

This project does three main jobs: **read the client's data**, **explain how the
WhatsApp service is performing**, and **send campaigns that an operator approved**.

The original deterministic chatbot still handles its installed support flow.
This premium service adds recurring measurement and managed improvements around it.

## The few words you need first

| Word in the code | Meaning |
|---|---|
| Client / tenant | One customer business, with its own settings and isolated records |
| Data source | A class that reads store or conversation records |
| CollectedClientData | One collection of customer, product, order and conversation evidence |
| Service | A class responsible for a particular business operation |
| Factory | A class that chooses and constructs the required implementation |
| Repository | The class responsible for saving and reading database records |
| Outbox | The saved queue of approved messages waiting for submission |
| Workflow / graph | The ordered steps that collect, calculate, review and save a report |
| Dry run | A simulation that does not send a real message |
| Consent | Evidence that a contact permitted WhatsApp marketing; it is separate from identity |

## Read these files in order

You do not need to read every file to understand the project.

1. [Client operations](src/whatsapp_agent_premium/application/client_automation_service.py):
   `ClientWhatsAppAutomationService` shows what the application can do for a client.
   Read its public method names first. For example,
   `generate_client_performance_report()` runs reporting, while
   `send_requested_service_reply()` handles an explicitly requested reply.
2. [Object construction](src/whatsapp_agent_premium/application/application_factory.py):
   `ClientAutomationApplicationFactory.build_client_automation_service()` connects
   the selected data sources, database, messaging provider and reporting workflow.
3. [Report workflow](src/whatsapp_agent_premium/reporting/scheduled_performance_review.py):
   `ScheduledPerformanceReviewWorkflow.run_scheduled_performance_review()` reads
   evidence, calculates metrics, generates a review and saves the report.
4. [Campaign lifecycle](src/whatsapp_agent_premium/campaigns/campaign_approval_and_dispatch.py):
   follow `create_campaign_draft()` → `approve_reviewed_campaign()` →
   `dispatch_due_approved_campaign_messages()`.
5. [Permission checks](src/whatsapp_agent_premium/messaging/send_permission_checks.py):
   `WhatsAppSendPermissionChecker.check_marketing_message_permission()` explains
   what must be true before a campaign message is eligible.

## Find a feature without searching the whole project

| What you are looking for | File and class |
|---|---|
| What can run for one client? | [Client operations](src/whatsapp_agent_premium/application/client_automation_service.py) — `ClientWhatsAppAutomationService` |
| Which settings does a client need? | [Settings](src/whatsapp_agent_premium/application/settings_models.py) — `ClientTenantSettings` |
| Where are real secrets read? | [Environment credentials](src/whatsapp_agent_premium/application/environment_credentials.py) — `EnvironmentCredentialReader` |
| How does Shopify data enter? | [Shopify source](src/whatsapp_agent_premium/data_sources/shopify_commerce_data_source.py) — `ShopifyCommerceDataSource` |
| How are existing plugin exports read? | [Plugin exports](src/whatsapp_agent_premium/data_sources/plugin_conversation_exports.py) — `PluginConversationExportDataSource` |
| How are delivery/read/conversion rates calculated? | [Metrics](src/whatsapp_agent_premium/reporting/performance_metric_calculations.py) — `WhatsAppPerformanceMetricsCalculator` |
| Where is the OpenAI report prompt? | [OpenAI review](src/whatsapp_agent_premium/reporting/openai_performance_review.py) — `OpenAIPerformanceReviewGenerator` |
| Where are product recommendations grounded? | [Catalog recommendations](src/whatsapp_agent_premium/customer_assistance/catalog_product_recommendations.py) and [OpenAI selection](src/whatsapp_agent_premium/customer_assistance/openai_product_recommendations.py) |
| Where are recovery/win-back ideas proposed? | [Journey planning](src/whatsapp_agent_premium/campaigns/customer_journey_planning.py) — `CustomerJourneyCampaignPlanner` |
| What stops an unauthorized send? | [Send permissions](src/whatsapp_agent_premium/messaging/send_permission_checks.py) — `WhatsAppSendPermissionChecker` |
| Which class actually calls Meta? | [Meta delivery](src/whatsapp_agent_premium/messaging/meta_cloud_message_delivery.py) — `MetaCloudWhatsAppDeliveryClient` |
| Where are STOP and delivery callbacks processed? | [Event ingestion](src/whatsapp_agent_premium/messaging/event_ingestion_and_receipts.py) — `StoreAndWhatsAppEventIngestionService` |
| How are client records erased? | [Privacy](src/whatsapp_agent_premium/privacy/customer_data_protection.py) — `CustomerDataCollectionAndPrivacyService` |
| How do SQLite/Supabase differ? | [SQLite](src/whatsapp_agent_premium/persistence/sqlite_tenant_repository.py) and [Supabase](src/whatsapp_agent_premium/persistence/supabase_postgres_repository.py) |
| Which HTTP endpoint handles a feature? | [API route groups](src/whatsapp_agent_premium/api/routes/) |
| What does a scheduled terminal command call? | [Command interface](src/whatsapp_agent_premium/command_line_interface.py) — `WhatsAppPremiumCommandLine` |

## Follow one example through the code

For a weekly report:

```text
whatsapp-premium review --cadence weekly
  → WhatsAppPremiumCommandLine.execute_requested_command()
  → ClientAutomationApplicationFactory.build_client_automation_service()
  → ClientWhatsAppAutomationService.generate_client_performance_report()
  → ScheduledPerformanceReviewWorkflow.run_scheduled_performance_review()
  → the configured source's collect_client_data()
  → WhatsAppPerformanceMetricsCalculator.calculate_performance_metrics()
  → the selected reviewer's generate_performance_review()
  → PerformanceReportFilePublisher.publish_performance_report_files()
```

The HTTP review endpoint reaches the same client service. That is why the business
logic is not duplicated between terminal commands and the API.

## Where to go next

- [Code map](docs/CODE_MAP.md): every source file, its responsibility and its public entry points.
- [Naming rules](docs/NAMING_CONVENTIONS.md): how to name new files, classes and methods consistently.
- [Add a feature](docs/ADDING_A_FEATURE.md): where to add code and how to connect it.
- [Renaming guide](docs/RENAMED_CODE_GUIDE.md): find files/classes from the previous layout.
- [Operating guide](docs/OPERATIONS.md): credentials, scheduling and external activation.

## Connect the store plugins

Read [both-boilerplate integration setup](integrations/boilerplates/README.md) for the optional Shopify/WordPress dashboards, evidence feeds, server credentials and scheduler ownership.

# Start with the capability you need

| Question | File/class |
|---|---|
| What records can I import? | `domain_models/marketing_evidence_models.py`: `MerchantMarketingSnapshot`, `ProductCatalogRecord`, daily metrics and attributed order records |
| Which settings turn on an adapter? | `domain_models/growth_configuration_models.py`: `PinterestGrowthConfiguration` |
| What exactly did the operator approve? | `domain_models/pin_publication_models.py`: `PinContentDraft`, `SelectedPinApproval`, `PublishingJobRecord` |
| How do I add a store/research source? | `service_contracts/marketing_service_ports.py`: `MerchantSnapshotSource`; `infrastructure_adapters/json_merchant_snapshot_source.py` |
| Where is the live account reporting adapter? | `infrastructure_adapters/pinterest_api_reporting_snapshot_source.py`: `PinterestApiReportingSnapshotSource` |
| Why is this product blocked? | `feature_services/catalog_quality_validation_service.py`: `inspect_product_quality` |
| Where are metric denominators/deduplication? | `feature_services/pinterest_performance_metrics_calculator.py`: `calculate_period_metrics` |
| Which products/themes/boards are prioritized? | `feature_services/pinterest_content_planning_service.py`: `plan_board_and_seasonal_calendar`, `create_verified_product_pin_drafts` |
| Where is the editable vertical template? | `feature_services/editable_pin_template_rendering_service.py`: `render_branded_vertical_template` |
| What validates image and destination facts? | `feature_services/pin_content_quality_validation_service.py`: `validate_pin_against_verified_product` |
| Why recommend a landing-page investigation? | `feature_services/pinterest_landing_page_opportunity_service.py`: `identify_landing_page_review_opportunities` |
| How do per-Pin approval and due publication work? | `feature_services/selected_pin_approval_service.py`, `approved_pin_publishing_service.py` |
| Where does SQL belong? | `infrastructure_adapters/sqlite_marketing_record_repository.py` |
| Where are external publication calls? | `infrastructure_adapters/pinterest_api_v5_pin_publisher.py` |
| Where are model prompt and structured schema? | `infrastructure_adapters/openrouter_growth_recommendation_provider.py` |
| Where is the runtime flow? | `workflow_graphs/pinterest_growth_review_workflow.py` |
| How are dependencies constructed? | `application_factories/pinterest_growth_application_factory.py` |
| How do I add a new report capability without editing the graph? | `GrowthReviewFeature` in `service_contracts/marketing_service_ports.py`, `factory.review_features`, and `docs/EXTENDING_THE_AGENT.md` |
| Where do experiment/paid-growth boundaries live? | `feature_services/creative_experiment_review_service.py`, `paid_growth_readiness_planning_service.py` |
| How do files get exported? | `infrastructure_adapters/portable_growth_report_writer.py` |
| Which commands can an operator run? | `command_line/pinterest_growth_command_line.py` |

Keep feature logic out of CLI commands and HTTP adapters. Start by reading
`ARCHITECTURE.md`, then one relevant feature class and its behavior test rather
than reading a monolithic service module.

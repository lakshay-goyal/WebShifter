# Start with the feature you want to change

| Directory or file | Responsibility |
|---|---|
| `domain_models/merchant_catalog_models.py` | Verified merchant, product, setup evidence and research records |
| `domain_models/pinterest_launch_models.py` | Boards, Pin drafts, deliverables, approvals and outcomes |
| `domain_models/pinterest_configuration_models.py` | Config validation and config-relative paths |
| `ports/pinterest_launch_ports.py` | Small typed contracts for replaceable I/O |
| `feature_services/catalog_quality_validation_service.py` | Age, stock, price, rights, destination/image hosts and image dimensions |
| `feature_services/native_pinterest_setup_checklist_service.py` | Evidence-backed account/catalog/tag/CAPI/claim/handoff tasks |
| `feature_services/pinterest_board_and_calendar_planning_service.py` | Current supplied keywords, board SEO and seasonal windows |
| `feature_services/grounded_pin_draft_creation_service.py` | Exact fact-based copy, strategy selection, provenance and UTM links |
| `feature_services/selected_pin_launch_publication_service.py` | Exact selection approvals, due time and current product policy |
| `infrastructure_adapters/openrouter_product_creative_selector.py` | LangChain OpenRouter strategy selection and offline substitute |
| `infrastructure_adapters/json_merchant_catalog_reader.py` | Canonical, Shopify and WooCommerce export normalization |
| `infrastructure_adapters/pinterest_api_v5_pin_publisher.py` | Account/board preflight and one bounded publication request |
| `infrastructure_adapters/sqlite_pin_publication_repository.py` | Immutable tenant-qualified approval and submission state |
| `infrastructure_adapters/editable_svg_pin_template_renderer.py` | Editable 2:3 template using merchant-owned photography |
| `infrastructure_adapters/portable_pinterest_handoff_writer.py` | Portable JSON/CSV/SVG/Markdown merchant handoff |
| `workflow_graphs/pinterest_commerce_launch_workflow.py` | LangGraph collect → prepare → export coordination |
| `application_factories/pinterest_launch_application_factory.py` | Construction, dependency injection and provider/feature registration |
| `entrypoints/pinterest_launch_cli.py` | Argument parsing and output only |
| `feature_services/pin_copy_template_catalog.py` | Per-locale copy templates shared by drafting and final validation |
| `feature_services/rate_limit_retry_policy.py` | Retry-After parsing and bounded exponential backoff with jitter |
| `feature_services/due_pin_scheduler_service.py` | Publish approved due Pins, expire lapsed approvals, opt-in auto-withdraw |
| `feature_services/product_change_reconciliation_service.py` | Product/stock events: stale drafts, queued live-Pin update/withdraw |
| `feature_services/pin_analytics_collection_service.py` | Nightly `/v5/pins/{id}/analytics` pull for published Pins |
| `infrastructure_adapters/pinterest_oauth_token_provider.py` | Encrypted per-tenant OAuth tokens, refresh, token health |
| `infrastructure_adapters/pillow_pin_creative_renderer.py` | Deterministic 1000x1500 creatives from the merchant photo |
| `infrastructure_adapters/sqlite_pin_analytics_repository.py` | Daily Pin metrics and the telemetry event feed |
| `entrypoints/pinterest_due_pin_scheduler_loop.py` | `python -m pinterest_agent.scheduler` loop / `--once` |
| `observability/structured_json_logging.py` | JSON log formatter for API, scheduler and uvicorn |
| `http_service/` | Authenticated plugin bridge, tenant service, idempotency and event inbox |

All paths above are relative to `src/pinterest_agent/`. For a new provider start
at its port, implement the contract in an adapter and register its constructor in
the factory. For a new setup capability implement `LaunchFeature`; see
[EXTENDING_THE_AGENT.md](EXTENDING_THE_AGENT.md). Do not add provider switches to
workflow nodes or instantiate concrete HTTP/database/model clients in business classes.

# Naming conventions for understandable code

A reader should be able to locate a feature and predict its main effect from its
file, class and method names. Prefer a longer accurate name over a short ambiguous
one. Keep the words familiar and consistent across the project.

## Files describe the capability

Use `snake_case.py`, grouped under the relevant feature folder.

| Avoid | Prefer | Why |
|---|---|---|
| `services.py` | `application/client_automation_service.py` | States whose operations the service coordinates |
| `graph.py` | `reporting/scheduled_performance_review.py` | States what the workflow produces |
| `providers.py` | `messaging/meta_cloud_message_delivery.py` | Names the external service and action |
| `common.py` | `data_sources/collected_data_merging.py` | Names the actual responsibility |
| `domain.py` | `data_models/commerce_records.py` | States which records are defined |

Do not create generic `utils.py`, `helpers.py` or `manager.py` files. Place a small
helper beside the feature that uses it. Split a file when it contains unrelated
responsibilities, rather than splitting every small function into its own module.

## Classes describe the responsibility

Use `PascalCase`, with a role suffix where it adds meaning:

- `…Service` coordinates a business capability, such as `CampaignApprovalAndDispatchService`.
- `…Factory` constructs a selected implementation, such as `ClientDataSourceFactory`.
- `…Repository` reads and writes records, such as `SqliteTenantRecordRepository`.
- `…Validator` checks a particular contract or rule.
- `…Calculator` computes deterministic results, such as `WhatsAppPerformanceMetricsCalculator`.
- `…Generator` produces a review or proposal.
- `…DataSource` reads an external source into canonical records.
- `…DeliveryClient` communicates with a configured sending or report-delivery service.
- `…Request` describes validated HTTP input; it does not perform the action.

Data classes name the thing itself: `CustomerContact`, `CatalogProduct`,
`OutboundMarketingCampaign` and `ClientPerformanceReport`.

## Methods start with an action and name the subject

Use `snake_case`. Include the object, scope or important condition when it changes
what the caller should expect.

| Before | After |
|---|---|
| `build()` | `build_client_automation_service()` |
| `collect()` | `collect_client_data()` |
| `analyze()` | `calculate_performance_metrics()` |
| `draft()` | `create_campaign_draft()` |
| `approve()` | `approve_reviewed_campaign()` |
| `dispatch()` | `dispatch_due_approved_campaign_messages()` |
| `get()` on a repository | `get_required_tenant_record()` |
| `maybe_get()` | `get_optional_tenant_record()` |
| `get()` for a credential | `get_environment_secret()` |
| `run()` on the review graph | `run_scheduled_performance_review()` |

Useful distinctions:

- `get_required_…` raises an error if absent; `get_optional_…` returns `None`.
- `is_…` and `has_…` answer a yes/no question.
- `validate_…` rejects invalid input. `check_…_permission()` returns an explicit decision.
- `propose_…` returns ideas; it does not approve or execute them.
- `approve_…` records a real operator approval; it never simulates one.
- `submit_…` means submission to a provider; the result distinguishes acceptance, rejection and uncertainty.
- `render_…` returns document text; `publish_…_files()` writes it to disk.
- `ingest_verified_…` expects signature verification to have happened at the API boundary.

Private helpers start with `_` and still describe their job, for example
`_calculate_campaign_approval_fingerprint()` and `_find_verified_contact_for_store_customer()`.

## Preserve meaningful standard names

Keep Python/framework names such as `__init__`, `model_validate()`, `dict.get()`
and FastAPI's `get()`/`post()`. They are not business operations invented here.
Explain unfamiliar domain terms in START_HERE.md and docstrings rather than
creating inconsistent synonyms in each module.

Existing CLI command words, HTTP URLs, JSON field names and stored-record keys are
kept stable for compatibility. Descriptive Python names do not require changing
the data contract used by client applications.

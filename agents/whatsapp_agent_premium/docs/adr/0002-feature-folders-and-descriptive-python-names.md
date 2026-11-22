# ADR 0002: Feature folders and descriptive Python names

Accepted for the owner's request to make the code understandable without prior
knowledge of the project or its architecture.

## Problem

The original layout kept unrelated responsibilities together in files such as
`api.py`, `domain.py`, `services.py`, `repository.py` and `intelligence/assistants.py`.
Names such as `run`, `create`, `get`, `review` and `dispatch` required the reader
to open the implementation before knowing the operation's purpose.

## Decision

Group code by actual capability: application construction, APIs, campaigns,
customer assistance, models, data sources, messaging, reporting, persistence,
privacy, observability, scheduling and the offline example.

Split unrelated classes into concrete feature files. Keep cohesive groups together:
for example, campaign approvals and dispatch share a service, and database
reservation behavior stays with the transactional repository.

Use responsibility-based class names and action-plus-subject method names. Examples:
`CampaignApprovalAndDispatchService.dispatch_due_approved_campaign_messages()` and
`ClientAutomationApplicationFactory.build_client_automation_service()`.
Add responsibility/behavior docstrings and a beginner entry guide, complete code
map, per-folder guides and renaming index. Tests use matching feature folders.

## Compatibility

CLI command words, HTTP routes, input/output field names, enum values, provider
payloads and saved record formats remain stable. All 31 HTTP operations are
compared with the pre-refactor contract, excluding descriptive OpenAPI metadata.
Python import paths and symbols intentionally change; external Python consumers
must use the migration guide. Do not create a second implementation under old names.

## Alternatives and consequences

Only adding a directory tree to the README would leave ambiguous code names.
Moving every tiny function into a separate class/file would fragment the business
flow. The chosen structure splits responsibilities while retaining cohesive methods.

There are more small, named files, with feature-level browsing guides to explain
the relationships. Factories and injected interfaces retain their original roles;
this refactor does not introduce a new framework, database schema or live action.

Run the existing behavior/security tests, offline agent evaluations, package build,
API contract comparison and offline CLI example before delivering the refactor.

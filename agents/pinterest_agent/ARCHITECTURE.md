# Architecture principles established before implementation

This is an independent Python setup-and-handoff repository. The premium agent is
a separate repository; neither requires a sibling checkout at runtime. Existing
email/WhatsApp agents, website boilerplates and plugins are outside the write scope.

## SOLID and extension rules

1. Single responsibility: each business capability has a named service class in
   a descriptive module. Domain records validate facts; adapters handle I/O;
   workflow classes coordinate injected services. CLI commands only parse input.
2. Open/closed: register adapter/feature constructors through an explicit factory
   registry. Adding a provider or setup feature must not require platform branches
   in LangGraph nodes or modification of unrelated business services.
3. Liskov substitution: offline and live implementations obey the same typed
   contracts. A dry run never claims a real account change or successful publish.
4. Interface segregation: small Protocol ports for catalog reading, research,
   content composition, artifact writing and publication. Avoid a universal agent
   interface or a large base class.
5. Dependency inversion: application services depend on ports, never instantiate
   HTTP/model/database clients. The composition factory owns construction.

Use Python 3.11+, Pydantic, OpenRouter through LangChain and real LangGraph
StateGraph orchestration. Offline mode is a deterministic adapter for reproducible
development; live intelligence uses configurable OpenRouter models, structured
validated output, bounded prompts, timeout and retries. Never fabricate catalog,
eligibility, trends, attribution or account installation evidence.

## Naming and navigation

Use capability folders and filenames such as `catalog_quality_validation_service.py`,
`openrouter_pin_copy_composer.py`, `pinterest_launch_workflow.py` and
`pinterest_application_factory.py`. Name public methods with a verb and object.
Prefer small cohesive classes and explicit records over generic `utils.py`,
`manager.py`, `helpers.py`, giant `services.py` or needless one-line wrappers.
Document the folder map and a complete extension example with registration.

## Setup contract

Normalize merchant catalog and supplied evidence; validate products; prepare
profile/claim/native integration/tracking instructions; research keyword and
seasonal opportunities; plan boards; create editable branded vertical templates
and fact-grounded Pin drafts; review quality; export a baseline and handoff bundle.
Account ownership, app installation, website claiming and tracking installation
are operator tasks represented with honest pending/verified evidence. Do not
create plugins or change a merchant storefront. No ongoing agency infrastructure
is required for the exported deliverables or native synchronization.

Publishing is a separate explicitly invoked operation on individually selected,
immutable approved drafts. Preserve content, image, board, destination, schedule,
tenant and mode in approval identity. Default to offline/dry run, never bulk
approve on behalf of a user. Current product/stock checks gate external writes.
Ambiguous submissions must be held for reconciliation rather than blindly retried.

## Verification

Use isolated fixture data and fake external boundaries. Test complete offline
workflows, model grounding/validation, invalid/missing catalog evidence, factory
extensions, approval tampering, tenant isolation, duplicate submissions and API
failures as applicable. Never call paid models or publish to Pinterest in tests.

## Explicit follow-up integration scope — 2026-11-22

The owner subsequently authorized normal and premium plugins in both boilerplates. The HTTP adapter and authenticated source ports extend these principles; the original scope exclusions above describe the initial build. Read docs/BOILERPLATE_HTTP_INTEGRATION.md for current integration boundaries.

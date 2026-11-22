# One-time launch versus premium operation

The sibling `Pinterest Agent` repository prepares the initial launch and portable
handoff. This independent repository handles recurring research, creative plans,
approved scheduled publication, catalog checks and evidence-based growth reviews.
Each repository has its own package, configuration, tests and dependency lock;
neither requires the other checkout to run.

| Workflow | One-time tool | Premium service |
|---|---|---|
| Account, claim, native connection and tracking | Setup instructions and verification evidence | Repeated readiness review |
| Catalog | Initial data quality report | Repeated quality, stock and freshness checks |
| Keywords, boards and seasonality | Initial research and calendar | Recurring product/theme/board planning |
| Creative | Branded editable templates and launch drafts | Fresh original draft variations |
| Publication | Individually approved launch batch | Individually approved scheduled jobs |
| Metrics | Supplied-evidence baseline | Daily checks, weekly/monthly reports |
| Optimization | Handoff recommendations | Recurring findings and experiment assessment |
| Ads | Optional readiness proposal | Optional plan/budget recommendation; no implicit spend |

A local successful run proves only that the supplied evidence completed the local
workflow. It does not prove live account eligibility, native integration health,
tracking installation, additional traffic or increased revenue. Export timestamps
and coverage must truthfully describe the observation source.

## Read the architecture in business terms

Domain models are validated records. Ports define small dependency contracts.
Adapters implement those contracts for files, models, APIs and databases.
Feature services implement one business capability. Factories register and wire
concrete implementations. Workflow graphs coordinate services in explicit steps.
CLI commands invoke those workflows; they are not where business logic belongs.

Draft content has no publication permission. An approval binds a selected exact
version to its tenant, account, board, media, destination and schedule. Dry runs
only preview. A provider receipt records acceptance separately from observed
commercial outcomes. An uncertain submission may already have reached Pinterest
and must be reconciled before any new attempt is considered.

Repeated source reads do not establish new observations. Attributed store orders
are separate from Pinterest-reported conversions, and neither proves incremental
lift. Null coverage means unknown; it does not mean zero.

Separate repositories intentionally duplicate a small foundation to support
standalone installation. A future shared package should be versioned and tested;
do not replace duplication with imports or symlinks to a sibling checkout.

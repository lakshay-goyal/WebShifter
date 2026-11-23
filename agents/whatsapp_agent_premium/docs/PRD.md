# WhatsApp Commerce Automation — Premium learning project

## Objective
Operate a separate multi-tenant Python service that measures existing WhatsApp
automation daily, produces weekly and monthly improvement reports, and supports
reviewed outbound marketing beyond the existing deterministic chatbot.

## Architecture decisions
Python, FastAPI, OpenAI via LangChain, LangGraph orchestration, class-based SOLID
services, constructor injection, registry factories, explicit errors and repository
adapters. Supabase Postgres is the hosted backend; SQLite supports isolated local
development. Tests and independent AI evaluation cases precede implementations.

Execution route, delivery provider and commerce platform are independent. Only
MANAGED_RUNTIME + META_CLOUD_API executes here. SHOPIFY_NATIVE and STORE_PLUGIN
are represented but unavailable execution fails explicitly. Shopify native data
is the initial store API. Existing WordPress/plugin normalized exports can be
consumed without adding PHP, installing plugins or changing any existing site.

## Primary flows
1. Tenant config references server environment credentials. Authenticated APIs
   expose connection metadata/readiness, never raw tokens.
2. Read commerce records, opted-in contact records, interactions, choice paths,
   delivery receipts, costs and campaign outcomes through read-only adapters.
3. Daily deterministic checks identify failed sends, missing data, unanswered
   inquiries, fatigue, opt-outs, stock and budget concerns.
4. Weekly/monthly LangGraph reviews calculate metrics, use bounded aggregate
   OpenAI interpretation when selected, persist reports and propose measurable
   improvements. AI never changes production code, policy or approval records.
5. Create immutable reviewed campaign drafts with audience/template parameters;
   explicit operator approval creates a scheduled durable outbox. Recheck
   eligibility, template approval, consent, suppression, stock, purchase
   cancellation, quiet hours, country, account, caps and reserved budget at send.
6. Verify raw provider webhook signatures, deduplicate events, preserve status
   precedence and stop further marketing after opt-out. Unknown send outcomes
   require reconciliation. Provider submission does not prove delivery/read.
7. Grounded shopping/lead/support services return reviewable responses with human
   escalation. The existing store bot remains its own runtime; optional service
   replies use an explicit managed endpoint and current 24-hour window checks.
8. Experiment proposals use stable tenant-scoped groups and no-message holdouts.
   Decisions require sample sufficiency and operator approval. No fabricated uplift.

## Functional scope and evidence
See REQUIREMENTS.md for every conversation capability, concrete implementation
and external boundaries. Website widgets, QR installations, paid ads, provider
template submission, WhatsApp Flows publishing and native channel posting are
separate integrations; planning support does not imply live publishing.

## Acceptance
An offline demo must run without credentials. Tests cover collection failures,
tenant access, consent, stale approvals, concurrent reservations, duplicate jobs,
webhook authenticity, STOP, unsupported routes, grounded recommendations,
attribution uncertainty, reports and complete CLI/API flows. External acceptance
requires client credentials, existing data feeds, template approval, deployed
HTTPS endpoints and a real scheduled environment, none created during coding.

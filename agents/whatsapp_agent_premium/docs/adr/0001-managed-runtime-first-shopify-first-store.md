# ADR 0001: Managed runtime first, Shopify first store

Accepted 22 November 2026, based on Q1–Q8 in the supplied conversation.

Context: the static toolkit authors support workflows. Recurring measurement,
OpenAI inference, durable processing and outbound campaigns need a runtime.
Native messaging cannot be assumed to expose an execution API or full telemetry.

Q1: Run Python FastAPI and workers, sending through Meta Cloud API.
Q2: Use Shopify as the first native commerce API; scopes/access are prerequisites.
Q3: Separate store connection, execution environment and WhatsApp connection.
Q4: Model alternative routes but reject unsupported execution explicitly.
Q5: Route names are MANAGED_RUNTIME, SHOPIFY_NATIVE, STORE_PLUGIN.
Q6: Allowed pairs respectively require META_CLOUD_API, SHOPIFY_MESSAGING,
META_CLOUD_API. Compatibility is necessary but does not establish availability.
Account ownership and conflicting provider connections must be verified.
Q7: No WooCommerce PHP, local WordPress environment or native WooCommerce
workflow implementation before Shopify acceptance. Read-only existing exports
remain valid monitoring inputs under the current request.
Q8: This ADR, PRD, glossary and coverage matrix record the decisions.

Alternatives: reuse only the authoring toolkit (no hosted operations); run each
capability as an always-on LLM (unnecessary cost); implement native/plugin sending
immediately (unverified APIs and conflicts). All are deferred.

Consequences: one active execution route per tenant; multiple configured sources;
source/provider/runtime factories; no implicit fallback; read-only collectors have
no send privileges. Checkout creation does not prove abandonment. Correlate
Shopify checkout tokens and completion evidence; never rely on removed IDs.

Phase gates: contracts/evals -> isolated managed foundation -> Shopify and Meta
live acceptance -> additional adapters/runtimes. Local mock tests are not proof
that Phase 3 external acceptance has passed.

Extension: implement a small port and register its constructor, add contract and
security tests, verify current platform docs, and explicitly activate per tenant.

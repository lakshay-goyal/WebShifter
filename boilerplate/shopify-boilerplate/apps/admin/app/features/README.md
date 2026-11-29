# Admin business features

`routes/` binds framework URLs. These feature folders own the implementations.

A client has exactly one plugin tier (`plugin-dashboard/plugin-tier.ts`). Shared infrastructure and the tier-neutral
`*-engine` folders ship to every client; one-time plugin folders ship only to one-time clients and `*-premium` folders
only to premium clients (`.agents/harness/scaffold.py` `ONE_TIME_ONLY` / `PREMIUM_ONLY`).

| Feature | Owns | Start here |
| --- | --- | --- |
| Plugin dashboard | Shared navigation, plugin library, tier and shop-scoped workspace registration | [Dashboard guide](../../../../docs/plugin-dashboard.md) |
| Marketing history | Email snapshots/events, incoming queries, customer linking, reports, retention and Shopify summaries | [History feature guide](marketing-history/README.md) |
| Email engine | Sender/delivery settings, Resend credentials, signed storefront requests, verified event contract | [Email engine guide](email-engine/README.md) |
| WhatsApp engine | Meta connection, verified webhook, STOP/START, inbox, Cloud API, campaigns, worker (`/app/whatsapp-inbox`) | [WhatsApp engine guide](whatsapp-engine/README.md) |
| Pinterest engine | Connection/API client, workspace, catalog feed, product events, profile-parameterized dashboard | [Pinterest engine guide](pinterest-engine/README.md) |
| Email marketing (one-time) | Native templates/design, sequence compilation, enrollment and delivery queue | [Email feature guide](email-marketing/README.md) |
| WhatsApp support (one-time) | Chatbot flow builder and runtime (`/app/whatsapp`) | [WhatsApp feature guide](whatsapp-support/README.md) |
| Pinterest Agent (one-time) | Launch profile descriptor and operation catalog (`/app/pinterest-agent`) | [Pinterest launch guide](pinterest-agent/README.md) |
| Email Agent Premium | Hosted reports, customer intelligence and reviewed campaigns | [Email Premium guide](email-agent-premium/README.md) |
| WhatsApp Agent Premium | Recurring performance reviews and approved outreach via the Python service | [WhatsApp Premium guide](whatsapp-agent-premium/README.md) |
| Pinterest Agent Premium | Premium profile descriptor, operation catalog and scheduled worker | [Pinterest Premium guide](pinterest-agent-premium/README.md) |

Import direction: shared infrastructure and engines import only each other; one-time and premium plugins import
shared code and engines, never each other. Shared code reaches plugin code only through
`app/lib/optional-plugin-hooks.server.ts` (`one-time-plugin-integration.server.ts` and
`premium-lifecycle-integration.server.ts`, discovered with `import.meta.glob`, so an absent plugin is a no-op).
`tests/plugin-dashboard/tier-boundaries.test.ts` enforces this.

Cross-feature code imports the specific responsibility it needs. Browser editor code stays separate from server-only credentials and persistence. Read [the naming guide](../../../../docs/code-organization-and-naming.md).

# Start here: Shopify boilerplate

This repository is a reusable Shopify store application. Start with the customer-facing or admin feature you want to change, then follow its named implementation.

## Find your destination

| I want to understand or change… | Open this |
| --- | --- |
| The whole repository and naming rules | [Code organization and naming](docs/code-organization-and-naming.md) |
| Customer storefront pages | [Storefront app](apps/storefront/README.md), then `apps/storefront/app/routes/` |
| Plugin navigation, overview and adding workspaces | [Plugin dashboard](docs/plugin-dashboard.md) |
| Client/admin marketing screens | [Admin feature map](apps/admin/app/features/README.md) |
| Plugin tiers: what ships to one-time vs premium clients | [Admin feature map](apps/admin/app/features/README.md) |
| Email sender settings, receipts, storefront events (every tier) | [Email engine](apps/admin/app/features/email-engine/README.md) |
| Email templates and native sequences (one-time) | [Email marketing feature](apps/admin/app/features/email-marketing/README.md) |
| WhatsApp connection, inbox, campaigns, worker (every tier) | [WhatsApp engine](apps/admin/app/features/whatsapp-engine/README.md) |
| WhatsApp chatbot flow builder (one-time) | [WhatsApp support feature](apps/admin/app/features/whatsapp-support/README.md) |
| Pinterest connection, catalog feed, dashboard (every tier) | [Pinterest engine](apps/admin/app/features/pinterest-engine/README.md) |
| Customer email events, queries and reports | [Marketing history feature](apps/admin/app/features/marketing-history/README.md) |
| Provider credentials, callbacks and activation | [Marketing setup and data guide](docs/marketing-history.md) |
| Create a separate client project | [Client delivery workflow](.agents/harness/README.md) |
| Background platform research | [Knowledge vault](shopify-vault/00-Start/Home.md) |


## Premium email management

Use [Email Agent Premium](docs/email-agent-premium.md) for the optional `email_agent_premium` integration: recurring reports, customer intelligence, reviewed campaigns and experiments backed by the hosted Python service.

## The folders in plain language

- `apps/storefront`: the website customers browse. Its routes are the website's pages and authenticated event entry points.
- `apps/admin`: the app clients open inside Shopify admin. `app/routes` binds URLs; `app/features` owns the marketing implementation; `prisma` owns database schema/migrations; `extensions` contains Shopify extension surfaces.
- `apps/mobile`: the Expo storefront app.
- `apps/agent-service`: a local integration shell with a health endpoint; it currently reports `assistantConfigured: false`.
- `packages`: shared commerce rules, design tokens, UI primitives, and AI/UCP helpers. These are shared dependencies, rather than merchant campaign content.
- `scripts`: tools such as validated agent-package exporters and the searchable code map.
- `tests`: automated regression checks and public synthetic fixtures.
- `context`: per-project intake, decisions and generated delivery evidence. Use a separate client repository for private client inputs.
- `docs`: maintained explanations and setup guides. `shopify-vault` adds platform background; its raw snapshots are dated evidence.

## How an authoring agent becomes a working feature

1. The separate email or WhatsApp authoring agent produces a static package of templates, messages and workflow steps. The agent itself is not copied into this app.
2. The exporter and package validator check that the package uses the supported runtime contract. See `scripts/email-automation-export.mjs` and `scripts/whatsapp-automation-export.mjs`.
3. A client imports it through the matching dashboard editor, saves a draft, previews it and publishes a version. The repository classes save these edits in the app database.
4. Verified customer events enroll email sequences. Verified Meta webhooks enter the WhatsApp queue. The worker rechecks consent, workflow version, identity and sending eligibility before provider submission.
5. Email events and WhatsApp interactions are recorded separately from the workflow definition, then queried by the marketing-history screen. Detailed records stay in the app database; configured Shopify customer summaries contain aggregates.

The email and WhatsApp runtimes are deterministic workflows. Adding a new AI tool or arbitrary backend action requires its own implementation. The local `agent-service` shell does not imply a deployed AI assistant.

## Search by what you want to do

```sh
bun run code:map
bun run code:find webhook
bun run code:find consent
bun run code:find email
```

The output gives a source path, its purpose and the class/functions to start reading. Public routes and provider payload/storage names retain their existing contracts. See [setup](docs/marketing-history.md) before enabling real delivery.

WhatsApp Premium adds the optional Python-backed reporting, reviewed outreach and assistance integration. See [setup and activation](docs/whatsapp-agent-premium.md).

## Pinterest agents

[Normal and premium Pinterest plugins](docs/pinterest-agent-integration.md) connect the separate Python repositories through authenticated tenant-bound APIs, native catalog feeds, persisted evidence and exact Pin approvals.

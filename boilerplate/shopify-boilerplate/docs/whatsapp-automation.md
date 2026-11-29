# Client-owned WhatsApp support

Tier split: the connection, verified webhook, STOP/START, inbox, Cloud API sending, approved-template campaigns and
worker are the tier-neutral `apps/admin/app/features/whatsapp-engine/` (inbox and connection at `/app/whatsapp-inbox`).
The chatbot flow builder and runtime (`features/whatsapp-support/`, `/app/whatsapp`) and the runtime profile below
are one-time only.

An optional feature in the embedded Shopify admin app, not a theme plugin or an App Store distribution. Each scaffolded client has their own deployment/database/Meta credentials. Provider charges and hosting remain client operating costs. There are no runtime AI calls.

## Generate and import

Read [the runtime profile](whatsapp-runtime-profile.md) before generating the client's deterministic graph/messages with whatsapp_agent. Complete its factual review; never use fictional example policies for a real client.

The agent exports the runtime bundle itself (`node kit/cli.mjs export --client <id> --target shopify`, or headless `build --client <id> --approvals <signed file>`); it writes `whatsapp-runtime-bundle.json` with a `meta` block. The repository script produces the same bundle without `meta`:

```sh
node scripts/whatsapp-automation-export.mjs /private/path/to/client-package /private/path/to/new-bundle.json
```

The command reads business-profile.json, workflows/chatbot.json, messages/catalogue.json and templates/catalogue.json. It checks structure, rejects symlink inputs and refuses to overwrite an existing output. It does not approve or send anything.

Open **WhatsApp support**, import the bundle, save the draft, inspect/edit/preview, then publish. Editing a draft does not change the live workflow. Download client-edited drafts before regenerating agent output.

## Server setup in each client checkout

1. Apply normal Prisma migrations with `bun run --cwd apps/admin setup`. The migration adds tenant-scoped WhatsAppRecord storage to the client's durable SQLite database.
2. Set server-only variables. The scheduler secret comes from **Agents setup → Scheduler** (`/app/setup`, see [client setup](client-setup.md)); `WHATSAPP_WORKER_SECRET` and `WHATSAPP_SHOP` are optional agency defaults:
   - WHATSAPP_ENCRYPTION_KEY: a newly generated 32-byte random key, base64 encoded. Keep a secure backup; rotating it requires re-entering/re-encrypting credentials.
   - WHATSAPP_WORKER_SECRET (optional default): an independent random bearer secret, at least 24 characters.
   - WHATSAPP_SHOP (optional): binds WHATSAPP_WORKER_SECRET to this client's *.myshopify.com domain.
   - SHOPIFY_APP_URL: the public HTTPS app origin.
3. Replies are processed inline right after the webhook stores an event. Still schedule authenticated POST /api/whatsapp-worker?shop=<shop> at least once per minute with Authorization: Bearer <scheduler secret> (or the WHATSAPP_WORKER_SECRET default) as the fallback: a run handles up to 50 incoming events and 30 queued replies, the idle/expiry sweep (100 conversations per run), then retention work. Size a dedicated worker for higher traffic and monitor failures/cleanup backlog.
4. Keep the existing Shopify app session helpers. Only a verified online store owner can use this feature. The optional order-status lookup needs the `read_orders` scope (declared in `shopify.app.toml`) and protected customer data access for order email/phone; without them, leave order lookup off and order questions go to a person.

## Client dashboard setup

Use a dedicated client-owned Meta app. In WhatsApp support, enter app ID, WhatsApp account ID, registered phone-number ID, API version (initial verified default v27.0), system-user token and app secret. Confirm the history retention period against the client's policy. A WhatsApp phone number/password alone is not an API credential.

Save, verify token/app/number ownership, and subscribe the app to the account. Copy the generated callback URL and verification token into Meta's app configuration and subscribe the messages webhook field. The verification token is shown to the owner; the access token/app secret are never returned by the loader. Verify callback and publish the draft, then activate sending.

Under **Chatbot hours, opt-out and order lookup** the owner sets the business-hours timezone and weekly ranges (or always open), the inactivity timeout, the STOP confirmation text, the re-subscribe (START) keywords, the store name used in messages, and whether customers may check an order by number. These are stored per shop and apply to every published workflow.

Number registration, business/billing setup and eligible migration/coexistence must be completed in Meta. Review [the connection analysis](whatsapp-connection-research.md). The plugin does not send a test message just to verify credentials.

## Operations

The inbox shows customer, bot and human messages, captured queries, statuses and pinned workflow versions. Take over before replying; resume explicitly or resolve when finished. Export/erase a thread through authenticated owner actions. Client browser edits are persisted in the database, not in a checked-in JSON file.

Global pause/disconnect stops all outgoing messages, including human replies. Disconnect removes local credentials; remove the dedicated app's subscription in Meta if retiring the endpoint. Removing the Shopify app clears the local connection; shop-redaction removes this feature's tenant records. WhatsApp-only identities require the merchant's separate privacy workflow because no Shopify customer association is inferred.

A crashed worker's lease expires after 120 seconds; the next caller marks its in-flight sends held and continues. Inspect held sends in Meta before any manual retry; recovery stays available for a lease you know is dead; no blind replay is offered. Expired windows require a new customer message; approved outbound-template sending is not part of this release.

Local verification: `bun test tests/whatsapp-automation`, admin typecheck/build, and shared-editor browser checks. Actual Shopify installation/App Bridge, public callback registration and real Meta delivery remain per-client acceptance steps. See [verification](whatsapp-verification.md).

## Marketing history update — 2026-11-22

See [marketing history and reporting](marketing-history.md) for engagement events, staff grants, verified customer linking, retention and approved-template campaigns. Earlier local verification records describe their original scope; they do not certify this update or live provider activation.

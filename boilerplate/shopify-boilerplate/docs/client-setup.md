# Client setup

The client sets up the email, WhatsApp and Pinterest agents in their own Shopify admin. The agency deploys the
app. The client then enters every credential and setting in the app. No per-client environment variables are needed.

A client has exactly one plugin tier (`clientPluginTier` in `apps/admin/app/features/plugin-dashboard/plugin-tier.ts`).
One-time clients get the native email editor/sequences, the WhatsApp chatbot builder and the Pinterest launch
workspace; premium clients get the premium plugins instead. Both share the engines: email settings and receipts,
WhatsApp connection + inbox (`/app/whatsapp-inbox`), the Pinterest connection/catalog feed, marketing history and
this setup wizard. Steps and links below marked *one-time* do not exist in a premium client.

## 1. What the agency does first

1. Deploy the admin app and run `prisma migrate deploy` on its database
   (includes `20261128200000_agency_setup_and_telemetry`).
2. Set the server variables in `apps/admin/.env`:
   - `SHOPIFY_APP_URL`: the public HTTPS app origin. Webhook, receipts, OAuth and scheduler URLs are built from it.
   - `AGENCY_SETTINGS_ENCRYPTION_KEY`: a 32-byte base64 key (`openssl rand -base64 32`). Required. Without it
     the setup page cannot store secrets. `WHATSAPP_ENCRYPTION_KEY` is accepted as a fallback.
3. Optional: ship starter packages. Run
   `./create-client.sh shopify "Client name" one-time --agent-packages <dir>` (or set
   `AGENCY_AGENT_PACKAGES_DIR`). It copies `<dir>/{email,whatsapp}/*.bundle.json` into
   `<client>/agent-packages/{email,whatsapp}/`. The app reads that folder at runtime. Override the folder with
   `AGENCY_AGENT_PACKAGES_DIR`, and the sample folder (`contracts/agency`) with `AGENCY_CONTRACTS_DIR`.
4. Install the app on the client store.

## 2. Agents setup (`/app/setup`)

Only the store owner can save settings. The page shows a checklist and four steps.

### Email (Resend)

- **Resend API key** (`re_...`, sending access).
- **Resend webhook signing secret** (`whsec_...`). In Resend, create a webhook to the URL shown on the page:
  `<SHOPIFY_APP_URL>/api/email-automation/receipts?shop=<shop>.myshopify.com`. The `?shop=` part selects this
  store's secret. Subscribe to sent, delivered, delivery_delayed, opened, clicked, bounced, complained, failed
  and suppressed.
- **Sender**: from name, from address, reply-to, sending domain.
- **Store**: store name, store URL, postal address, preferences URL. Empty fields are prefilled from the store's
  Shopify settings.
- **Timezone**: defaults to the store's Shopify timezone. Used for quiet hours, caps, the birthday scan and all
  dashboard days.
- **Currency**: three-letter code; defaults to the store currency.
- **Global cap**: at most N commercial emails per D days (`0` = off; D is 1–30).
- **Quiet hours**: start and end (`HH:MM`, may cross midnight). Sends inside them are deferred, not dropped.
- **Inactivity**: seconds before a cart or checkout counts as abandoned (default 3600).
- **Tracking**: whether open/click tracking is enabled in Resend.
- **DNS check**: checks SPF, DKIM and DMARC for the sending domain and shows pass or fail per record.
- **Test email**: sends one email to a recipient you choose.
- **Storefront bridge secret**: click Generate. The secret is shown once. Put the same value in the storefront's
  server-only `EMAIL_AUTOMATION_BRIDGE_SECRET`.

### WhatsApp

The step shows connection status: phone, credentials verified, app subscribed, webhook verified, workflow
published, sending active or paused, and retention. It shows the Meta webhook callback URL.

Enter Meta credentials in **WhatsApp → Inbox & connection** (`/app/whatsapp-inbox`). Business hours, STOP/START
wording and order lookup are chatbot settings on **WhatsApp → Chatbot flow** (`/app/whatsapp`, *one-time*); a
premium client always honours STOP/START with the default keywords.

**Abandoned worker leases** lists leases that expired (for example a crashed worker). Sends in flight during such
a lease are held for review in the inbox. They are never retried blindly.

### Pinterest

- Agent URL (the Pinterest agent service), tenant ID.
- Viewer, operator and feed tokens (32+ characters each, all different).
- Storefront URL.
- Pinterest app ID. Register `<SHOPIFY_APP_URL>/pinterest/oauth/callback` as a redirect URI in the Pinterest app.
- **Authorize Pinterest** opens Pinterest's consent page. The callback checks a one-time state value (valid for
  15 minutes) and passes the code to the agent. The app does not store the code.
- **Check token health** shows the agent's token status and when it was checked.
- **Paste an authorization code instead**: a fallback if the redirect cannot reach the app.

### Scheduler

Click **Generate scheduler secret**. It is shown once. Rotate or remove it later on the same page.

The scheduler sends `POST` with `Authorization: Bearer <scheduler secret>` to these URLs (each has `?shop=<shop>`):

| Job | Frequency | URL |
|---|---|---|
| Email delivery (*one-time*; also runs marketing-history maintenance) | every minute | `/api/email-automation/worker` |
| WhatsApp replies and sweep | every minute | `/api/whatsapp-worker` |
| Email win-back, sunset and birthday scan (*one-time*) | daily | `/api/email-automation/worker?mode=derive` |
| Marketing-history maintenance (*premium*, instead of email delivery) | every minute | `/api/agents/worker?mode=marketing-history` |
| Pinterest event pull | every 15 minutes | `/api/agents/worker?mode=pinterest-events` |
| Agents dashboard rollup | nightly | `/api/agents/worker?mode=rollup` |

The table on the page shows the full URLs and a **Last run** column from worker heartbeats.

The repository ships `scripts/agency-scheduler.mjs`. It reads `AGENCY_APP_URL`, `AGENCY_SHOP` and
`AGENCY_SCHEDULER_SECRET`.

- The job list follows `CLIENT_PLUGIN_TIER` in the script (rewritten by the client scaffold): premium clients run
  `whatsapp marketing pinterest rollup`, one-time clients `email whatsapp derive pinterest rollup`.
- Run jobs once: `node scripts/agency-scheduler.mjs email whatsapp`. Add `--dry-run` to print requests with the
  secret masked.
- Run the built-in schedule forever: `node scripts/agency-scheduler.mjs --loop` (rollup 02:30 UTC, derive 03:10 UTC).
- Examples: `scripts/scheduler/agency-scheduler.crontab.example` (crontab with `flock`) and
  `scripts/scheduler/agency-scheduler.service` + `.timer` (systemd, runs `--loop`).

Any hosted cron service that can send an authenticated POST also works.

## 3. Agent packages (`/app/agent-packages`)

- **Import a starter or sample** package. Starters come from `agent-packages/`; samples are the vendored contract
  fixtures. The browser only sees opaque ids, never file paths.
- **Upload** an email bundle (up to 5 MB) or a WhatsApp package (up to 2 MB).
- **Edit raw JSON** for the email draft and the WhatsApp draft. Errors show a path, such as `line 3:column 7`,
  `templates.<id>`, `flows[0]` or `graph.nodes[4]`.
- **Download** the email draft, the email bundle or the WhatsApp draft.

Every import and save creates a draft. Nothing goes live from this page.

Then publish and activate:

1. Email (*one-time*): review and publish in **Email editor** (`/app/email-editor`), then activate in **Email automation**.
2. WhatsApp (*one-time*): review and publish on the **WhatsApp** chatbot flow page (`/app/whatsapp`), then turn sending on.

Package kinds come from the one-time plugins (`agentPackageKind` hook); a premium client's page lists none.

## 4. Agents dashboard (`/app/agents`)

Tabs: Overview, Email, WhatsApp, Pinterest, Customer timeline, Health. Ranges are 7, 30 or 90 days.

- All dates and days use the store timezone (the email setup timezone, else the Shopify store timezone).
- Each tab except Health has **Download CSV**.
- Data comes from `agent_event` rows (table `AgentEvent`). The nightly rollup job writes per-day totals to
  `AgentMetricDaily` and prunes worker heartbeats older than 30 days.
- Customer identifiers are hashed per store before they are stored.
- **Attribution**: each new order is credited to at most one agent. First choice: the order carries an `amid`
  (email message id) in its landing URL or note attributes, and that email was sent within 7 days. Otherwise:
  the customer's last touch (click, inbound WhatsApp message, conversation start, menu choice or Pin click)
  within 7 days before the order.

## 5. Privacy

- `customers/data_request` assembles everything the app stores about the customer (email history and events,
  WhatsApp conversations, automation jobs, agent events). The report is stored and the store owner can download it
  at `/app/privacy-exports`.
- `customers/redact` erases email history, automation activity, jobs, suppressions, back-in-stock subscriptions,
  WhatsApp conversations (matched by customer and phone), agent events and stored exports for that customer.
- `shop/redact` also deletes `AgentEvent`, `AgentMetricDaily` and all setup settings for the shop.
- Premium plugins, if installed, receive the same erase and uninstall events through optional hooks.

## Precedence and environment defaults

For each value: **setup page value > published package `delivery` > environment default.**

Environment variables such as `RESEND_API_KEY`, `EMAIL_AUTOMATION_WORKER_SECRET`, `EMAIL_AUTOMATION_WEBHOOK_SECRET`,
`WHATSAPP_WORKER_SECRET` and the Pinterest variables are optional agency defaults. `EMAIL_AUTOMATION_SHOP` and
`WHATSAPP_SHOP` are no longer required. They only bind the environment secrets to one shop. Workers called with
`?shop=` accept that shop's scheduler secret, or the environment secret if it is bound to the same shop (or not
bound). See `apps/admin/.env.example`.

The storefront still needs its own server-only `EMAIL_AUTOMATION_SHOP`, `EMAIL_AUTOMATION_BRIDGE_SECRET` and
`EMAIL_AUTOMATION_APP_URL` to sign storefront events.

## Security notes

- Secrets are encrypted with AES-256-GCM, per shop and per field, using `AGENCY_SETTINGS_ENCRYPTION_KEY`.
- The browser only ever sees "set" and the last 4 characters of a stored secret.
- Generated secrets (scheduler, storefront bridge) are shown once, in the response that created them. Copy them
  then. If one is lost, rotate it.
- Rotating the encryption key requires re-entering the stored secrets.

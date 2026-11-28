# Shopify plugin workspace

The embedded app now has a shared agency dashboard with a store-specific sidebar, overview and plugin library at `/app/plugins`. Its forest green, mint, white, charcoal and DM Sans styling follows the agency website's current commerce tokens. Only the Shopify boilerplate is changed; existing client projects and the WordPress boilerplate require an explicit backport.

## Everyday tasks

- **Overview:** added workspaces, enabled services and direct links. Counts are derived from stored metadata, not invented revenue or engagement metrics.
- **Plugin library:** search or filter the six bundled email, WhatsApp and Pinterest integrations. An online owner adds a workspace using a same-origin POST. One idempotent, shop-scoped `MarketingRecord` per plugin persists the selection. Existing configured workspaces are discovered from their saved metadata. Adding a workspace does not activate provider delivery or provision a Premium account.
- **Email marketing:** start from the template gallery. Open one template, expand the content block you want to change and inspect its adjacent sandboxed preview. Imported HTML stays in its original mode; editing a text block or link preserves the surrounding layout and personalization. Advanced HTML/plain text and conversion remain available. Sequences show connected email/wait steps with readable time units. Sender settings and publish/history are separate tasks. Saves still use optimistic revisions and server compilation.
- **WhatsApp:** Workflow, Inbox, Campaigns and Connection & setup are separate tasks. The map retains every next, choice, retry and fallback route. It uses layered cards, labeled arrows, a selected-path focus, zoom buttons, fit/reset, drag/scroll panning, keyboard selection and an alternative step list. Select one step to edit its message or expand a choice. Business facts and global handlers are grouped below the map; test conversations open on demand. Changes serialize on input, so clicking Save immediately after typing includes the edit. Saved draft etags and pinned live workflow versions remain authoritative.
- **Pinterest and Email Premium:** reports, content operations, audiences, setup and advanced settings are separated into tasks. Existing server authorization, exact campaign approvals and remote API contracts are preserved.
- **Agents setup (`/app/setup`):** the client enters Email (Resend), WhatsApp, Pinterest and Scheduler settings. Values are stored per shop; secrets are encrypted and only the last 4 characters are shown. Environment variables are optional agency defaults. See [client-setup.md](client-setup.md).
- **Agent packages (`/app/agent-packages`):** import a starter or sample package, upload one, edit drafts as raw JSON, download drafts. Every import is a draft; publishing stays in the email editor and the WhatsApp page.
- **Agents dashboard (`/app/agents`):** Overview, Email, WhatsApp, Pinterest, Customer timeline and Health tabs, 7/30/90-day ranges in the store timezone, and CSV downloads. Agents record `agent_event` telemetry (table `AgentEvent`, customer identifiers hashed per shop). A nightly rollup job writes per-day totals to `AgentMetricDaily`. Orders are attributed to an email by its `amid` link, else to the last agent touch within 7 days.
- **Privacy exports (`/app/privacy-exports`):** store-owner-only list and JSON download of `customers/data_request` exports.

Task switches keep panels mounted and do not fetch new loader state, preserving edits within a plugin. Unsaved email and workflow edits warn before leaving through a link or unloading the page. Publishing uses saved drafts; saving never activates sending.

## Shopify installation boundary

The app retains its existing `AppProvider`, verified Shopify session and App Bridge `s-app-nav`. The native Shopify menu and the app sidebar list registered workspaces. These are modules within the installed agency app, not six independently published Shopify App Store listings. Unrelated third-party Shopify apps are managed from Shopify's Apps menu; this dashboard cannot read their private data automatically.

Link/deploy/install the agency app with the existing Shopify configuration and activation runbooks. The template still has placeholder app credentials and URLs. This UI work does not publish a listing, install into a live store, request broader scopes or enable external providers. Existing Prisma migrations, including `MarketingRecord` and email/WhatsApp workspaces, must be deployed as documented by their feature guides. The dashboard UI itself needs no migration. The agents setup, telemetry and dashboard pages need `20261128200000_agency_setup_and_telemetry` (`AgencyChannelSettings`, `AgentEvent`, `AgentMetricDaily`).

## Isolated local preview

From the boilerplate root, run `bun run preview:dashboard` and open `http://127.0.0.1:5295/app`. Set `PLUGIN_LAB_PORT` to use another port. The preview uses the real page components and controllers with a fictional owner and its own `.local/dashboard-preview/preview.sqlite`. Public synthetic email content and the existing fictional WhatsApp fixture seed the database once. All external fetches fail closed in that separate process; production authentication is unchanged. Preview files and data are not imported by production routes. The preview exposes no actual Shopify installation, embedded App Bridge behavior or live provider delivery.

## Verification — 2026-11-22

- Admin Function type generation, React Router type generation, TypeScript and production client/server build passed.
- 104 tests passed across separately executed email, WhatsApp, Pinterest, Premium and dashboard suites. Separate processes avoid the existing suites' global Bun mock collisions. New dashboard tests cover tenant-scoped/idempotent registration, owner/origin checks, route completeness, cycles/retries and non-overlapping map cards.
- Targeted ESLint passes for the new shared dashboard, navigation routes and email editor host. Existing feature runtime and persistence tests remain green.
- Browser verification uses the isolated preview: adding Pinterest updates the sidebar, editing an email headline and subject saves/readbacks, task switches retain workflow text, and an immediately typed workflow message saves/readbacks. Zoom, fit and step-list navigation were exercised. Desktop and 390px layouts were inspected.
- Mobbin search was attempted but refused because the connected account requires a paid plan. No Mobbin references were inspected or used. The agency code and current official Shopify App Bridge navigation documentation informed the design.
- The toolkit's standalone Polaris validator could not validate this App Bridge shell: its installation lacks TypeScript, and after resolving that locally it lacks App Bridge `s-app-nav` declarations and the app adapter. The actual application's installed TypeScript/typegen and production build pass. Live Shopify install/App Bridge and real provider acceptance remain unverified.

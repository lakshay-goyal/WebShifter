# Client-owned WhatsApp support

The one-time whatsapp-automation module adds editable visual chatbot workflows to **Tools → WhatsApp Support**. The Cloud API connection, webhook, opt-out and support inbox come from the tier-neutral `whatsapp-engine` it requires (premium clients get the engine without the flow builder). It works with plain WordPress and WooCommerce without relying on WooCommerce order APIs. It is selected through the agency module loader, not a WordPress.org plugin installation.

## Select for a client

```sh
bun run agency enable whatsapp-automation --config config/clients/<client>.json
bun run agency lint whatsapp-automation
bun run agency sync --config config/clients/<client>.json
```

Use the scaffolded client's agency.config.json for a delivered client. The shared template's default composition is unchanged. Generated mu-plugin files are owned by sync; never hand-edit them.

The module creates its InnoDB record table lazily on init, because loader modules do not receive normal activation hooks. It stores workflow versions, durable events/outbox and paginated chat/query history separately from autoloaded options. Runtime requirements: the repository's supported WordPress/PHP version, OpenSSL, unique auth salts and InnoDB.

## Import and client setup

Read [the runtime authoring profile](whatsapp-runtime-profile.md). Produce a bundle directly from its canonical agent directory, then validate it:

```sh
php modules/whatsapp-automation/bin/export-whatsapp-workflow-package.php /private/path/to/client-package /private/path/to/new-bundle.json
php modules/whatsapp-automation/bin/validate-whatsapp-workflow-package.php /private/path/to/runtime-bundle.json
```

The runtime bundle contains profile, graph, messages and templates; it is not the agent's handoff metadata file. Clients can import/save, edit messages/choices/links, preview, download the edited draft and publish from Tools → WhatsApp Support.

Enter the client's dedicated Meta app/account/registered phone-number IDs, API version, system-user token and app secret. Confirm retention against the privacy policy. Saving pauses sending. Verify credentials, subscribe the app, copy the exact generated callback URL/verify token into Meta and subscribe the messages field. Both pretty and plain permalink callback URLs work. Publish and activate after public HTTPS and provider setup.

Access token/app secret are AES-GCM encrypted using this site's auth salts and blog identity; they are not printed in HTML or JavaScript. Changing salts makes the saved credentials undecryptable: the dashboard shows **Reconnect required** (no fatal error) and the client re-enters the token and app secret, then copies the new verify token into Meta.

In **Chatbot runtime settings** the client sets the timezone and weekly business hours (or always open), the idle timeout, the STOP confirmation text, START keywords, the store name and whether customers may check an order by number (WooCommerce only). These are stored per site and read by every chatbot turn. Business/billing setup, number registration/migration/coexistence and any provider approvals remain in Meta; [connection analysis](whatsapp-connection-research.md) explains the boundary.

## Visual editor

The conversation map lays out steps in columns from the first step and shows every route, including retries and fallbacks. Dashed arrows are returns or retries. Use the zoom buttons, **Fit map** and **100%**, or drag the canvas to move around. **Focus selected step** highlights only the routes of the step you picked; **Show all paths** shows them all. **Step list** gives the same steps as a list. Entry step, global routes, commands and company facts are under **Business information & global replies**. **Test conversation** opens a local preview; nothing is sent to WhatsApp. If you try to leave with unsaved edits, the browser asks first. Saving the draft clears that warning.

## Scheduler and operations

Replies are processed inline right after a verified webhook is stored. If the worker is busy the run is handed to Action Scheduler (or a one-off cron event). Keep real server cron running due WP-Cron jobs at least once per minute as the fallback and for the idle/expiry sweep and retention. Hooks: agency_whatsapp_worker and agency_whatsapp_retention. The module's worker_batch_size setting defaults to 20 and bounds outgoing replies per invocation (1–50); up to 50 inbound events are processed per run. Retention cleanup is batched and must be monitored.

Administrators can page through conversations/messages, inspect queries, take over, reply, resume at the pinned main menu, resolve, export and erase. Human ownership pauses bot work. Global pause/disconnect stops all outgoing messages; disconnect removes local credentials. Remove the dedicated app's Meta subscription before retiring the callback.

**Erase all WhatsApp data** (administrators, bottom of WhatsApp Support) is the store-wide erase. Type `ERASE WHATSAPP DATA` to confirm. It deletes every conversation, message, consent record, workflow and credential, and stops the WhatsApp jobs. Email history stays. Use it when a client leaves, because removing the module keeps the table.

Privacy requests (Tools → Export/Erase Personal Data) find WhatsApp history by linked account and by phone. For a guest, the phone comes from their recent orders. Phones compare on the last 10 digits.

Removing the selected module stops its hooks but deliberately leaves its data table for export/recovery. Perform the client's export/erasure procedure before removing it. No foreign client database, credentials or histories should be shared.

Delivery timeouts/crashes are held for review, not automatically replayed. Recovery requires stopping the old worker and checking Meta records. Outside the service window the chatbot cannot send ordinary replies or auto-follow-ups. Draft templates are retained but not submitted/sent. The only commerce read is the verified order_status lookup (order number plus phone or email); there is no automatic account matching or private commerce action.

Local checks: PHP syntax, `php modules/whatsapp-automation/tests/whatsapp-workflow-engine-regression-tests.php`, `php modules/whatsapp-automation/tests/whatsapp-conversation-vector-tests.php` (shared runtime vectors), `php modules/whatsapp-automation/tests/whatsapp-runtime-settings-and-adapter-tests.php`, module/all-module lint, blocks validation, isolated WordPress integration and browser save/readback. See [verification](whatsapp-verification.md). The isolated integration test is destructive to its own test table and refuses ordinary client URLs; never run it on a client site.

## Marketing history update — 2026-11-22

See [marketing history and reporting](marketing-history.md) for engagement events, staff grants, verified customer linking, retention and approved-template campaigns. Earlier local verification records describe their original scope; they do not certify this update or live provider activation.

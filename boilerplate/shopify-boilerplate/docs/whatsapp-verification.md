# WhatsApp verification

Local verification completed on 2026-11-22 with fictional company/contact data. No live client credentials were used and no WhatsApp message was sent. Meta HTTP calls were mocked at the provider boundary.

## Shared runtime/editor

- Canonical agent example exports as a validated 26-node, 48-message English/Hindi bundle. Node and PHP exporters produce equivalent bundles.
- Core/editor JavaScript assets are byte-identical between platforms. Server validators repeat the browser checks.
- Browser checks at desktop 1440 px and mobile 390 px confirmed saved message text, choice labels/destinations, reload persistence, and preview using the published routing. No horizontal overflow or page JavaScript errors were observed.
- Browser evidence predates the final late-message/handoff validation changes; those changes are covered by final runtime tests and do not change editor markup.

## Shopify

`bun test tests/whatsapp-automation tests/email-automation`: **47 passed, 0 failed** (23 WhatsApp tests and 24 existing email tests; 131 assertions). WhatsApp tests exercise production parameterized SQL via a real SQLite adapter, draft concurrency/rollback, tenant isolation, signed callbacks, credential encryption, BSUID recipients, deduplication, publish/version pinning, human handoff, 24-hour dispatch checks, opt-out, uncertain delivery, privacy erasure, retention, lifecycle races and late events.

In apps/admin, React Router type generation, TypeScript, targeted ESLint and production build passed. Existing installed Polaris types were used. The Shopify AI Toolkit component validator could not run: the installed skill lacks its data/types/index.json catalogue (its scripts also required a temporary TypeScript resolution). This is recorded as unavailable, not a pass.

Browser coverage renders the actual route markup/shared editor with a mocked Shopify authentication boundary and production draft/publish service backed by SQLite. It does **not** establish a real embedded Shopify installation, App Bridge authentication or App Store acceptance.

See [desktop editor](evidence/whatsapp/desktop.png), [mobile editor](evidence/whatsapp/mobile.png) and [browser assertions](evidence/whatsapp/browser-results.json).

## Per-client activation checks

Follow [setup](whatsapp-automation.md). Install/migrate the real client runtime; use its own Meta app, WABA and registered number; verify credential ownership, subscription and public HTTPS callback; import a factually reviewed client workflow; edit/save/publish from the actual admin; enable the scheduler; activate deliberately. Confirm a real inbound conversation, valid button/list responses, human reply and delivery receipts. Confirm pause, opt-out, expiry, history export/erase and retention under the client's operations policy.

Live Meta delivery, number migration/coexistence, real Shopify installation and production scheduler/load behaviour are not proven by these local checks. Approved outbound templates, media downloads, private order/account actions and Meta form-based WhatsApp Flows are outside this release. The client editor and deterministic session-chatbot runtime are implemented.

[source-hashes.json](evidence/whatsapp/source-hashes.json) identifies the shipped feature source associated with this report; fixture/company data is synthetic.

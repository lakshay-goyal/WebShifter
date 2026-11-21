# WhatsApp verification

Local verification completed on 2026-11-22 with fictional company/contact data. No live client credentials were used and no WhatsApp message was sent. Meta HTTP calls were mocked at the provider boundary.

## Shared runtime/editor

- Canonical agent example exports as a validated 26-node, 48-message English/Hindi bundle. Node and PHP exporters produce equivalent bundles.
- Core/editor JavaScript assets are byte-identical between platforms. Server validators repeat the browser checks.
- Browser checks at desktop 1440 px and mobile 390 px confirmed saved message text, choice labels/destinations, reload persistence, and preview using the published routing. No horizontal overflow or page JavaScript errors were observed.
- Browser evidence predates the final late-message/handoff validation changes; those changes are covered by final runtime tests and do not change editor markup.

## WordPress

- All-module lint passed for 30 modules; registry validation passed. The default composition still resolves to 19 modules.
- Existing CLI regression suite: **20 passed, 0 failed**, 93 assertions. Its port-allocation test required sandbox escalation for a temporary local socket; the initial restricted run had 19 passes and one EPERM failure.
- PHP 8.3 syntax checks passed for all ten module PHP files. Standalone engine checks: **22 passed**. The database integration suite: **23 passed** against real WordPress/MariaDB using mocked Meta requests.
- A minimal core + whatsapp-automation composition was generated with the normal CLI and booted through its generated loader. The health endpoint returned ok. Generated runtime copies and disposable credentials are not part of this change.
- Browser checks used that isolated WordPress site with real admin permissions, nonce handling, persisted drafts/history and signed webhook routes. Checks included anonymous access rejection, invalid token/signature rejection, exact plaintext callback challenge, human history, and preserving unsaved edits when draft validation fails.

See [desktop editor](evidence/whatsapp/desktop.png), [mobile editor](evidence/whatsapp/mobile.png), [inbox](evidence/whatsapp/inbox.png) and [browser assertions](evidence/whatsapp/browser-results.json).

Run PHP engine tests with `php modules/whatsapp-automation/tests/engine.php`. The integration suite deliberately refuses to run without the disposable local-test guard; do not run it on a client database.

## Per-client activation checks

Follow [setup](whatsapp-automation.md). Install/migrate the real client runtime; use its own Meta app, WABA and registered number; verify credential ownership, subscription and public HTTPS callback; import a factually reviewed client workflow; edit/save/publish from the actual admin; enable the scheduler; activate deliberately. Confirm a real inbound conversation, valid button/list responses, human reply and delivery receipts. Confirm pause, opt-out, expiry, history export/erase and retention under the client's operations policy.

Live Meta delivery, number migration/coexistence, real Shopify installation and production scheduler/load behaviour are not proven by these local checks. Approved outbound templates, media downloads, private order/account actions and Meta form-based WhatsApp Flows are outside this release. The client editor and deterministic session-chatbot runtime are implemented.

[source-hashes.json](evidence/whatsapp/source-hashes.json) identifies the shipped feature source associated with this report; fixture/company data is synthetic.

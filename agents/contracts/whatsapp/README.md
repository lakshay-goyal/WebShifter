# WhatsApp runtime contract (`whatsapp/2`)

| File | Contents |
| --- | --- |
| `runtime-profile.v2.json` | Limits, handlers, keyword commands, node types, the `order_status` lookup, runtime variables, client settings and consent rules that the agent validator and both plugin engines implement. |
| `conversation-vectors.json` | 45 golden conversations and 16 validation cases: bundle, inbound sequence, settings and lookup stubs mapped to the exact outgoing payloads, transitions, lookup requests and conversation state. |
| `fixtures/northstar-demo.bundle.json` | The agent's export of `agents/whatsapp_agent/examples/northstar-demo`, with `meta`. Both plugins must import it. |

Engines that must pass the vectors:

- the agent simulator: `cd agents/whatsapp_agent/kit && npm test` (or `node kit/cli.mjs vectors`);
- Shopify: `bun test tests/whatsapp-automation/runtime-v2.test.ts` in `boilerplate/shopify-boilerplate`;
- WordPress: `php tests/whatsapp-conversation-vector-tests.php` in `modules/whatsapp-automation`.

The vectors are generated from the reference engine by `node agents/whatsapp_agent/kit/scripts/build-conversation-vectors.mjs`. Review every changed expectation, because a change is a runtime behaviour change. Then make the PHP engine match and run `node agents/contracts/sync.mjs`.

# Shared agent ↔ plugin contracts

Canonical copies of every contract between the one-time agents and the plugin runtimes. Each vertical owns one subfolder.

| Folder | Owner | Contents |
| --- | --- | --- |
| `email/` | email vertical | `runtime-profile.v2.json` (what the runtime executes), `render-vectors.json` (golden template render and link-tagging cases), `fixtures/*.bundle.json` (bundles exported by the email agent that both plugins must import) |
| `whatsapp/` | WhatsApp vertical | runtime profile and conversation vectors |
| `telemetry/` | wave B | agent event schema |

## Vendoring

Byte-identical copies live in `boilerplate/shopify-boilerplate/contracts/agency/` and `boilerplate/wordpress-boilerplate/contracts/agency/`. Never edit those copies.

```bash
node agents/contracts/sync.mjs          # copy every subfolder; removes vendored files deleted here
node agents/contracts/sync.mjs --check  # exit 1 on drift (use in CI)
```

## Email contract rules

- `render-vectors.json` cases carry either `expected` (exact output) or `error` (one of the profile's `templates.error_codes`). A renderer passes when it produces `expected`, or throws an error whose message starts with the code. The reference renderer is `agents/email_agent/kit/lib/runtime-render.mjs`; the TypeScript and PHP renderers are tested against the vendored copy.
- Fixtures are produced by `node agents/email_agent/kit/cli.mjs export-plugin` and only kept here when the kit validation and the runtime-profile check both pass.
- Changing the profile is a contract change: update both plugins and their tests in the same change, then re-run the sync.

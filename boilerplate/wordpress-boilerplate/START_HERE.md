# Start here: WordPress boilerplate

This repository builds a WordPress/WooCommerce site from selectable service modules. Each module owns a feature; the generated WordPress loader installs only the client's selected modules and dependencies.

## Find your destination

| I want to understand or change… | Open this |
| --- | --- |
| Folder ownership and naming rules | [Code organization and naming](docs/code-organization-and-naming.md) |
| Which service modules are selected | `agency.config.json` and `config/clients/` |
| Agent tiers (one client = engines + one-time *or* premium) | [Client setup](docs/client-setup.md#1-install) and the `tier` column of the [module catalog](docs/reference/module-catalog.md) |
| Email templates, sequences and sending (one-time) | [Email automation module](modules/email-automation/README.md) |
| WhatsApp connection, support inbox, opt-out and campaigns (engine) | [WhatsApp engine module](modules/whatsapp-engine/README.md) |
| WhatsApp chatbot flow builder (one-time) | [WhatsApp automation module](modules/whatsapp-automation/README.md) |
| Customer queries, email events and reports | [Marketing history module](modules/marketing-data/README.md) |
| Provider setup and activation | [Marketing setup and data guide](docs/marketing-history.md) |
| WordPress Site Editor and store presentation | `wordpress/themes/agency-block-theme/` and `modules/components/` |
| WooCommerce business behavior | `modules/commerce/` and `modules/woocommerce/` |
| Create a separate client site | [Client delivery workflow](docs/runbooks/client-delivery.md) |
| Platform background | [Knowledge vault](wordpress-vault/00-Start/Home.md) |


## Agent tiers

A client composes exactly one agent tier. Engines (`marketing-data`, `whatsapp-engine`, `pinterest-engine`) are tier-neutral and arrive through `requires`. One-time modules (`email-automation`, `whatsapp-automation`, `pinterest-agent`) add the authoring layers: native email flows, the WhatsApp chatbot builder and the Pinterest launch workspace. Premium modules (`email-agent-premium`, `whatsapp-agent-premium`, `pinterest-agent-premium`) connect the hosted Python services. Mixing the two tiers fails composition; set `"tier"` in the client config to make the choice explicit.

## Premium email management

Use [Email Agent Premium](docs/email-agent-premium.md) for the optional `email_agent_premium` integration: recurring reports, customer intelligence, reviewed campaigns and experiments backed by the hosted Python service.

## The folders in plain language

- `modules/<feature>`: editable feature source, configuration manifest and operator README. The three marketing modules keep their PHP implementations in `src/`, browser editors in `assets/`, checks in `tests/`, and package tools in `bin/`.
- `agency.config.json` / `config`: selected modules, typed settings and example client compositions.
- `wordpress/themes`: editable WordPress theme presentation. Business behavior belongs in modules.
- `wordpress/site/web/app/mu-plugins`: generated copies and loader. Change `modules/`, then regenerate; edits here are replaced by sync.
- `wordpress/site/vendor` and `wordpress/site/web/wp`: installed dependencies and WordPress core.
- `apps`, `packages`: shared workspace and design-token tooling.
- `bin`: the agency composition CLI, development tools and searchable code map.
- `infrastructure`: local runtime, deployment and integration checks.
- `context`: project intake and delivery evidence. Private client inputs belong in their separate client repository.
- `docs` / `wordpress-vault`: current setup/architecture guides and dated platform research.

## Read a module from the outside in

1. `module.json` tells you the module ID, entry file, settings and dependencies. IDs such as `email-automation` and `marketing-data` remain stable.
2. The root entry file, for example `modules/email-automation/email-automation.php`, loads a named WordPress plugin class in `src/`.
3. That class registers WordPress hooks, REST callbacks and scheduled workers. Follow its named callback to the responsible compiler, repository, provider client or dashboard controller.
4. A repository reads/writes data. A provider client communicates with Resend or Meta. A dashboard controller displays forms and verifies authorized submissions.
5. `assets/` implements the browser editor. `tests/` exercises the same source classes without sending real messages.

## How an authoring agent becomes a working feature

A separate authoring agent produces a reviewed static email/WhatsApp package. Validation checks its supported workflow. The client imports it through Tools → Email Marketing or WhatsApp Support, edits a saved draft and publishes a revision. WordPress hooks or verified provider callbacks enqueue work; workers recheck identity, consent and version before delivery. Marketing history records events in the WordPress database. These are deterministic workflows; the authoring agent is not invoked for every message.

```sh
bun run code:map
bun run code:find webhook
bun run code:find consent
bun run code:find email
```

The code map explains each source file and lists starting class/function names. Regenerate selected source with `bun run agency sync --config config/clients/<client>.json`. Use [the activation guide](docs/marketing-history.md) for real credentials, tracking, receiving and scheduling.

WhatsApp Premium adds the optional Python-backed reporting, reviewed outreach and assistance integration. See [setup and activation](docs/whatsapp-agent-premium.md).

## Pinterest agents

[Normal and premium Pinterest plugins](docs/pinterest-agent-integration.md) connect the separate Python repositories through authenticated tenant-bound APIs, native catalog feeds, persisted evidence and exact Pin approvals.

# WordPress plugin workspace

WordPress counterpart of the Shopify plugin dashboard (`shopify-boilerplate/docs/plugin-dashboard.md`). With the
`agency-agents` module loaded, every agent screen sits under one **Agency Agents** menu with an overview, a plugin
library and a shared navigation strip. Code: `modules/agency-agents/src/agent-plugin-hub.php`.

## Everyday tasks

- **Overview** (`admin.php?page=agency-agents-overview`, the first item under Agency Agents): added workspaces,
  how many are active, and direct links. Counts come from saved settings on this site, not from revenue or
  engagement. Links to Setup and the Agents dashboard.
- **Plugins** (`admin.php?page=agency-agents-plugins`): search or filter the plugins of this site's tier. **Add
  workspace** pins a plugin to the overview and the navigation strip. **Remove from overview** unpins it; its settings
  and data are kept. Neither action turns on sending, a provider or a Premium account.
- **Shared navigation:** Overview, Plugins, each added workspace, Agents dashboard, Setup and Packages, shown at the top
  of every agency screen.
- **Email Agent Premium** is split into tasks: Reports, Journeys & drafts, Audience, Experiments, Settings and
  Privacy. In Journeys & drafts, **New campaign draft** is a guided form: campaign kind, writing objective, consented
  customers and available products from the last audience refresh (kept for one hour). The raw JSON brief is still
  there under **Advanced**. A draft is never approved or sent by this form.

## Where the screens live

| Screen | Page slug | Old URL |
| --- | --- | --- |
| Email marketing (one-time) | `agency-email-marketing` | `tools.php?page=agency-email-marketing` |
| WhatsApp support (inbox, engine) | `agency-whatsapp` | `tools.php?page=agency-whatsapp` |
| Pinterest Agent (one-time) | `agency-pinterest-launch` | WooCommerce submenu, same `admin.php` URL |
| Email Agent Premium | `agency-email-agent-premium` | `tools.php?page=agency-email-agent-premium` |
| WhatsApp Premium | `agency-whatsapp-premium` | `tools.php?page=agency-whatsapp-premium` |
| Pinterest Agent Premium | `agency-pinterest-premium` | WooCommerce submenu, same `admin.php` URL |
| Marketing history (shared) | `agency-marketing` | `tools.php?page=agency-marketing` |

New URLs are `admin.php?page=<slug>`. Old `tools.php?page=<slug>` links and bookmarks redirect there with all their
query arguments (GET only). Without `agency-agents`, each module falls back to its old place (Tools or WooCommerce).

Modules choose their parent with the `agency_agents_admin_menu_parent` filter and register at `admin_menu` priority 20,
after the Agency Agents menu exists. Asset checks must match the page slug suffix (`str_ends_with($hook,
'_page_<slug>')`), not a fixed `tools_page_` hook, because the hook prefix follows the parent.

## Catalog, tiers and the workspace registry

- The catalog is the `agency_agents_plugin_catalog` filter. Each entry has `id`, `tier` (`one-time`, `premium` or
  `shared`), `name`, `description`, `category`, `page`, `links` (`label`, `page`, optional `args`), `detect` (a class
  name or callable) and an optional `status` callable returning `['present' => bool, 'active' => ?bool]`. Invalid
  entries are dropped; a later entry with the same id replaces an earlier one.
- An entry is listed when its module is loaded (marker class, callable or the composition manifest).
- **One tier per site.** The site's tier is the composition's `tier`, else the tier of the loaded modules. Only that
  tier and `shared` entries are listed. `bun bin/agency.mjs` already refuses mixed compositions
  (`assertSingleAgentTier`); if a hand-edited site still mixes them, the hub shows a warning.
- The registry is the non-autoloaded option `agency_agents_plugin_workspaces` (`id => {state, at, by}`, at most 50).
  A module with saved settings counts as added until the owner removes it. Add and remove are `admin-post.php`
  actions with a nonce and `manage_options`.
- Shared admin CSS (`modules/agency-agents/assets/agency-admin.css`) loads only on agency screens.

## Dashboard preview

Synthetic data for every one-time or premium page on the local Docker stack. No credentials, provider calls or email.

```bash
bun run dev                              # the stack must be running
bun run preview:dashboards               # seed and print the admin URLs
bun run preview:dashboards -- --clean    # remove exactly what the seed created
```

The site's composition must include `agency-agents` and one agent tier; otherwise the script stops with a hint.
The seed (`bin/preview-dashboards-seed.php`, run with `wp eval-file`) writes:

- two customers `preview-synthetic-1/2` with `@example.invalid` addresses (user meta `agency_preview_synthetic`);
- 14 days of `agency_agent_event` rows (ids `preview-synthetic-*`, attrs `{"synthetic":true}`), rolled up;
- email history records for those customers, flagged `synthetic`;
- an email editor draft from a starter package, only if the site has no editor workspace (never published);
- pinned plugin workspaces, only if the site has none.

What it created is listed in the option `agency_preview_dashboards_seed`. `--clean` deletes the synthetic rows and
customers, recomputes the daily metrics, and removes the editor workspace only if nobody edited it after seeding.
It refuses to run when `wp_get_environment_type()` is `production`. Premium pages show their "Not configured" state:
the preview never connects a Premium service.

## Checks

```bash
docker run --rm -v "$PWD":/w -w /w php:8.3-cli php modules/agency-agents/tests/agents-plugin-hub-tests.php
docker run --rm -v "$PWD":/w -w /w php:8.3-cli php modules/email-agent-premium/tests/premium-integration-regression-tests.php
```

The Shopify WhatsApp map layout test (`workflow-layout.test.ts`) belongs to the WhatsApp editor port, not this page.

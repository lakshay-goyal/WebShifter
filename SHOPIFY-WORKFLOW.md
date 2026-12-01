# Agency workflow: brief → store → SEO → marketing → live (Shopify)

Open **GO-LIVE-CLI.html** in a browser. Fill in the client's details once, then click **Download**. Every
command there fills itself in with your values. This file is the plain-text version of the same flow.

Everything runs from the agency folder through one command, `./agency`. Every command is safe to re-run, and
`--dry-run` shows what it would do first.

```bash
cd ~/Desktop/agency
./agency setup                         # once per Mac: tools, approval key, Hostinger login
./agency new ~/Downloads/acme.env      # 1. create the client and write every input
./agency build acme                    # 2. Claude Code: research → 3 concepts → design → build → QA
./agency seo acme                      # 3. audit, fix on a branch, re-audit, keep
./agency marketing acme                # 4. one-time tier: email flows + WhatsApp chatbot packages
./agency shopify acme                  # 5. Shopify app + storefront, deploy to Oxygen
./agency server acme                   # 6. Hostinger VPS: admin app, agents, HTTPS, scheduler; push the app
./agency live acme                     # 7. point the domain at Shopify, open the store, live SEO audit
./agency check acme                    #    any time: every domain and container
```

## The client config

One file per client, `clients/<slug>.env`. It is private: `clients/` is gitignored and the file is kept at
`chmod 600`. Make it with the HTML form, or copy `scripts/agency/client.example.env`. It holds:

- **Client:** name, slug, tier (`one-time` or `premium`), industry, style (`auto` or a family), brief, audience,
  price range, competitor and inspiration URLs, and a folder of client files (logos, photos, product sheets, PDFs).
- **Shopify:** the store's `*.myshopify.com` address and the public domain.
- **Hostinger:** VPS IP, an optional VM ID, whether DNS is at Hostinger, and a port block (3100, 3200, … one per
  client on a VPS).
- **Providers:** Resend, Meta WhatsApp and Pinterest keys. Premium clients also need OpenAI, OpenRouter and a
  read-only Admin API token. DataForSEO is optional.

Secrets that only connect our own pieces are generated once into `clients/<slug>.generated.env`: the settings
encryption key, the scheduler, bridge and session secrets, and every agent role token. You never type them.

To change a value, edit it, download again and re-run `./agency new`. That re-writes the inputs and keeps the
client.

## How the UI style is chosen

The industry picks a **style family** (`boilerplate/harness-src/harness/STYLE-FAMILIES.md`):

| Industry | Family |
|---|---|
| Furniture, home decor | Premium / luxe |
| Office seating | Premium technical |
| Jewelry, watches | Luxe |
| Print-on-demand, custom gifts | Playful |
| T-shirts, streetwear, merch | Bold streetwear |
| Fashion | Editorial fashion |
| Kids, toys, pet | Playful |
| Beauty, skincare | Clean sensorial |
| Food, beverage | Appetite / fun |
| Electronics | Technical |
| Handmade, crafts | Warm craft |
| Sports, fitness | Energetic |

A `STYLE` in the config wins over the brief, and the brief wins over the industry default. `ecom-research` writes
the chosen family on the first line of `context/research/category-conventions.md` and studies the top brands of
that industry and family. All three concepts stay inside it. Fonts and colours still come from the client's own
brand and references, so two furniture clients never look alike.

## What each command does

| Command | Steps | Stops for you |
|---|---|---|
| `setup` | Checks node, bun, uv, jq, shopify, hostinger, claude and seo-agents. Creates `~/.ssh/agency_approver` and registers it in both boilerplates. Creates the visual-QA runner key. Runs `hostinger auth login`. | Key passphrase, Hostinger token |
| `new` | `create-client.sh shopify "<name>" <tier>`. Writes `context/intake/onboarding.md` (answers A1–A12), `context/intake/style.json` and `context/assets/moodboard/references/urls.json`. Copies the client files to `context/intake/client-files/`. Runs `bun install`, prepares the admin database and commits. | — |
| `build` | Opens `claude` in the client folder with the full build prompt. If research already exists, it resumes instead. | Questions, concept pick, approvals |
| `approve` | Signs `concept`, `design`, `waiver <site>` or `seo` with your approval key. With no argument it lists what is waiting. | — |
| `seo` | Commits a checkpoint. Runs `seo-agents local . --llm claude_cli --build --render`. Shows `seo-agents fix --dry-run`, then applies the fixes on an `seo/` branch. Re-audits, records verdicts, merges and runs `validate-seo`. | Apply? Keep? |
| `marketing` | Email kit: `init`, `snapshot`, Claude session, `validate runtime`, `export-plugin`. WhatsApp kit: `init`, Claude session, `validate`, `simulate`, `export --target shopify`. Copies both bundles into `<client>/agent-packages/`. Premium clients skip this. | `/exit` after each Claude session |
| `shopify` | `shopify app config link` (first time). Runs `shopify hydrogen link` and `env pull`, then pushes `EMAIL_AUTOMATION_*` to production with `hydrogen env push`. Then `bun run build` and `shopify hydrogen deploy --env production` (or `--preview`). | Create app/storefront prompts, adding products |
| `server` | Checks SSH (attaches your key through the Hostinger CLI if a VM ID is set). Writes the Hostinger DNS A records. Reads the API key and secret with `shopify app env show` and creates the Resend webhook. Generates the VPS bundle (`clients/.deploy/<slug>/`). Rsyncs the app, the tier's agents and the bundle, then runs `deploy.sh` on the VPS. Last, `shopify app deploy --allow-updates`. | IP allowlist, protected data, install link, plugins, WhatsApp connection |
| `live` | Writes the root A, AAAA, `www` and `checkout` records to Shopify (after you confirm). Prints the domain and launch checklist, then runs the live SEO audit. | Domains, plan, payments, password, Search Console |

`deploy.sh` runs on the VPS and is idempotent. It installs Docker, Caddy, ufw and sqlite3 on the first run. It then
builds and runs `<slug>-admin` (migrations run on start) and the tier's services:

- **One-time:** `<slug>-pinterest` and `<slug>-pinterest-scheduler`.
- **Premium:** `<slug>-email-premium` and `<slug>-wa-premium` (Docker), `<slug>-pin-premium` (uv + systemd), and
  `/etc/cron.d/<slug>-premium`.

Both tiers also get `<slug>-scheduler`, a nightly SQLite backup kept for 14 days, and `/etc/caddy/sites/<slug>.caddy`.
It finishes with a health check.

## Where things run

| Place | What |
|---|---|
| **Shopify** | The storefront (Hydrogen on Oxygen), products, orders and checkout, and the app's configuration (URL, scopes, webhooks) |
| **Hostinger VPS** `/srv/<slug>` | The admin app with every plugin (`app.<domain>`), the tier's agent services (`pinterest.` for one-time; `email.`, `whatsapp.` and `pins.` for premium), the scheduler, Caddy (HTTPS) and backups |
| **Your Mac** | The boilerplate, the harness and Claude Code, the SEO agent, the email and WhatsApp generators, and the client configs |

The scheduler authenticates through the admin's env fallbacks. `EMAIL_AUTOMATION_WORKER_SECRET` and
`WHATSAPP_WORKER_SECRET` both hold `AGENCY_SCHEDULER_SECRET`, so you don't copy a secret from the admin UI. One-time
Pinterest and the premium connections are wired through `PINTEREST_AGENT_CONNECTIONS_JSON`,
`EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON` and `WHATSAPP_PREMIUM_*`.

## Getting the keys

The HTML page ("Getting the keys") has the click paths for each one:

- Shopify Partner and Dev Dashboard
- Hostinger VPS, IP and API token
- Resend
- Meta WhatsApp (permanent system-user token)
- Pinterest (Standard access takes weeks: start early)
- OpenAI and OpenRouter
- The premium read-only Admin token
- DataForSEO

## Changing a live client

- **Storefront changed:** `./agency shopify <slug>`.
- **App, plugins, agents or keys changed:** run `./agency new <file>`, then `./agency server <slug>`. Data volumes
  are kept.
- **Before risky server work:** `hostinger vps snapshots create <vm-id>`. Restore with
  `hostinger vps snapshots restore <vm-id>`.
- **Monthly SEO:** `./agency seo <slug> --live`.

## Tests

```bash
python3 -m unittest discover -s scripts/agency        # agency CLI generators
cd boilerplate && python3 -m unittest discover -s tests   # create-client + boilerplate
```

## Older clients

Clients created before 2026-11-30 have no `clients/<slug>.env`. To use the CLI with one:

1. Write the config.
2. Add `CLIENT_DIR=<its folder>` to `clients/<slug>.generated.env`.
3. Run the commands from `build` onward.

Clients from before 2026-11-29 also need the Prisma migrations, `contracts/` and `bunfig.toml` copied from the
template (see git history of this file, commit 9821335, Appendix B).

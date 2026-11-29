# Agency playbook: build a client app, run SEO, connect plugins, deploy on Hostinger and go live (CLI first)

This guide covers the whole path, from an empty folder to a live client store with its plugins running:

1. Create the client from the boilerplate, choosing **one-time** or **premium** plugins.
2. Give the harness the client's data and references.
3. Build the application with Claude Code and the local harness.
4. Run SEO and apply the fixes.
5. Connect the plugins (Email, WhatsApp, Pinterest) to the client's Shopify admin.
6. Deploy the plugin backend and agents on a Hostinger VPS.
7. Publish the storefront and take the store live.

How the guide is written:
- Every step is **one line of explanation, then the command**.
- **[Browser]** marks a step with no CLI equivalent, such as a sign-up, consent screen or token page. Those steps have
  numbered click paths.
- **[Claude Code]** marks a prompt you paste into Claude Code, opened in the client folder.
- **[Once]** marks a step you do once for the agency, not once per client.

Steps are verified against this repository on 2026-11-29. Third-party click paths are verified against vendor docs
on the same date. A step marked *(check)* names something the vendor docs did not confirm; run the `--help` shown
there before relying on it.

---

## Contents

- [Part 0: How everything fits together](#part-0-how-everything-fits-together)
- [Part 1: One-time machine and account setup](#part-1-one-time-machine-and-account-setup)
- [Part 2: Create a new client from the boilerplate](#part-2-create-a-new-client-from-the-boilerplate-one-time-or-premium)
- [Part 3: The data and references you must provide](#part-3-the-data-and-references-you-must-provide)
- [Part 4: Build the application with Claude Code](#part-4-build-the-application-with-claude-code-and-the-harness)
- [Part 5: SEO](#part-5-seo-audit-fix-and-search-console)
- [Part 6: Generate the plugin content](#part-6-generate-the-plugin-content-email-whatsapp-pinterest)
- [Part 7: Connect Shopify and the plugins locally](#part-7-connect-shopify-and-the-plugins-locally)
- [Part 8: Third-party credentials](#part-8-third-party-credentials-step-by-step)
- [Part 9: Prepare the Hostinger VPS from the CLI](#part-9-prepare-the-hostinger-vps-from-the-cli)
- [Part 10: Deploy the admin app, plugins and agents on the VPS](#part-10-deploy-the-admin-app-plugins-and-agents-on-the-vps)
- [Part 11: Push the Shopify app and connect every plugin in the client's admin](#part-11-push-the-shopify-app-and-connect-every-plugin-in-the-clients-admin)
- [Part 12: Publish the storefront and take the store live](#part-12-publish-the-storefront-and-take-the-store-live)
- [Part 13: Check that everything works end to end](#part-13-check-that-everything-works-end-to-end)
- [Part 14: Updates, backups, rollback and the next client](#part-14-updates-backups-rollback-and-the-next-client)
- [Part 15: WordPress clients](#part-15-wordpress-clients-what-changes)
- [Appendix A: Troubleshooting](#appendix-a-troubleshooting)
- [Appendix B: Existing Heeman clients](#appendix-b-existing-heeman-clients-created-before-2026-11-29)

---

## Part 0: How everything fits together

### 0.1 The pieces

| Piece | What it is | Where it runs |
|---|---|---|
| **Boilerplate** (`boilerplate/shopify-boilerplate`, `boilerplate/wordpress-boilerplate`) | The template every client is copied from. It holds the storefront, the admin app with all plugins, the harness and the skills. | Your Mac (template only) |
| **`create-client.sh`** | Copies one boilerplate into a new client folder **with one plugin tier only**, prepares `context/` for inputs, links the skills and commits. | Your Mac |
| **Harness** (`.agents/harness` + `.agents/skills` in each client) | The rules, stages, validators and skills that Claude Code follows to build the client app. | Your Mac, inside Claude Code |
| **Storefront** (`apps/storefront`, Shopify Hydrogen) | The shop customers see. | **Shopify Oxygen** (Shopify's hosting, not your VPS) |
| **Admin app** (`apps/admin`) | **One** embedded Shopify app that holds the client's plugins and the Agents dashboard. Shopify shows it inside the store admin under *Apps*. | **Your Hostinger VPS** (Docker) |
| **Offline agents** (`agents/email_agent`, `agents/whatsapp_agent`, `agents/image_agent`, `agents/seo_agents`) | Generators you run locally with Claude Code. They produce email/WhatsApp bundles, images and SEO fixes. | Your Mac only |
| **Service agents** (`agents/pinterest_agent`, `agents/*_premium`) | Python APIs the plugins call. | **Your Hostinger VPS** (Docker/systemd) |
| **Scheduler** (`scripts/agency-scheduler.mjs`) | A loop that calls the plugin workers every minute: email flows, WhatsApp inbox, Pinterest events, dashboard rollups. | **Your Hostinger VPS** (Docker) |

### 0.2 How Shopify works

- **Shopify store**: the client's back office at `https://admin.shopify.com/store/<name>`. It holds products, orders,
  customers, payments and checkout. The store address is `<name>.myshopify.com`. That address is `SHOP` in this guide.
- **Hydrogen storefront**: a custom React front end (our `apps/storefront`). It reads the store through the
  Storefront API and is hosted by Shopify on **Oxygen**. Deploy it with `shopify hydrogen deploy`.
- **Embedded app**: our `apps/admin`. Shopify loads it in an iframe inside the store admin.
  - Shopify only stores the app's **configuration**: name, URL, permissions (scopes), webhooks and extensions.
    Push that configuration with `shopify app deploy`.
  - The app's **server code runs on your VPS**.
- **Dev Dashboard** (`https://dev.shopify.com/dashboard`): where apps are created and managed in 2026. The Partner
  Dashboard (`partners.shopify.com`) is still used for your organization, development stores and App Store listings.
- **Custom distribution**: the app is installed on one client's store through a private install link. It is
  **never** listed in the Shopify App Store.
- **New in 2026**: a custom app installed on a store *outside your organization* must have an **IP allowlist** that
  contains your VPS IP. This applies to new installs from 2026-11-20 and to all installs from 2027-01-01
  ([Part 11.2](#112-ip-allowlist-and-protected-customer-data)).

### 0.3 How the Hostinger VPS works

- A **VPS** is a Linux server (we use Ubuntu 24.04) that you control over SSH.
- Hostinger's **hPanel** (`https://hpanel.hostinger.com`) is the web console. The **`hostinger` CLI** does the same
  from your terminal: VMs, SSH keys, firewall, snapshots and DNS.
- On the VPS:
  - **Docker** runs the admin app and agents.
  - **Caddy** answers HTTPS on ports 80/443 and gets TLS certificates automatically. It forwards each domain to the
    right container.
- One VPS can host many clients. Each client gets its own folder (`/srv/<slug>`), containers (`<slug>-admin`, …),
  ports and domains.

### 0.4 What "pushing a plugin" means here

A "plugin" is a feature of the client's admin app, such as Email marketing or WhatsApp Premium. It is not a separate
package you upload anywhere. To push one, do these three things:

1. **Code**: ship the admin app (with its tier's plugins) to the VPS as a Docker image (Part 10).
2. **Shopify config**: push the app's URL, scopes, webhooks and extensions with `shopify app deploy` (Part 11).
3. **Content and connection**:
   - Import the generated bundles (email flows, WhatsApp chatbot) in the admin's **Agent packages** page.
   - Enter the provider credentials in **Agents setup** (Part 11).

The plugin is then reachable from the client's Shopify admin: **Apps → \<your app\> → Plugins**.

### 0.5 The plugin tiers: one-time OR premium, never both

`create-client.sh <platform> "<name>" <one-time|premium>` decides the tier once per client:

| | One-time client | Premium client |
|---|---|---|
| Plugins listed in the admin | Email marketing, WhatsApp support, Pinterest Agent | Email Premium, WhatsApp Premium, Pinterest Premium |
| Shared **engines** (both tiers) | email ledger and receipts, WhatsApp connection + webhook + STOP/START + human inbox (`/app/whatsapp-inbox`), Pinterest connection + catalog feed | same engines |
| One-time-only features | native email flows + editor (`/app/email-editor`, `/app/email-automation`), back-in-stock/product-view signals, WhatsApp chatbot flow builder (`/app/whatsapp`), Pinterest launch workspace (`/app/pinterest-agent`) | **not present.** Premium journeys, campaigns and reviews replace them. |
| Code in the client repo (Shopify) | Engines + one-time plugins. **No premium code** (`scaffold.py --tier one-time` removes it). | Engines + premium plugins. **No one-time code** (`scaffold.py --tier premium` removes `features/email-marketing`, `features/whatsapp-support`, `features/pinterest-agent` and their routes, tests and docs). |
| Code in the client repo (WordPress) | `marketing-data`, `whatsapp-engine`, `pinterest-engine` + `email-automation`, `whatsapp-automation`, `pinterest-agent` | the same engines + `email-agent-premium`, `whatsapp-agent-premium`, `pinterest-agent-premium` (a mixed-tier composition fails validation) |
| Agency scheduler jobs | email, whatsapp, derive, pinterest, rollup | whatsapp, marketing, pinterest, rollup |
| VPS services | Admin app, Pinterest Agent API + scheduler, agency scheduler | Admin app, Email Premium API, WhatsApp Premium API, Pinterest Premium API, their cron jobs, agency scheduler |
| Where the tier is recorded | `apps/admin/app/features/plugin-dashboard/plugin-tier.ts`, `CLIENT_PLUGIN_TIER` in `scripts/agency-scheduler.mjs`, `context/project.json` (`tier`, `plugins`), `context/plugins.md`; WordPress: `"tier"` in `agency.config.json` | Same |

`create-client.sh` fails if the other tier's plugins are present or an engine is missing after scaffolding. The
template also has a boundary test (`tests/plugin-dashboard/tier-boundaries.test.ts`) that fails if premium, engine or
shared code imports one-time code. To change a client's tier later, re-create the client. Never copy the other
tier's files in by hand.

### 0.6 Placeholders used in this guide

Replace these everywhere. Set them in every new terminal so the commands work as written:

```bash
export AGENCY="$HOME/Desktop/agency"                 # this monorepo
export AGENCY_CLIENTS_DIR="$HOME/Desktop/clients"    # where client repos live (create-client.sh reads this)
export SLUG=acme                                     # short id for VPS folders, containers and the Pinterest tenant
export CLIENT="$AGENCY_CLIENTS_DIR/acme-shopify"     # the client repo create-client.sh printed
export SHOP=acme-store.myshopify.com                 # the client's real *.myshopify.com domain
export STORE_DOMAIN=acme.com                         # the client's public shop domain
export APP_DOMAIN=app.acme.com                       # admin app (all plugins) on the VPS
export PIN_DOMAIN=pinterest.acme.com                 # one-time: Pinterest Agent API on the VPS
export EP_DOMAIN=email-premium.acme.com              # premium: Email Premium API
export WP_DOMAIN=wa-premium.acme.com                 # premium: WhatsApp Premium API
export PP_DOMAIN=pin-premium.acme.com                # premium: Pinterest Premium API
export VPS_IP=203.0.113.10                           # from Part 9
export VM_ID=123456                                  # from Part 9
export ADMIN_PORT=3101                               # unique per client on the VPS (3101, 3102, …)
```

The agent domains can also live under your agency domain, for example `acme-app.youragency.com`. That way you
manage only one DNS zone.

---

## Part 1: One-time machine and account setup

### 1.1 Install the toolchain [Once]

- **Install Node 24, uv (Python), jq, the GitHub CLI and Caddy tools.** Caddy is optional locally; it is used for
  `caddy fmt` checks.
  ```bash
  brew install node@24 uv jq gh
  ```
- **Install Bun 1.3.14**, the version the boilerplates pin.
  ```bash
  curl -fsSL https://bun.sh/install | bash -s "bun-v1.3.14"
  ```
- **Install the Shopify CLI.**
  ```bash
  npm install -g @shopify/cli@latest
  ```
- **Install the Hostinger CLI.**
  ```bash
  brew install hostinger/tap/hostinger
  ```
- **Install the SEO agent as a global tool.** The `seo-audit` and `seo-fix` skills call it as `seo-agents`.
  ```bash
  uv tool install --editable "$AGENCY/agents/seo_agents"
  ```
- **Install Claude Code** if it isn't installed yet.
  ```bash
  npm install -g @anthropic-ai/claude-code
  ```
- **Check everything.** Each command should print a version.
  ```bash
  node -v && bun --version && uv --version && shopify version && hostinger --version && seo-agents doctor --json | head -5 && claude --version
  ```

### 1.2 Create your accounts [Once, Browser]

- **Shopify Partner account**
  1. Open `https://partners.shopify.com` → **Join now** and sign up with the agency email.
  2. Create your **Partner organization** (the agency name).
  3. Open `https://dev.shopify.com/dashboard` once to confirm the **Dev Dashboard** shows your organization.
- **Development store**, for testing every client before it touches the real store:
  1. Dev Dashboard → **Stores** → **Create store** (or Partner Dashboard → Stores → Add store → Development store).
  2. Note its `*.myshopify.com` domain. That is `SHOP` while you test.
- **Hostinger**: buy the VPS in [Part 9.1](#91-buy-the-vps-browser-once).
- **Provider accounts** used by the plugins: Resend, Meta for Developers, Pinterest Developers, and optionally
  OpenAI, OpenRouter, Google Cloud and DataForSEO. [Part 8](#part-8-third-party-credentials-step-by-step) has the
  exact steps.

### 1.3 Log the CLIs in [Once]

- **Shopify CLI login.** This opens a browser once.
  ```bash
  shopify auth login
  ```
- **Hostinger CLI login with an API token.**
  1. **[Browser]** Open `https://hpanel.hostinger.com/profile/api` → **Generate token**, give it a name and an expiry,
     and copy it.
  2. Save it. The command prompts for the token without echoing it.
  ```bash
  hostinger config set api_token && hostinger vps vm list
  ```

### 1.4 Create your approval key and runner key [Once]

The harness refuses to pass the concept, design, waiver and SEO-waiver gates until a human signs them. Approval
signing uses an SSH key that you register once.

- **Create a passphrase-protected approval key.** Use it only for approvals.
  ```bash
  ssh-keygen -t ed25519 -f ~/.ssh/agency_approver -C "approver@youragency"
  ```
- **Register the key in both boilerplates** so every new client trusts it. Commit this change.
  ```bash
  for b in shopify wordpress; do echo "approver@youragency namespaces=\"agency-approval\" $(cut -d' ' -f1,2 ~/.ssh/agency_approver.pub)" >> "$AGENCY/boilerplate/$b-boilerplate/.agents/harness/approvers.allowed_signers"; done
  ```
- **Create the runner key** that the visual-QA stage uses to sign browser observations.
  ```bash
  python3 "$AGENCY/boilerplate/shopify-boilerplate/.agents/harness/cli.py" runner-key --init    # writes ~/.config/agency/runner.key
  ```
- **Create an SSH key for logging in to servers**, if you don't have one.
  ```bash
  [ -f ~/.ssh/id_ed25519 ] || ssh-keygen -t ed25519 -C "you@youragency"
  ```

### 1.5 Check the boilerplates are healthy [Once, and after every boilerplate change]

- **Run the boilerplate and create-client tests.** This includes real exports of all four platform/tier
  combinations.
  ```bash
  cd "$AGENCY/boilerplate" && python3 -m unittest discover -s tests
  ```
- **Run the harness tests in both boilerplates.**
  ```bash
  for b in shopify wordpress; do (cd "$AGENCY/boilerplate/$b-boilerplate" && python3 -m unittest discover -s .agents/harness -p "test_*.py"); done
  ```
- **Check the vendored contracts are in sync** after you change anything in `agents/contracts`.
  ```bash
  node "$AGENCY/agents/contracts/sync.mjs" --check || node "$AGENCY/agents/contracts/sync.mjs"
  ```

---

## Part 2: Create a new client from the boilerplate (one-time or premium)

- **Choose the platform, the client name and the tier.** The script copies **only that tier's plugins**, prepares
  `context/`, links the skills for Claude Code, Codex and OpenCode, and commits.
  ```bash
  cd "$AGENCY/boilerplate" && ./create-client.sh shopify "Acme Furniture" one-time     # or: premium
  ```
- **Optional: ship starter email/WhatsApp packages with the client** (see Part 6 for how to create them).
  ```bash
  ./create-client.sh shopify "Acme Furniture" premium --agent-packages "$HOME/agency-packages/acme"   # reads {email,whatsapp}/*.bundle.json
  ```
- **Go to the new client and point `CLIENT` at it.** The script prints the path, `<slug>-<platform>`.
  ```bash
  export CLIENT="$AGENCY_CLIENTS_DIR/acme-furniture-shopify" && cd "$CLIENT"
  ```
- **Check the tier.** Expect `one-time` or `premium` and the matching three plugins.
  ```bash
  jq '{tier, plugins}' context/project.json && tail -1 apps/admin/app/features/plugin-dashboard/plugin-tier.ts
  ```
- **Install dependencies.**
  ```bash
  bun install --frozen-lockfile
  ```
- **Prepare the admin database and check the build** before any design work.
  ```bash
  (cd apps/admin && cp .env.example .env && bun run setup) && bun run typecheck && bun run build && bun test tests
  ```
- **Check the harness state.** Every stage should be `pending`.
  ```bash
  python3 .agents/harness/cli.py status
  ```
- **Optional: put the client on GitHub** as a private repo. The harness never pushes; you do.
  ```bash
  gh repo create "youragency/$(basename "$CLIENT")" --private --source . --push
  ```

What the client folder contains:

```
apps/storefront/    Hydrogen storefront (built by the harness from your inputs)
apps/admin/         Embedded Shopify app: plugin library, Agents dashboard, setup, this tier's plugins
packages/           Shared commerce, components, design tokens, verify (browser gates)
scripts/            Catalog import, agency scheduler, dashboard preview
contracts/agency/   Runtime contracts for email and WhatsApp bundles
context/            YOUR inputs + every harness output (requirements, design, evidence, SEO)
.agents/harness/    Harness CLI and rules · .agents/skills/ the ecom-* and seo-* skills
.claude/skills/     Links so Claude Code sees the skills
```

---

## Part 3: The data and references you must provide

Put everything inside the client's `context/`. Never put passwords or API keys in these files; credentials go into
env files and the admin's encrypted **Agents setup** (Parts 7–11).

### 3.1 Required inputs

| # | Input | Where it goes | How to produce it |
|---|---|---|---|
| 1 | **The complete client brief / onboarding answers** | `context/intake/onboarding.md` | Export it from the agency admin (`website/admin` → client → **Copy Onboarding**) and paste it in whole. Keep question IDs, unanswered items and the date. |
| 2 | **Design guidance** | `context/intake/guidelines.md` (pre-filled template) | Fill each section: identity and scope, customer and buying journey, art direction, visual system, pages and interactions, asset brief, catalog rules, content and integrations, responsive/accessibility/performance, completion, known unknowns. Write `Unknown` or `Agent proposes` when you have no answer. |
| 3 | **Reference websites** (competitors and inspiration) | `context/assets/moodboard/references/urls.json` | Copy `.agents/harness/templates/reference-urls.example.json`. List at least 5 direct competitors and 3 aspirational sites, plus every competitor named in the brief. |
| 4 | **Real products** (for a product store) | `context/data/products/<product-id>/metadata.json` + `images/` | Copy `context/data/product-template/` per product. Required fields: `schema_version: 1`; `id` (equal to the folder name); `title`; `type` (physical, digital, service, subscription, bundle or booking); `currency` (3-letter code, e.g. `INR`); `variants[]` with `id`, a unique `sku` and a decimal-string `price` (e.g. `"4999.00"`). Each `media[]` entry needs a `path` and an `alt`. |

### 3.2 Strongly recommended (missing items become explicit launch blockers)

| Input | Where it goes |
|---|---|
| Logos (SVG + PNG), fonts (with license), brand photos and videos | `context/assets/brand/{logos,fonts,images,videos}/` |
| Screenshots of liked and disliked designs, wireframes | `context/assets/moodboard/{references,wireframes}/` (record each file's role in `guidelines.md` §3) |
| Policies (shipping, returns, privacy, terms), About copy, FAQ | Attach under `context/intake/` and list them in `onboarding.md` → "Other source documents" |
| Domain name and who controls its DNS | `onboarding.md` → "Confirmed launch scope" |
| Business facts for the plugins: sender name and email, postal address (needed for email compliance), WhatsApp business number, Pinterest business account, opening hours, time zone, currency | `onboarding.md` and `guidelines.md` §8 |

### 3.3 Create the reference file from the CLI

- **Copy the example and edit it.** Each entry has `id`, `name`, `url`, `kind` (`competitor` or `aspirational`),
  `study_focus` and `priority`.
  ```bash
  cp .agents/harness/templates/reference-urls.example.json context/assets/moodboard/references/urls.json && ${EDITOR:-nano} context/assets/moodboard/references/urls.json
  ```
- **Add a product from the template.** Repeat this for every product.
  ```bash
  cp -R context/data/product-template "context/data/products/chair-001" && ${EDITOR:-nano} context/data/products/chair-001/metadata.json
  ```
- **Validate the catalog before the build** (`passed`, or `prototype` if you only have sample data).
  ```bash
  bun run harness:content && python3 .agents/harness/cli.py validate
  ```
- **Commit the inputs**, so the harness can track any later changes to them.
  ```bash
  git add context && git commit -m "Add client inputs"
  ```

---

## Part 4: Build the application with Claude Code and the harness

### 4.1 Start Claude Code in the client folder

- **Open Claude Code at the client root.** Do not open it from `boilerplate/`, or the client's skills won't load.
  ```bash
  cd "$CLIENT" && claude
  ```
- **[Claude Code] Master prompt.** Paste this as the first message:

  > Read AGENTS.md, .agents/harness/README.md, .agents/harness/WORKFLOW.md and .agents/harness/THREE-INPUTS.md.
  > Build this client's complete application from context/ using the ecom skills in order: intake, research,
  > catalog, scope, marketplace, scaffold (already scaffolded: verify only), concept, design, assets, admin-model,
  > plan, then test → implement → review per slice, visual-qa, verify, seo, release.
  > Rules: preserve every answer and Unknown in my inputs; never invent prices, specs or policies; use only this
  > client's plugin tier from context/plugins.md; show me the three concept directions and the design before
  > building; stop and tell me the exact command whenever a stage needs my signed approval; record evidence
  > and checkpoints for every stage; use parallel workers for independent slices.

- **[Claude Code] Resume prompt** for every new session or after `/clear`:

  > Use ecom-resume, read context, and continue the next ready task.

- **[Claude Code] After you change any input or code by hand:**

  > Use ecom-reconcile, then continue the next ready task.

### 4.2 The stages, what each needs, and your stop points

You can let the master prompt run everything, or call each skill directly (`/ecom-intake`, `/ecom-research`, …).

| # | Stage / skill | What it does | Your action / gate |
|---|---|---|---|
| 1 | `/ecom-explode` | Indexes the repo for fast retrieval | none (`bun run harness:scan`) |
| 2 | `/ecom-intake` | Reads every input; writes requirements, questions, coverage | **Answer `context/questions.md`**, then say "questions answered, continue" |
| 3 | `/ecom-research` | Researches the company and competitors, crawls every reference site, writes category conventions | If a site can't be crawled: sign a waiver (4.3) |
| 4 | `/ecom-catalog` | Validates products and media and plans the Shopify import | Fix any reported product errors |
| 5 | `/ecom-scope` | Maps every requirement to Shopify, apps or custom work | Review `context/feature-matrix.json` |
| 6 | `/ecom-marketplace` | Picks the least-cost compatible Shopify apps | Approve any paid app |
| 7 | `/ecom-scaffold` | Checks the client workspace (it already exists) | none |
| 8 | `/ecom-concept` | Builds **3 real concept directions** for the home page and PDP | Open them (4.4), pick one, **sign the concept approval** (4.3) |
| 9 | `/ecom-design` | Builds the signature design layer, tokens, page map and asset plan | Review it, then **sign the design approval** (4.3) |
| 10 | `/ecom-assets` | Generates art-directed images with the image agent; product photos stay factual | Review `context/media/` |
| 11 | `/ecom-admin-model` | Makes content, design and settings editable from the Shopify admin (no code edits) | none |
| 12 | `/ecom-plan` | Builds the test plan and task graph | none |
| 13 | `/ecom-test` → `/ecom-implement` → `/ecom-review` | Red tests, then code, then an independent review, per slice | none |
| 14 | `/ecom-visual-qa` | Captures the real storefront, has a vision model judge it, fails starter look-alikes (up to 3 fix rounds) | Needs the runner key (1.4) |
| 15 | `/ecom-verify` | Checks customer journeys, plugins and admin editability; runs Lighthouse | none |
| 16 | `/seo-audit` + `/seo-fix` | SEO (Part 5) | Review the diff, or **sign an SEO waiver** |
| 17 | `/ecom-release` | Writes the release manifest, runbook and client-admin guide | Then follow Parts 7–13 of this guide |

### 4.3 Sign the approvals (you, never the agent)

- **See what still needs a signature.**
  ```bash
  python3 .agents/harness/cli.py status && python3 .agents/harness/cli.py waiver-subjects
  ```
- **Approve the concept.** Claude prints the exact `--subject-hash`; paste it.
  ```bash
  python3 .agents/harness/cli.py approve --reviewer "approver@youragency" --key ~/.ssh/agency_approver --subject-hash <concept_subject_hash> --out context/evidence/concept-approval.json
  ```
- **Approve the design.**
  ```bash
  python3 .agents/harness/cli.py approve --design --reviewer "approver@youragency" --key ~/.ssh/agency_approver
  ```
- **Waive a reference site that cannot be crawled** (one command per site ID).
  ```bash
  python3 .agents/harness/cli.py approve --waiver <site_id> --reviewer "approver@youragency" --key ~/.ssh/agency_approver
  ```
- **Waive the SEO gate.** Do this only if you deliberately ship without passing it.
  ```bash
  python3 .agents/harness/cli.py approve --seo-waiver --reviewer "approver@youragency" --key ~/.ssh/agency_approver
  ```

### 4.4 Look at the work while it is being built

- **Run the storefront locally with the prototype catalog** and open `http://localhost:3000`. Concepts are at
  `/design-preview?direction=<id>&page=home` (or `page=pdp`).
  ```bash
  cd "$CLIENT/apps/storefront" && bun run dev
  ```
- **Preview the admin dashboard and plugins without Shopify**, using local fixtures.
  ```bash
  cd "$CLIENT" && bun run preview:dashboard
  ```
- **Check overall progress.**
  ```bash
  python3 .agents/harness/cli.py status
  ```
- **Run the full quality gate** before you move on to SEO and deploy.
  ```bash
  bun run typecheck && bun run build && bun test tests && python3 .agents/harness/cli.py validate-readiness --launch
  ```
- **Commit after every approved stage.** The harness doesn't commit for you.
  ```bash
  git add -A && git commit -m "Harness: <stage> passed"
  ```

---

## Part 5: SEO (audit, fix and Search Console)

The SEO engine (`agents/seo_agents`) runs **locally against the client repo**. It writes reports to
`context/seo/` and applies fixes only in your working tree, on a new branch. It never commits, never opens a PR and
never writes to the Shopify admin.

### 5.1 Optional data providers [Once]

Without these, the audit still runs but has no search volumes or rankings. Each provider turns on automatically as
soon as its keys are present.

- **Create the SEO agent's private env file.** Use this file, never the client's `.env`.
  ```bash
  mkdir -p ~/.config/seo-agents && touch ~/.config/seo-agents/.env && chmod 600 ~/.config/seo-agents/.env && ${EDITOR:-nano} ~/.config/seo-agents/.env
  ```
- **Keys you can add**, one per line, `KEY=value`:
  - `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`: keyword volumes, SERP and rankings (Part 8.6)
  - `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN`, `GSC_SITE_URL`: real Search Console data (Part 8.7)
  - `PAGESPEED_API_KEY`, `CRUX_API_KEY`: field speed data
  - `OPENROUTER_API_KEY`: only if you want the engine to call a model itself instead of Claude Code
- **Check which providers are active.**
  ```bash
  seo-agents doctor --json
  ```

### 5.2 Audit (read-only)

- **[Claude Code] Run the audit skill** from the client folder:

  > SEO audit . — answer every model task, then show me the report with each issue, its solution and the exact fix.

- **Same thing from the CLI, without Claude Code.** Here the `claude` CLI answers the model tasks.
  ```bash
  cd "$CLIENT" && seo-agents local . --llm claude_cli --build --render --json > /dev/null; cat context/seo/summary.md
  ```
- **If the exit code is 3**, model tasks are waiting in `context/seo/tasks/`. Answer them (the skill does this),
  then check:
  ```bash
  seo-agents tasks check .
  ```
- **Read the report**, which lists every issue with its change id (`chg_…`).
  ```bash
  less context/seo/report.md
  ```
- **Run the harness SEO gate.** Defaults: Lighthouse SEO ≥ 0.95, performance ≥ 0.80, no hard-coded catalog data,
  click depth ≤ 3.
  ```bash
  python3 .agents/harness/cli.py validate-seo
  ```

### 5.3 Fix

- **Start from a clean tree.** Commit or stash first; the fix refuses to run on a dirty tree.
  ```bash
  git status --short && git add -A && git commit -m "Before SEO fix" || true
  ```
- **[Claude Code] Apply the fixes you approve:**

  > seo-fix . --only chg_aaa,chg_bbb — dry run first, then apply, re-audit and record the verdicts.

- **Same from the CLI.** This creates branch `seo/enhancement-<timestamp>` and leaves the edits uncommitted.
  ```bash
  seo-agents fix . --only chg_aaa,chg_bbb --dry-run && seo-agents fix . --only chg_aaa,chg_bbb
  ```
- **Review exactly what changed.**
  ```bash
  git diff --stat && git diff
  ```
- **Re-audit and record which fixes worked.** This feeds the agent's lessons for next time.
  ```bash
  seo-agents local . --llm claude_cli --json > /dev/null; seo-agents verdict --from-fix-run latest --root .
  ```
- **Enter the admin-only values yourself**: SEO titles and descriptions stored in Shopify, redirects, collection
  texts. The agent lists them; enter them in **Shopify admin → Products / Collections → Search engine listing**, and
  **Settings → Navigation → URL redirects**.
  ```bash
  ls context/seo/admin-migration/ && cat context/seo/admin-migration/*.md
  ```
- **Commit the SEO changes, merge them, and pass the harness checkpoint.**
  ```bash
  git add -A && git commit -m "SEO fixes" && git checkout - && git merge --no-ff - && python3 .agents/harness/cli.py checkpoint --stage seo --status passed
  ```

### 5.4 After the site is live (Part 12)

- **Audit the live site** with real rendering and speed data.
  ```bash
  seo-agents local . --site-url "https://$STORE_DOMAIN" --render --llm claude_cli
  ```
- **Submit the sitemap and verify the domain in Search Console** (Part 8.7).
- **Re-run the audit monthly.** It flags stale pages and pages that miss search intent.
  ```bash
  seo-agents local . --site-url "https://$STORE_DOMAIN" --render --llm claude_cli && seo-agents retro .
  ```

---

## Part 6: Generate the plugin content (Email, WhatsApp, Pinterest)

The email and WhatsApp plugins run **packages** that you generate offline with their agents. The client imports each
package as a draft, reviews it and publishes it. Nothing sends until the client turns it on.

Which packages a tier uses:
- **One-time:** the email flow bundle (6.1) and the WhatsApp chatbot bundle (6.2).
- **Premium:** neither. Email Premium builds journeys and campaigns in its own service, and WhatsApp Premium works
  from the shared inbox. Skip to Part 7.

### 6.1 Email flows (email_agent, one-time tier)

- **Set up the email kit** [Once]. This installs Playwright and Python, and links its skills.
  ```bash
  cd "$AGENCY/agents/email_agent" && (cd kit && npm ci) && node kit/cli.mjs setup
  ```
- **Start a store project** from the client's live or local URL.
  ```bash
  node kit/cli.mjs init "$SLUG" --url "https://$STORE_DOMAIN" && node kit/cli.mjs snapshot --store "$SLUG" --url "https://$STORE_DOMAIN"
  ```
- **[Claude Code] Generate the package.** Open `claude` in `agents/email_agent` and paste:

  > Use the ecommerce-email-automation skill for store <SLUG>. Read the client brief at <CLIENT>/context/intake/onboarding.md, build the full automation set (welcome, abandoned cart, browse, post-purchase, win-back), validate every stage, and export the plugin bundle.

- **Validate and export the bundle.**
  ```bash
  node kit/cli.mjs validate runtime --store "$SLUG" && node kit/cli.mjs export-plugin --store "$SLUG" --only-passing
  ```
- **Collect the bundle** for this client. Upload it in Part 11, or pass the folder to `create-client.sh --agent-packages`.
  ```bash
  mkdir -p "$HOME/agency-packages/$SLUG/email" && cp "outputs/$SLUG/export/agency-email-bundle.json" "$HOME/agency-packages/$SLUG/email/$SLUG.bundle.json"
  ```

### 6.2 WhatsApp chatbot (whatsapp_agent, one-time tier)

- **Set up the WhatsApp kit** [Once] and create the client project.
  ```bash
  cd "$AGENCY/agents/whatsapp_agent" && node kit/cli.mjs setup && node kit/cli.mjs init "$SLUG"
  ```
- **[Claude Code] Author the flow.** Open `claude` in `agents/whatsapp_agent` and paste:

  > Build the WhatsApp support chatbot for client <SLUG> from outputs/<SLUG>/brief.md and <CLIENT>/context/intake/onboarding.md: menus, order status, FAQs, human handoff, STOP/START handling and approved templates. Validate and simulate it.

- **Validate, simulate and export** for Shopify.
  ```bash
  node kit/cli.mjs validate --client "$SLUG" && node kit/cli.mjs simulate --client "$SLUG" && node kit/cli.mjs export --client "$SLUG" --target shopify
  ```
- **Collect the bundle.**
  ```bash
  mkdir -p "$HOME/agency-packages/$SLUG/whatsapp" && cp outputs/"$SLUG"/handoff/shopify/*/whatsapp-runtime-bundle.json "$HOME/agency-packages/$SLUG/whatsapp/$SLUG.bundle.json"
  ```

### 6.3 Pinterest (no bundle)

Pinterest content (boards, Pins, calendar) is produced **by the Pinterest service** after it is connected (Parts 10
and 11). There is nothing to generate offline.

---

## Part 7: Connect Shopify and the plugins locally

Do this on the **development store** first. Production repeats it against the VPS URL in Part 11.

### 7.1 Create the Shopify app for this client

- **Create the app and link it.** Choose **Create a new app** and name it, for example "Acme Agency". This fills
  `client_id` in `shopify.app.toml`.
  ```bash
  cd "$CLIENT/apps/admin" && shopify app config link
  ```
- **Create the local `.env` with a strong encryption key.** Back this key up in your password manager: every secret
  the client saves in the admin is encrypted with it.
  ```bash
  cp -n .env.example .env; KEY=$(openssl rand -base64 32); sed -i '' "s|^AGENCY_SETTINGS_ENCRYPTION_KEY=.*|AGENCY_SETTINGS_ENCRYPTION_KEY=$KEY|" .env && echo "PINTEREST_AGENT_ALLOW_LOCAL_HTTP=1" >> .env && echo "KEY: $KEY"
  ```
- **Create the database.**
  ```bash
  bun run setup
  ```
- **Start the app against the dev store.** The CLI opens a tunnel and prints a preview URL.
  ```bash
  shopify app dev --store "$SHOP"
  ```
- **[Browser] Install it.** Press `p` in the dev terminal → approve the install → the app opens inside the store admin.
- **[Browser] Add this tier's plugins.**
  1. In the app, open **Plugins** (`/app/plugins`).
  2. Click **Add** on each of the three plugins. Only this client's tier is listed.

### 7.2 Put the products into Shopify

- **Make sure the import can find a token.** The installed app's offline session is used automatically. Expect one
  row for your store.
  ```bash
  cd "$CLIENT" && sqlite3 apps/admin/prisma/dev.sqlite "SELECT shop, isOnline, scope FROM Session;"
  ```
- **Run the read-only preflight**: scopes, locations, channels and image files.
  ```bash
  node scripts/shopify-catalog-import.mjs preflight --shop "$SHOP"
  ```
- **Create the product spec fields, do a dry run, then import one product.**
  ```bash
  node scripts/shopify-catalog-import.mjs definitions --shop "$SHOP" && node scripts/shopify-catalog-import.mjs plan --shop "$SHOP" && node scripts/shopify-catalog-import.mjs import --shop "$SHOP" --only <PRODUCT-ID>
  ```
- **Import everything, create the collections, publish to the storefront channel (still DRAFT), and verify.** Rerun
  any command safely if it stops; finished products are skipped.
  ```bash
  node scripts/shopify-catalog-import.mjs import --shop "$SHOP" && node scripts/shopify-catalog-import.mjs collections --shop "$SHOP" && node scripts/shopify-catalog-import.mjs publish --shop "$SHOP" && node scripts/shopify-catalog-import.mjs verify --shop "$SHOP"
  ```
- **If there is no offline session**, use a pasted token. See [Appendix A](#appendix-a-troubleshooting) → "No token".

### 7.3 Connect the storefront to the store

- **Link the Hydrogen storefront** (choose "Create a new storefront") and pull its tokens.
  ```bash
  cd "$CLIENT/apps/storefront" && shopify hydrogen link --storefront "Acme" && shopify hydrogen env pull
  ```
- **Add a session secret and turn the prototype catalog off.**
  ```bash
  echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env && sed -i '' '/PROTOTYPE_CATALOG/d' .env
  ```
- **Run it and click through product → cart → checkout.**
  ```bash
  bun run dev
  ```

### 7.4 Try each plugin locally

- **One-time Pinterest service, local run.** It needs the config from Part 10.3, created locally first.
  ```bash
  cd "$AGENCY/agents/pinterest_agent" && uv sync --frozen --extra dev && uv run --frozen pinterest-launch-api --connections ~/"$SLUG"-pinterest-config/service-connections.json --port 8093
  ```
- **Run the scheduler once without sending anything.** Get the secret from **Agents setup → Scheduler**. The jobs
  follow the client's tier (one-time: `email whatsapp derive pinterest rollup`; premium: `whatsapp marketing
  pinterest rollup`).
  ```bash
  cd "$CLIENT" && AGENCY_APP_URL=<tunnel-url> AGENCY_SHOP="$SHOP" AGENCY_SCHEDULER_SECRET=<secret> node scripts/agency-scheduler.mjs whatsapp rollup --dry-run
  ```
- **Enter the credentials** from Part 8 as described in Part 11.3. Use the tunnel URL instead of `https://$APP_DOMAIN`.

---

## Part 8: Third-party credentials (step by step)

Store every value in your password manager. Where each value goes is listed in Part 11.3.

### 8.1 Resend (email sending, both tiers)

1. **[Browser]** `https://resend.com` → sign up → **API Keys** → **Create API key** → permission **Sending access** →
   copy `re_…`.
2. **Add the sending domain.** A subdomain such as `mail.acme.com` protects the main domain's reputation. The
   response lists the DNS records to add.
   ```bash
   export RESEND_API_KEY=re_xxx; curl -s -X POST https://api.resend.com/domains -H "Authorization: Bearer $RESEND_API_KEY" -H "Content-Type: application/json" -d '{"name":"mail.acme.com","region":"eu-west-1"}' | jq
   ```
3. **Add the records it returned.** These are DKIM `TXT resend._domainkey…`, `MX send…` → `feedback-smtp.<region>.amazonses.com` (priority 10), and `TXT send…` → `v=spf1 include:amazonses.com ~all`. Also add a DMARC record.
   If the domain is at Hostinger, use Part 9.4. Otherwise add them at the client's DNS host.
   ```bash
   echo 'TXT _dmarc.mail  "v=DMARC1; p=none; rua=mailto:dmarc@acme.com"'
   ```
4. **Verify the domain**, then poll until its status is `verified`.
   ```bash
   DID=$(curl -s https://api.resend.com/domains -H "Authorization: Bearer $RESEND_API_KEY" | jq -r '.data[0].id'); curl -s -X POST https://api.resend.com/domains/$DID/verify -H "Authorization: Bearer $RESEND_API_KEY"; curl -s https://api.resend.com/domains/$DID -H "Authorization: Bearer $RESEND_API_KEY" | jq .status
   ```
5. **Create the delivery webhook for the admin app.** The response contains `signing_secret` (`whsec_…`) only once;
   save it.
   ```bash
   curl -s -X POST https://api.resend.com/webhooks -H "Authorization: Bearer $RESEND_API_KEY" -H "Content-Type: application/json" -d "{\"endpoint\":\"https://$APP_DOMAIN/api/email-automation/receipts?shop=$SHOP\",\"events\":[\"email.sent\",\"email.delivered\",\"email.delivery_delayed\",\"email.opened\",\"email.clicked\",\"email.bounced\",\"email.complained\",\"email.failed\",\"email.suppressed\"]}" | jq
   ```
6. **Premium only: create a second webhook** for the Email Premium service.
   ```bash
   curl -s -X POST https://api.resend.com/webhooks -H "Authorization: Bearer $RESEND_API_KEY" -H "Content-Type: application/json" -d "{\"endpoint\":\"https://$EP_DOMAIN/v1/webhooks/resend/$SLUG\",\"events\":[\"email.delivered\",\"email.bounced\",\"email.complained\",\"email.failed\",\"email.opened\",\"email.clicked\"]}" | jq
   ```

### 8.2 Meta WhatsApp Cloud API (WhatsApp, both tiers)

1. **[Browser] Business portfolio.** Go to `https://business.facebook.com`, create or select the client's business
   portfolio, and add a payment method under **Billing**.
2. **[Browser] App.**
   1. Go to `https://developers.facebook.com` → **My Apps** → **Create App**.
   2. Choose the use case **Connect with customers through WhatsApp**, pick the business portfolio and click
      **Create**.
   3. Open **Start using the API** → **API Setup** and connect or create the WhatsApp **Messaging account (WABA)**.
3. **[Browser] Production phone number.**
   1. In **WhatsApp Manager** → **Phone numbers** → **Add phone number**, enter the client's number, which must not
      be on any WhatsApp app.
   2. Verify it by SMS or voice.
   3. Set the display name; it needs approval.
4. **Register the number** with a 6-digit two-step PIN of your choice. Keep the PIN.
   ```bash
   curl -s -X POST "https://graph.facebook.com/v27.0/$PHONE_NUMBER_ID/register" -H "Authorization: Bearer $WA_TOKEN" -H "Content-Type: application/json" -d '{"messaging_product":"whatsapp","pin":"123456"}'
   ```
5. **[Browser] Permanent token.**
   1. Go to `https://business.facebook.com/settings` → **Users → System users** → **Add**, with the **Admin** role.
   2. Click **Assign assets** → **Apps** → your app → **Manage app (full control)**. Also assign the WABA with full
      control.
   3. Click **Generate token** → pick the app → choose an expiry (choose "Never" if offered *(check)*).
   4. Tick `business_management`, `whatsapp_business_management` and `whatsapp_business_messaging`.
   5. Copy the token `EAAG…`.
6. **[Browser] App secret.** In the App Dashboard → **App settings → Basic**, copy the **App ID** and **App secret**.
7. **Check that the token sees the number.** This prints the phone-number ID and WABA details.
   ```bash
   export WA_TOKEN=EAAG...; export WABA_ID=1234567890; curl -s "https://graph.facebook.com/v27.0/$WABA_ID/phone_numbers" -H "Authorization: Bearer $WA_TOKEN" | jq
   ```
8. **[Browser] Business verification.** Go to Business settings → **Security center** → **Start verification**.
   Without it the number can only message 250 customers a day.
9. Webhooks and template approval are done in Part 11.3, once the admin app has a public URL.

### 8.3 Pinterest (one-time: Pinterest Agent; premium: Pinterest Premium)

1. **[Browser]** Convert or create the client's **Pinterest business account** and verify its email.
2. **[Browser]** Go to `https://developers.pinterest.com` → **My apps** → accept the terms → **Connect app**. Pick a
   name with no "Pinterest" in it, then submit for **Trial access** and wait for the approval email.
3. **[Browser]** Open the app and copy the **App ID** and **App secret**.
   - One-time tier: add the redirect URI `https://$APP_DOMAIN/pinterest/oauth/callback`, plus your tunnel URL for
     local tests.
4. **[Browser] Upgrade to Standard access** before going live; trial Pins are visible only to you.
   1. Go to My apps → **Upgrade**.
   2. Describe the use case and link the privacy policy.
   3. Upload a short demo video of the OAuth flow.
   - Review takes weeks, so start early.
5. **Premium tier only: a static access token** for the Premium service. It needs these scopes: `boards:read`,
   `boards:write`, `pins:read`, `pins:write`, `user_accounts:read` and `catalogs:read`. Generate it in the app's
   page → **Generate token** *(check)*, or through the OAuth flow.
6. **Claim the website** so Pins link to the store. **[Browser]** Pinterest → **Settings → Claimed accounts →
   Websites → Claim**, and pick the **TXT/HTML tag** option. Then add the record with Part 9.4 or at the client's DNS
   host.

### 8.4 AI providers (premium services)

- **OpenAI** (Email Premium and WhatsApp Premium reasoning):
  1. **[Browser]** `https://platform.openai.com` → **API keys** → **Create new secret key**.
  2. Copy `sk-…`.
  3. Set a monthly budget under **Limits**.
- **OpenRouter** (Pinterest weekly/monthly strategy; optional for SEO):
  1. **[Browser]** `https://openrouter.ai` → **Keys** → **Create key**.
  2. Copy it.
  3. Add credits.

### 8.5 Shopify Admin token for the premium services (premium only)

The Email Premium and WhatsApp Premium services read customers, orders and inventory **directly** from Shopify, so
they need a read-only Admin API token.

- **[Browser]** Dev Dashboard → **Apps** → **Create app**, named for example "Acme Premium Reader":
  1. **Configuration**: give it read-only scopes: `read_customers`, `read_orders`, `read_products` and
     `read_inventory`.
  2. **Release** it.
  3. Install it on the client's store using a custom distribution link.
  4. Copy the Admin API access token (`shpat_…`), which is shown once.
- **Check the token** without printing it.
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" "https://$SHOP/admin/api/2026-10/shop.json" -H "X-Shopify-Access-Token: $SHOPIFY_ADMIN_TOKEN"   # 200
  ```

### 8.6 DataForSEO (optional, SEO)

1. **[Browser]** `https://app.dataforseo.com` → sign up → **API Access**.
2. Copy the **API login** and **API password**. The API password is not your account password and is hidden after
   24 h; use **Send by e-mail** to get it again.
3. Put both values in `~/.config/seo-agents/.env` as `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD`.

### 8.7 Google Search Console (after go-live)

1. **[Browser]** Go to `https://search.google.com/search-console` → **Add property** → **Domain** → type
   `$STORE_DOMAIN` → copy the `google-site-verification=…` TXT value.
2. **Add the TXT record at the root**, using Part 9.4 or the client's DNS host, then click **Verify**.
3. **Submit the sitemap.** First confirm the URL your storefront serves.
   ```bash
   curl -sI "https://$STORE_DOMAIN/sitemap.xml" | head -1
   ```
   **[Browser]** Go to Search Console → **Sitemaps** → enter `sitemap.xml` → **Submit**.
   Or do it from the CLI with a token that has the `webmasters` scope:
   ```bash
   gcloud auth application-default login --scopes=https://www.googleapis.com/auth/webmasters,https://www.googleapis.com/auth/cloud-platform && curl -s -X PUT -H "Authorization: Bearer $(gcloud auth application-default print-access-token)" "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3A$STORE_DOMAIN/sitemaps/https%3A%2F%2F$STORE_DOMAIN%2Fsitemap.xml"
   ```
4. **For the SEO agent's GSC data** (`GSC_*` keys):
   1. **[Browser]** Go to Google Cloud console → **APIs & Services** → enable the **Search Console API** →
      **Credentials** → **Create OAuth client ID** (Desktop).
   2. Copy the client ID and secret.
   3. Get a refresh token once with the OAuth flow, for example the OAuth 2.0 Playground with your client ID and
      scope `https://www.googleapis.com/auth/webmasters.readonly`.
   4. Put `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN` and `GSC_SITE_URL=sc-domain:$STORE_DOMAIN` in
      `~/.config/seo-agents/.env`.

---

## Part 9: Prepare the Hostinger VPS from the CLI

### 9.1 Buy the VPS [Browser, once]

1. hPanel → **VPS** → **Get new VPS**. Choose **KVM 2** (2 vCPU, 8 GB) for a few clients, or **KVM 4** for more than 5.
2. Choose the OS **Ubuntu 24.04** (plain; we install Docker ourselves), a data center near the client's customers,
   and a root password.
3. Turn **automatic weekly backups** on.

### 9.2 Find the VM and attach your SSH key

- **List your VMs.** Note the ID.
  ```bash
  hostinger vps vm list
  ```
- **Get the VM's public IP** (check the JSON field name the first time).
  ```bash
  hostinger vps vm get "$VM_ID" -o json | jq '.ipv4'
  ```
- **Attach your SSH public key for root login.**
  ```bash
  hostinger vps ssh-keys add-virtual-machine "$VM_ID" --keys "$(cat ~/.ssh/id_ed25519.pub)"
  ```
- **Set a hostname.**
  ```bash
  hostinger vps vm set-hostname "$VM_ID" --hostname vps1.youragency.com --wait
  ```

### 9.3 Firewall (Hostinger level)

The Hostinger firewall drops everything not allowed, so open SSH, HTTP and HTTPS:

- **Create a firewall and its rules.** Use `hostinger vps firewall create-rule --help` to confirm the flags.
  ```bash
  FW=$(hostinger vps firewall create --name web -o json | jq -r '.id'); for p in 22 80 443; do hostinger vps firewall create-rule "$FW" --port $p --protocol TCP --source any --source-detail any; done
  ```
- **Activate it on the VM.** Run `sync` after every later rule change.
  ```bash
  hostinger vps firewall activate "$FW" "$VM_ID" && hostinger vps firewall sync "$FW" "$VM_ID"
  ```

### 9.4 DNS records

This applies **if the domain's DNS is at Hostinger**. Otherwise add the same records at the client's DNS host
(GoDaddy, Cloudflare, …).

- **Write the records** for this client's VPS domains. Only include the agent domains its tier uses.
  ```bash
  cat > /tmp/zone.json <<EOF
  [{"name":"app","type":"A","ttl":300,"records":[{"content":"$VPS_IP"}]},
   {"name":"pinterest","type":"A","ttl":300,"records":[{"content":"$VPS_IP"}]},
   {"name":"email-premium","type":"A","ttl":300,"records":[{"content":"$VPS_IP"}]},
   {"name":"wa-premium","type":"A","ttl":300,"records":[{"content":"$VPS_IP"}]},
   {"name":"pin-premium","type":"A","ttl":300,"records":[{"content":"$VPS_IP"}]}]
  EOF
  ```
- **Preview the request, then apply it without overwriting other records.**
  ```bash
  hostinger dns records update "$STORE_DOMAIN" --zone @/tmp/zone.json --overwrite=false --dry-run && hostinger dns records update "$STORE_DOMAIN" --zone @/tmp/zone.json --overwrite=false
  ```
- **Add TXT/MX records the same way**: Resend DKIM/SPF/MX, DMARC, Google and Pinterest verification. Each is one
  object `{"name":"…","type":"TXT","ttl":300,"records":[{"content":"…"}]}`. Confirm the MX priority format with
  `--dry-run` *(check)*.
  ```bash
  hostinger dns records list "$STORE_DOMAIN"
  ```
- **Wait until the names resolve to the VPS.**
  ```bash
  for d in $APP_DOMAIN $PIN_DOMAIN; do echo "$d → $(dig +short $d)"; done
  ```

### 9.5 Install Docker, Caddy and the base layout on the server [Once per VPS]

- **Log in.**
  ```bash
  ssh root@$VPS_IP
  ```
- **Update the server and install Docker** from Docker's official repository.
  ```bash
  apt update && apt -y upgrade && curl -fsSL https://get.docker.com | sh && docker run --rm hello-world
  ```
- **Install Caddy from its official repository.** Ubuntu's own package is old.
  ```bash
  apt install -y debian-keyring debian-archive-keyring apt-transport-https curl && curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg && curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list && apt update && apt install -y caddy
  ```
- **Make Caddy load one file per client.**
  ```bash
  mkdir -p /etc/caddy/sites && printf 'import /etc/caddy/sites/*.caddy\n' > /etc/caddy/Caddyfile && systemctl reload caddy
  ```
- **Turn on the server firewall** as a second layer, plus automatic security updates.
  ```bash
  apt -y install ufw unattended-upgrades sqlite3 && ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
  ```
- **Install uv.** It is used by Pinterest Premium, which has no Dockerfile.
  ```bash
  curl -LsSf https://astral.sh/uv/install.sh | sh && exit
  ```

---

## Part 10: Deploy the admin app, plugins and agents on the VPS

Every client gets `/srv/$SLUG/`. All commands run **from your Mac** over SSH.

### 10.1 Copy the code

- **Create the client's folders on the VPS.**
  ```bash
  ssh root@$VPS_IP "mkdir -p /srv/$SLUG/{app,admin-data,pinterest-config,email-premium,wa-premium,pin-premium} /srv/agency"
  ```
- **Copy the client app** (admin app + this tier's plugins + scheduler).
  ```bash
  rsync -az --delete --exclude node_modules --exclude .git --exclude '.env*' --exclude context --exclude '*.sqlite' "$CLIENT/" root@$VPS_IP:/srv/$SLUG/app/
  ```
- **Copy the agent services this tier needs.** They are shared by every client on the VPS.
  ```bash
  # one-time
  rsync -az --delete --exclude .venv --exclude var --exclude .git "$AGENCY/agents/pinterest_agent/" root@$VPS_IP:/srv/agency/pinterest_agent/
  # premium
  for a in email_agent_premium whatsapp_agent_premium pinterest_agent_premium; do rsync -az --delete --exclude .venv --exclude var --exclude .git "$AGENCY/agents/$a/" root@$VPS_IP:/srv/agency/$a/; done
  ```

### 10.2 Admin app (all plugins of this client's tier)

- **Print the app's production API key and secret.**
  ```bash
  cd "$CLIENT/apps/admin" && shopify app env show
  ```
- **Read the scopes the app requests.** `SCOPES` in the env file must equal them.
  ```bash
  grep '^scopes' shopify.app.toml
  ```
- **Write the server env file.** Use the **same** `AGENCY_SETTINGS_ENCRYPTION_KEY` you backed up; a new key means
  re-entering every secret.
  ```bash
  ssh root@$VPS_IP "install -m 600 /dev/null /srv/$SLUG/admin.env && cat > /srv/$SLUG/admin.env" <<EOF
  NODE_ENV=production
  PORT=3000
  SHOPIFY_API_KEY=PASTE
  SHOPIFY_API_SECRET=PASTE
  SHOPIFY_APP_URL=https://$APP_DOMAIN
  SCOPES=PASTE_FROM_shopify.app.toml
  DATABASE_URL=file:/data/admin.sqlite
  AGENCY_SETTINGS_ENCRYPTION_KEY=PASTE
  EOF
  ```
- **Premium only: append the premium connections.** The token values must match the premium services in 10.4.
  Generate each one with `openssl rand -hex 32`.
  ```bash
  ssh root@$VPS_IP "cat >> /srv/$SLUG/admin.env" <<EOF
  EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON={"$SHOP":{"tenant_id":"$SLUG","base_url":"https://$EP_DOMAIN","api_token_env":"EP_OPERATOR","read_token_env":"EP_VIEWER","snapshot_token_env":"EP_SOURCE","worker_token_env":"EP_WORKER","ledger_complete":false,"tracking_state":"unknown"}}
  EP_OPERATOR=PASTE
  EP_VIEWER=PASTE
  EP_SOURCE=PASTE
  EP_WORKER=PASTE
  WHATSAPP_PREMIUM_API_URL=https://$WP_DOMAIN
  WHATSAPP_PREMIUM_SHOP=$SHOP
  WHATSAPP_PREMIUM_TENANT_ID=$SLUG
  WHATSAPP_PREMIUM_VIEWER_TOKEN=PASTE
  WHATSAPP_PREMIUM_OPERATOR_TOKEN=PASTE
  WHATSAPP_PREMIUM_FEED_TOKEN=PASTE
  PINTEREST_AGENT_CONNECTIONS_JSON={"$SHOP":{"premium":{"tenant_id":"$SLUG","base_url":"https://$PP_DOMAIN","viewer_token_env":"PP_VIEWER","operator_token_env":"PP_OPERATOR","feed_token_env":"PP_FEED","worker_token_env":"PP_WORKER"}}}
  PP_VIEWER=PASTE
  PP_OPERATOR=PASTE
  PP_FEED=PASTE
  PP_WORKER=PASTE
  EOF
  ```
- **Build and start the admin container.** On start it runs `prisma migrate deploy`. The database lives in
  `/srv/$SLUG/admin-data`.
  ```bash
  ssh root@$VPS_IP "cd /srv/$SLUG/app && docker build -f apps/admin/Dockerfile -t $SLUG-admin . && chown 1000:1000 /srv/$SLUG/admin-data && docker run -d --name $SLUG-admin --restart unless-stopped --env-file /srv/$SLUG/admin.env -v /srv/$SLUG/admin-data:/data -p 127.0.0.1:$ADMIN_PORT:3000 $SLUG-admin"
  ```
- **Check that it started and that the migrations ran.**
  ```bash
  ssh root@$VPS_IP "docker logs --tail 30 $SLUG-admin"
  ```

### 10.3 One-time tier: Pinterest Agent service

- **Generate the Pinterest tokens.** Keep them; the admin's Agents setup needs the same values.
  ```bash
  for n in VIEWER OPERATOR FEED; do echo "PIN_$n=$(openssl rand -hex 32)"; done; echo "PINTEREST_TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)"
  ```
- **Create the service config locally from the examples, then edit it:**
  - Set the tenant to `$SLUG` in both files.
  - Set `"catalog_reader": "boilerplate_http"`.
  - Set `source_options.snapshot_url` to `https://$APP_DOMAIN/api/pinterest-agent/snapshot?shop=$SHOP&profile=launch`.
  - Set `feed_token_environment` to `CLIENT_PINTEREST_FEED`.
  ```bash
  mkdir -p ~/"$SLUG"-pinterest-config && cp "$AGENCY"/agents/pinterest_agent/examples/{service-connections.json,merchant-config.json} ~/"$SLUG"-pinterest-config/ && ${EDITOR:-nano} ~/"$SLUG"-pinterest-config/*.json
  ```
- **Copy the config to the VPS and write the service env.** Values: `PINTEREST_AGENT_DOMAIN=$PIN_DOMAIN`,
  `PINTEREST_CONFIG_DIR=/srv/$SLUG/pinterest-config`, the 3 tokens, the encryption key, `PINTEREST_APP_ID` and
  `PINTEREST_APP_SECRET`.
  ```bash
  rsync -az ~/"$SLUG"-pinterest-config/ root@$VPS_IP:/srv/$SLUG/pinterest-config/ && ssh -t root@$VPS_IP "cp /srv/agency/pinterest_agent/deploy/.env.example /srv/$SLUG/pinterest.env && chmod 600 /srv/$SLUG/pinterest.env && nano /srv/$SLUG/pinterest.env"
  ```
- **Expose it only on localhost**, behind the host Caddy, then start the API and its scheduler.
  ```bash
  ssh root@$VPS_IP "printf 'services:\n  pinterest-agent:\n    ports: [\"127.0.0.1:8093:8093\"]\n' > /srv/$SLUG/pinterest-port.yml && cd /srv/agency/pinterest_agent && docker compose -p $SLUG-pinterest -f deploy/docker-compose.yml -f /srv/$SLUG/pinterest-port.yml --env-file /srv/$SLUG/pinterest.env up -d --build pinterest-agent pinterest-scheduler"
  ```
- With a second one-time client on the same VPS, use another port (8095, …) in that client's port file and Caddy
  site.

### 10.4 Premium tier: Email Premium, WhatsApp Premium and Pinterest Premium

**Email Premium** (port 8787):

- **Create the config from the example, locally, then edit it:**
  - Set `"data_dir": "/data"`.
  - Set the tenant's `tenant_id` to `$SLUG`.
  - Set `"provider": "resend"`.
  - Set `store_url` to `https://$STORE_DOMAIN`.
  - Set `unsubscribe_url` / `preferences_url` to `https://$EP_DOMAIN/v1/unsubscribe/$SLUG?token={token}` (and
    `…/preferences/…`).
  - Add two sources:
    - the Shopify source, with `SHOPIFY_ADMIN_TOKEN`;
    - `{"kind":"http_snapshot","options":{"url":"https://$APP_DOMAIN/api/email-agent-premium/snapshot?shop=$SHOP","token_env":"EP_SOURCE"}}`.
  - The full field list is in `agents/email_agent_premium/README.md`.
  ```bash
  cp "$AGENCY/agents/email_agent_premium/examples/config.json" ~/"$SLUG"-email-premium.json && ${EDITOR:-nano} ~/"$SLUG"-email-premium.json && scp ~/"$SLUG"-email-premium.json root@$VPS_IP:/srv/$SLUG/email-premium/config.json
  ```
- **Write its secrets.** The service does not read `.env` files, so Docker injects them. Values: `RESEND_API_KEY`,
  `RESEND_WEBHOOK_SECRET` (from 8.1 step 6), `EP_OPERATOR`, `EP_VIEWER`, `EP_SOURCE`, `EP_WORKER` (same as 10.2),
  `EMAIL_PREMIUM_LINK_SECRET` (`openssl rand -hex 32`), `SHOPIFY_ADMIN_TOKEN` (8.5) and `OPENAI_API_KEY` (8.4).
  Then use the env var names your config references.
  ```bash
  ssh -t root@$VPS_IP "install -m 600 /dev/null /srv/$SLUG/email-premium.env && nano /srv/$SLUG/email-premium.env"
  ```
- **Build and start it.**
  ```bash
  ssh root@$VPS_IP "docker build -t email-premium /srv/agency/email_agent_premium && mkdir -p /srv/$SLUG/email-premium/data && docker run -d --name $SLUG-email-premium --restart unless-stopped --env-file /srv/$SLUG/email-premium.env -v /srv/$SLUG/email-premium/config.json:/config/config.json:ro -v /srv/$SLUG/email-premium/data:/data -p 127.0.0.1:8787:8787 email-premium && sleep 3 && curl -s 127.0.0.1:8787/healthz"
  ```

**WhatsApp Premium** (port 8080):

- **Create the config, locally, then edit it:**
  - Set `"database_path": "/app/var/premium.sqlite3"` and `"output_dir": "/app/var/reports"`.
  - Set the tenant id to `$SLUG`.
  - Set the source to `{"kind":"premium_plugin", …}`, pointing at `https://$APP_DOMAIN/api/whatsapp-premium-feed`
    with the feed token env.
  - Set `whatsapp.provider` to `META_CLOUD_API`.
  - See `agents/whatsapp_agent_premium/integrations/boilerplates/README.md`.
  ```bash
  cp "$AGENCY/agents/whatsapp_agent_premium/examples/config.json" ~/"$SLUG"-wa-premium.json && ${EDITOR:-nano} ~/"$SLUG"-wa-premium.json && scp ~/"$SLUG"-wa-premium.json root@$VPS_IP:/srv/$SLUG/wa-premium/production.json
  ```
- **Write its secrets.** Values: `OPENAI_API_KEY`, `META_ACCESS_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`,
  `SHOPIFY_ADMIN_TOKEN`, `CLIENT_FEED_TOKEN` (the same value as `WHATSAPP_PREMIUM_FEED_TOKEN`), `PREMIUM_API_TOKEN`
  (= viewer) and `PREMIUM_OPERATOR_TOKEN` (= operator).
  ```bash
  ssh -t root@$VPS_IP "install -m 600 /dev/null /srv/$SLUG/wa-premium.env && nano /srv/$SLUG/wa-premium.env"
  ```
- **Build and start it.**
  ```bash
  ssh root@$VPS_IP "docker build -t wa-premium /srv/agency/whatsapp_agent_premium && mkdir -p /srv/$SLUG/wa-premium/var && docker run -d --name $SLUG-wa-premium --restart unless-stopped --env-file /srv/$SLUG/wa-premium.env -v /srv/$SLUG/wa-premium/production.json:/app/config/production.json:ro -v /srv/$SLUG/wa-premium/var:/app/var -p 127.0.0.1:8080:8080 wa-premium && sleep 3 && curl -s 127.0.0.1:8080/health"
  ```

**Pinterest Premium** (port 8094). It has no Dockerfile, so run it with uv under systemd:

- **Create its two config files locally, then copy them:**
  - Tenant config: from `examples/config.json`, set `tenant_id` to `$SLUG`, `database_path` and `report_directory`
    to `/srv/$SLUG/pin-premium/var/…`, `source_provider` to `"boilerplate_http"`, and `source_options.snapshot_url`
    to `https://$APP_DOMAIN/api/pinterest-agent/snapshot?shop=$SHOP&profile=premium` with
    `"feed_token_environment":"CLIENT_PINTEREST_FEED"`.
  - `service-connections.json`: tenant `$SLUG`, `configuration_path` pointing at the tenant config, token env names
    `PINTEREST_PREMIUM_VIEWER_TOKEN` / `PINTEREST_PREMIUM_OPERATOR_TOKEN`.
  ```bash
  mkdir -p ~/"$SLUG"-pin-premium && cp "$AGENCY"/agents/pinterest_agent_premium/examples/{config.json,service-connections.json} ~/"$SLUG"-pin-premium/ && ${EDITOR:-nano} ~/"$SLUG"-pin-premium/*.json && rsync -az ~/"$SLUG"-pin-premium/ root@$VPS_IP:/srv/$SLUG/pin-premium/
  ```
- **Write its secrets.** Values: `PINTEREST_PREMIUM_VIEWER_TOKEN` (= `PP_VIEWER`), `PINTEREST_PREMIUM_OPERATOR_TOKEN`
  (= `PP_OPERATOR`), `CLIENT_PINTEREST_FEED` (= `PP_FEED`), `PINTEREST_ACCESS_TOKEN` (8.3 step 5) and
  `OPENROUTER_API_KEY`.
  ```bash
  ssh -t root@$VPS_IP "install -m 600 /dev/null /srv/$SLUG/pin-premium.env && nano /srv/$SLUG/pin-premium.env"
  ```
- **Install it and run it as a service.**
  ```bash
  ssh root@$VPS_IP "cd /srv/agency/pinterest_agent_premium && ~/.local/bin/uv sync --frozen && cat > /etc/systemd/system/$SLUG-pin-premium.service <<EOF
  [Unit]
  Description=$SLUG Pinterest Premium API
  After=network-online.target
  [Service]
  WorkingDirectory=/srv/agency/pinterest_agent_premium
  EnvironmentFile=/srv/$SLUG/pin-premium.env
  ExecStart=/root/.local/bin/uv run --frozen pinterest-premium-api --connections /srv/$SLUG/pin-premium/service-connections.json --port 8094
  Restart=always
  [Install]
  WantedBy=multi-user.target
  EOF
  systemctl daemon-reload && systemctl enable --now $SLUG-pin-premium && sleep 3 && curl -s 127.0.0.1:8094/health"
  ```

**The premium cron jobs.** Each premium service is the only scheduler for its own work; don't schedule it from the
store as well.

- **Install the jobs.** The times are UTC; adjust them to the client's time zone.
  ```bash
  ssh root@$VPS_IP "cat > /etc/cron.d/$SLUG-premium" <<EOF
  */15 * * * * root docker exec $SLUG-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all worker --limit 100 >> /var/log/$SLUG-premium.log 2>&1
  10 * * * *   root docker exec $SLUG-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all journeys --draft --limit 25 >> /var/log/$SLUG-premium.log 2>&1
  0 3 * * *    root docker exec $SLUG-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all run daily >> /var/log/$SLUG-premium.log 2>&1
  0 4 * * 1    root docker exec $SLUG-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all run weekly --email-report >> /var/log/$SLUG-premium.log 2>&1
  0 5 1 * *    root docker exec $SLUG-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all run monthly >> /var/log/$SLUG-premium.log 2>&1
  30 3 * * *   root docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json review --cadence daily >> /var/log/$SLUG-premium.log 2>&1
  0 4 * * 1    root docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json review --cadence weekly >> /var/log/$SLUG-premium.log 2>&1
  30 4 1 * *   root docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json review --cadence monthly >> /var/log/$SLUG-premium.log 2>&1
  */10 * * * * root docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json dispatch --limit 100 >> /var/log/$SLUG-premium.log 2>&1
  */15 * * * * root docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json reconcile >> /var/log/$SLUG-premium.log 2>&1
  0 5 * * *    root docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json cleanup >> /var/log/$SLUG-premium.log 2>&1
  15 6 * * *   root cd /srv/agency/pinterest_agent_premium && set -a && . /srv/$SLUG/pin-premium.env && /root/.local/bin/uv run --frozen pinterest-premium --config /srv/$SLUG/pin-premium/config.json review --cadence daily >> /var/log/$SLUG-premium.log 2>&1
  20 6 * * 1   root cd /srv/agency/pinterest_agent_premium && set -a && . /srv/$SLUG/pin-premium.env && /root/.local/bin/uv run --frozen pinterest-premium --config /srv/$SLUG/pin-premium/config.json review --cadence weekly >> /var/log/$SLUG-premium.log 2>&1
  */15 * * * * root cd /srv/agency/pinterest_agent_premium && set -a && . /srv/$SLUG/pin-premium.env && /root/.local/bin/uv run --frozen pinterest-premium --config /srv/$SLUG/pin-premium/config.json worker --limit 20 >> /var/log/$SLUG-premium.log 2>&1
  EOF
  ```
- **Run one dry check of each service by hand** before you rely on the cron jobs.
  ```bash
  ssh root@$VPS_IP "docker exec $SLUG-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all status; docker exec $SLUG-wa-premium whatsapp-premium --config /app/config/production.json check-database"
  ```

### 10.5 HTTPS for every domain of this client

- **Write this client's Caddy site file.** Keep only the domains this tier uses, then reload Caddy. Caddy fetches the
  certificates by itself.
  ```bash
  ssh root@$VPS_IP "cat > /etc/caddy/sites/$SLUG.caddy" <<EOF
  $APP_DOMAIN {
    reverse_proxy 127.0.0.1:$ADMIN_PORT
  }
  $PIN_DOMAIN {
    reverse_proxy 127.0.0.1:8093
  }
  $EP_DOMAIN {
    reverse_proxy 127.0.0.1:8787
  }
  $WP_DOMAIN {
    reverse_proxy 127.0.0.1:8080
  }
  $PP_DOMAIN {
    reverse_proxy 127.0.0.1:8094
  }
  EOF
  ssh root@$VPS_IP "caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy"
  ```
- **Check every domain from your Mac.**
  ```bash
  curl -sI https://$APP_DOMAIN | head -1; for u in $PIN_DOMAIN/health $EP_DOMAIN/healthz $WP_DOMAIN/health $PP_DOMAIN/health; do echo "$u → $(curl -s -o /dev/null -w '%{http_code}' https://$u)"; done
  ```

### 10.6 Agency scheduler (both tiers)

- **Start the scheduler container.** It calls the store-side workers every minute: email flows, WhatsApp inbox,
  Pinterest events and dashboard rollups. Put the real secret in after Part 11.3.
  ```bash
  ssh root@$VPS_IP "printf 'AGENCY_APP_URL=https://$APP_DOMAIN\nAGENCY_SHOP=$SHOP\nAGENCY_SCHEDULER_SECRET=PASTE\n' > /srv/$SLUG/scheduler.env && chmod 600 /srv/$SLUG/scheduler.env && docker run -d --name $SLUG-scheduler --restart unless-stopped --env-file /srv/$SLUG/scheduler.env -v /srv/$SLUG/app/scripts:/s:ro node:24-slim node /s/agency-scheduler.mjs --loop"
  ```

---

## Part 11: Push the Shopify app and connect every plugin in the client's admin

### 11.1 Point the app at the VPS and push its configuration

- **Set the production URL in `apps/admin/shopify.app.toml`.**
  ```bash
  cd "$CLIENT/apps/admin" && sed -i '' -E "s|^application_url = .*|application_url = \"https://$APP_DOMAIN\"|; s|^redirect_urls = .*|redirect_urls = [ \"https://$APP_DOMAIN/auth/callback\" ]|" shopify.app.toml && grep -nE "application_url|redirect_urls" shopify.app.toml
  ```
- **Push the config, webhooks and extensions** as a new app version. This doesn't upload the server; the VPS is the
  server.
  ```bash
  shopify app deploy && shopify app versions list
  ```

### 11.2 IP allowlist and protected customer data

- **[Browser] Allow the VPS IP.**
  1. Go to Dev Dashboard → **Apps** → your app → **Settings**.
  2. Find **IP allowlist** *(check: the exact menu)* and add `VPS_IP`.
  - Without this, installs on a store outside your organization are refused from 2026-11-20.
- **[Browser] Protected customer data.** The email and WhatsApp plugins need it.
  1. Go to Dev Dashboard → app → **Settings → Access requests** → **Protected customer data** → **Manage**.
  2. Select **Customer data** and give the reasons.
  3. Tick **Name, Email, Phone, Address**, each with a reason.
  4. Fill in **Data protection details**, then click **Save**.
  - Custom apps get this without review.

### 11.3 Install on the client's real store and connect each plugin

- **[Browser] Custom distribution install link.**
  1. Go to Dev Dashboard → app → **Home** → **Distribution** → **Select distribution method** → **Custom
     distribution**. This choice is permanent.
  2. Click **Manage custom install link** and enter `$SHOP`.
  3. Click **Generate link**.
  4. The store owner opens the link while logged in and approves the install.
- **Open the app in the client's admin.** All plugins live there: **Apps → \<app name\>**.
  ```bash
  open "https://admin.shopify.com/store/${SHOP%.myshopify.com}/apps"
  ```
- **[Browser] Add the plugins.** Open **Plugins** (`/app/plugins`) → **Add** each of the 3 plugins of the client's
  tier.

Where each plugin is opened and configured in the client's Shopify admin:

| Plugin (tier) | Open it at | Configure it at |
|---|---|---|
| Email marketing (one-time) | `/app/email-editor`, `/app/email-automation` | `/app/setup` → Email |
| WhatsApp support (one-time) | Chatbot flow `/app/whatsapp` + Inbox & connection `/app/whatsapp-inbox` | `/app/whatsapp-inbox` (Meta connection) |
| Pinterest Agent (one-time) | `/app/pinterest-agent` | `/app/setup` → Pinterest |
| Email Premium (premium) | `/app/email-agent-premium` (+ Customer history `/app/marketing`) | `EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON` (10.2); sending runs in the Email Premium service with its own Resend key |
| WhatsApp Premium (premium) | `/app/whatsapp-premium` + Inbox & connection `/app/whatsapp-inbox` | `/app/whatsapp-inbox` (Meta connection) + `WHATSAPP_PREMIUM_*` (10.2) |
| Pinterest Premium (premium) | `/app/pinterest-agent-premium` | `PINTEREST_AGENT_CONNECTIONS_JSON` → `premium` (10.2); the `/app/setup` Pinterest step and health checks follow the premium profile |
| Agents dashboard (both) | `/app/agents` | `/app/setup` → Scheduler |
| Agent packages (both) | `/app/agent-packages` | – |

**Email (one-time tier).** Premium clients skip this: Email Premium sends from its own service (10.4), and the
storefront bridge is still worth setting so customer events reach the ledger.
- **[Browser] Fill in Email settings.**
  1. Open `/app/setup` → Email.
  2. Enter the Resend API key, the webhook signing secret (8.1 step 5), the sender name and address, the postal
     address, and the domain.
  3. Click **DNS check**, then **Test email**.
- **Connect the storefront to email tracking.** Click **Generate** under "Storefront bridge secret" and copy it into
  the storefront's production variables (Part 12.1).
  ```bash
  cd "$CLIENT/apps/storefront" && printf 'EMAIL_AUTOMATION_SHOP=%s\nEMAIL_AUTOMATION_APP_URL=https://%s\nEMAIL_AUTOMATION_BRIDGE_SECRET=PASTE\n' "$SHOP" "$APP_DOMAIN" >> .env
  ```
- **[Browser] Import and turn on the email package.**
  1. Upload `$HOME/agency-packages/$SLUG/email/*.bundle.json` in `/app/agent-packages`.
  2. Review it and **Publish** it in the Email editor.
  3. **Activate** it in Email automation.

**WhatsApp (both tiers):**
- **[Browser] Fill in the Meta connection.**
  1. Open **Inbox & connection** (`/app/whatsapp-inbox`).
  2. Enter the App ID, WABA ID, phone-number ID, API version `v27.0`, the permanent token and the app secret.
  3. Click **Save** → **Verify** → **Subscribe app**.
- **Register the webhook with Meta.** Use the callback URL and verify token that page shows, then subscribe the WABA
  to the app.
  ```bash
  curl -s -X POST "https://graph.facebook.com/v27.0/$APP_ID/subscriptions" -d object=whatsapp_business_account -d "callback_url=CALLBACK_URL_FROM_PAGE" -d "verify_token=VERIFY_TOKEN_FROM_PAGE" -d fields=messages -d "access_token=$APP_ID|$APP_SECRET" && curl -s -X POST "https://graph.facebook.com/v27.0/$WABA_ID/subscribed_apps" -H "Authorization: Bearer $WA_TOKEN"
  ```
- **[Browser] One-time tier: import and publish the chatbot.**
  1. Import `$HOME/agency-packages/$SLUG/whatsapp/*.bundle.json` in `/app/agent-packages`.
  2. Publish it on **Chatbot flow** (`/app/whatsapp`).
  3. Set the hours and the STOP/START wording there, then turn **Sending** on in `/app/whatsapp-inbox`.
- **[Browser] Premium tier: turn sending on** in `/app/whatsapp-inbox`. There is no chatbot; inbound messages wait in
  the inbox for a person, and STOP/START keywords work out of the box.
- **Check that the message templates are approved.** Business-initiated messages need an `APPROVED` template.
  ```bash
  curl -s "https://graph.facebook.com/v27.0/$WABA_ID/message_templates?fields=name,status,category" -H "Authorization: Bearer $WA_TOKEN" | jq '.data[] | [.name,.status] | @tsv' -r
  ```

**Pinterest, one-time tier:**
- **[Browser] Fill in the Pinterest settings.**
  1. Open `/app/setup` → Pinterest.
  2. Enter: Agent URL `https://$PIN_DOMAIN`, Tenant `$SLUG`, the 3 tokens (10.3), the storefront URL
     `https://$STORE_DOMAIN`, and the Pinterest App ID.
  3. Click **Authorize Pinterest**, then **Check token health**.

**Pinterest, premium tier:**
- **Open `/app/pinterest-agent-premium`.** It reads the `premium` connection from the server env (10.2). Load the
  catalog, pick the boards, then run a review.

**Scheduler (both tiers):**
- **[Browser]** Open `/app/setup` → **Scheduler** → **Generate secret** (shown once). Then put it on the VPS:
  ```bash
  ssh root@$VPS_IP "sed -i 's|^AGENCY_SCHEDULER_SECRET=.*|AGENCY_SCHEDULER_SECRET=PASTE|' /srv/$SLUG/scheduler.env && docker restart $SLUG-scheduler"
  ```

---

## Part 12: Publish the storefront and take the store live

### 12.1 Deploy the storefront to Oxygen

- **Set the production storefront variables.** Include the email bridge values from 11.3 and `SESSION_SECRET`, and
  never `PROTOTYPE_CATALOG`. Then check them.
  ```bash
  cd "$CLIENT/apps/storefront" && shopify hydrogen env list && shopify hydrogen env push --env production && shopify hydrogen env pull --env production -f --env-file /tmp/prod.env && grep -c PROTOTYPE /tmp/prod.env; rm /tmp/prod.env
  ```
- **Build and deploy.** The CLI prints the deployment URL; open it and click through the store.
  ```bash
  bun run build && shopify hydrogen deploy --env production --assets-dir dist/client --worker-dir dist/server
  ```
- **Optional: a preview deployment first**, to share with the client before production.
  ```bash
  shopify hydrogen deploy --preview --assets-dir dist/client --worker-dir dist/server
  ```

### 12.2 Connect the client's domain

- **Point the domain at Shopify.** Add `A @ 23.227.38.65`, `AAAA @ 2620:0127:f00f:5::` and `CNAME www
  shops.myshopify.com`, and remove any other `@` A/AAAA records. Hostinger example:
  ```bash
  cat > /tmp/shop-zone.json <<'EOF'
  [{"name":"@","type":"A","ttl":300,"records":[{"content":"23.227.38.65"}]},
   {"name":"@","type":"AAAA","ttl":300,"records":[{"content":"2620:0127:f00f:5::"}]},
   {"name":"www","type":"CNAME","ttl":300,"records":[{"content":"shops.myshopify.com."}]},
   {"name":"checkout","type":"CNAME","ttl":300,"records":[{"content":"shops.myshopify.com."}]}]
  EOF
  hostinger dns records update "$STORE_DOMAIN" --zone @/tmp/shop-zone.json --overwrite=false
  ```
- **[Browser] Connect the domain in Shopify.**
  1. Go to Shopify admin → **Settings → Domains** → **Connect existing domain** and enter `$STORE_DOMAIN`.
  2. Go to **Hydrogen** → the storefront → **Storefront settings → Environments and variables** → **Production** →
     **URL privacy: Public** → **Save**.
  3. Back in **Settings → Domains**, open `$STORE_DOMAIN` and set **Target**: the Hydrogen production storefront,
     **Type**: Primary.
  4. Open `checkout.$STORE_DOMAIN` and set **Target**: Online Store.
- **Check the domain.** It should return HTTP 200 and a Shopify TLS certificate.
  ```bash
  curl -sI "https://$STORE_DOMAIN" | head -3
  ```

### 12.3 Make the store ready to sell [Browser]

1. **Plan:** in Shopify admin → **Settings → Plan**, pick a paid plan. Development stores and trials cannot make the
   storefront public.
2. **Payments:**
   1. Go to **Settings → Payments** → activate **Shopify Payments** (or a local gateway), complete the business and
      bank KYC.
   2. Turn on two-step authentication for the owner.
3. **Real prices, then activate the products.** Imported products are DRAFT at price 0. Set the prices, then:
   ```bash
   cd "$CLIENT" && node scripts/shopify-catalog-import.mjs publish --shop "$SHOP" --activate
   ```
4. **Shipping, taxes and policies:** set up shipping zones and rates, taxes, and the policy pages under **Settings →
   Policies**.
5. **Remove the password:** go to **Online Store → Preferences** → turn off password protection, or click **Launch
   store**.
6. **Pinterest catalog:** install Pinterest's official Shopify app in the store and connect the business account.
   This is the product feed; our agent does not sync products itself. Then record the setup steps in the Pinterest
   plugin.

### 12.4 Close the harness release

- **[Claude Code] Release prompt:**

  > Use ecom-release: record deployment id <Oxygen deployment URL>, the admin app version, VPS services and rollback steps, run the post-deploy checks, and write release/runbook.md and the client-admin guide.

- **Pass the release checkpoint, then tag the release.**
  ```bash
  python3 .agents/harness/cli.py checkpoint --stage release --status passed --evidence context/release-manifest.json && git add -A && git commit -m "Release" && git tag "release-$(date +%F)"
  ```

---

## Part 13: Check that everything works end to end

- **The containers are healthy.**
  ```bash
  ssh root@$VPS_IP "docker ps --format '{{.Names}}\t{{.Status}}' | grep $SLUG; systemctl is-active $SLUG-pin-premium 2>/dev/null"
  ```
- **The workers accept the scheduler secret.** Expect `200`, not `401`.
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" -X POST "https://$APP_DOMAIN/api/agents/worker?mode=rollup&shop=$SHOP" -H "Authorization: Bearer SCHEDULER_SECRET"
  ```
- **A test webhook reaches the app.**
  ```bash
  cd "$CLIENT/apps/admin" && shopify app webhook trigger --topic orders/create --api-version 2026-10 --delivery-method http --address "https://$APP_DOMAIN/webhooks/orders/create"
  ```
- **[Browser] Create real events, one per plugin:**
  - Place a test order (Settings → Payments → test mode / Bogus Gateway).
  - Leave a checkout to trigger abandoned cart.
  - Send "hi" to the WhatsApp number.
- **The dashboard has data.**
  ```bash
  ssh root@$VPS_IP "docker exec $SLUG-admin node -e \"const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();Promise.all([p.agentEvent.count(),p.agentMetricDaily.count()]).then(r=>console.log('events',r[0],'daily rows',r[1]))\""
  ```
- **[Browser] Open the dashboard.** Go to the app → **Agents** (`/app/agents`) → Overview, Email, WhatsApp and
  Pinterest (7 days). In **Health**, check "Last run" for each job.
- **The live site passes SEO**, and the sitemap is submitted (5.4 and 8.7).
  ```bash
  cd "$CLIENT" && seo-agents local . --site-url "https://$STORE_DOMAIN" --render --llm claude_cli && python3 .agents/harness/cli.py validate-seo
  ```

---

## Part 14: Updates, backups, rollback and the next client

- **Admin app or plugin code changed.** Re-sync, rebuild and replace the container; the database is kept.
  ```bash
  rsync -az --delete --exclude node_modules --exclude .git --exclude '.env*' --exclude context --exclude '*.sqlite' "$CLIENT/" root@$VPS_IP:/srv/$SLUG/app/ && ssh root@$VPS_IP "cd /srv/$SLUG/app && docker build -f apps/admin/Dockerfile -t $SLUG-admin . && docker rm -f $SLUG-admin && docker run -d --name $SLUG-admin --restart unless-stopped --env-file /srv/$SLUG/admin.env -v /srv/$SLUG/admin-data:/data -p 127.0.0.1:$ADMIN_PORT:3000 $SLUG-admin"
  ```
- **App config, scopes, webhooks or extensions changed.** Push a new app version.
  ```bash
  cd "$CLIENT/apps/admin" && shopify app deploy
  ```
- **Storefront changed.** Rebuild and redeploy.
  ```bash
  cd "$CLIENT/apps/storefront" && bun run build && shopify hydrogen deploy --env production --assets-dir dist/client --worker-dir dist/server
  ```
- **Back up the admin database every night** and keep 14 days.
  ```bash
  ssh root@$VPS_IP "(crontab -l 2>/dev/null; echo '0 2 * * * sqlite3 /srv/$SLUG/admin-data/admin.sqlite \".backup /srv/$SLUG/admin-data/backup-\$(date +\\%F).sqlite\" && find /srv/$SLUG/admin-data -name \"backup-*.sqlite\" -mtime +14 -delete') | crontab -"
  ```
- **Snapshot the whole VPS** before risky changes. A VM has one snapshot slot.
  ```bash
  hostinger vps snapshots create "$VM_ID" --wait
  ```
- **Roll back the VPS** to that snapshot. This overwrites everything since the snapshot.
  ```bash
  hostinger vps snapshots restore "$VM_ID" --yes --wait
  ```
- **Roll back the storefront** to an earlier deployment. **[Browser]** Go to Shopify admin → **Hydrogen** →
  storefront → **Deployments** → older deployment → **Make this the production deployment**.
- **Next client on the same VPS.** Repeat Parts 2–13 with a new `SLUG`, a new `ADMIN_PORT` and new agent ports. Write
  a new `/etc/caddy/sites/<slug>.caddy`, and leave the other clients' files alone.

---

## Part 15: WordPress clients: what changes

The harness workflow (Parts 3–5) is the same. The platform steps differ:

- **Create the client.** Both tiers get the engines `marketing-data`, `whatsapp-engine` and `pinterest-engine`.
  One-time adds `email-automation`, `whatsapp-automation` and `pinterest-agent`. Premium adds the three premium modules
  and **no** one-time module. `agency.config.json` records `"tier"`, and a mixed composition fails `bun run agency
  validate`.
  ```bash
  cd "$AGENCY/boilerplate" && ./create-client.sh wordpress "Acme Furniture" one-time && cd "$AGENCY_CLIENTS_DIR/acme-furniture-wordpress"
  ```
- **First-time setup and local run.** This starts Docker with MariaDB, WordPress and Mailpit. WP admin is at
  `http://localhost:<port>/wp/wp-admin/` and Mailpit at `:8025`.
  ```bash
  bun install && bun run agency setup && bun run dev
  ```
- **Run WP-CLI.**
  ```bash
  bun run wp plugin list
  ```
- **Where the plugins are in WP admin:**
  - Tools → WhatsApp Support (`agency-whatsapp`): connection + inbox from `whatsapp-engine` in both tiers; the
    chatbot flow builder appears only in one-time clients
  - Tools → Email Marketing, WooCommerce → Pinterest Agent (one-time)
  - Tools → Email Agent Premium, Tools → WhatsApp Premium, WooCommerce → Pinterest Agent → Premium (premium)
  - Settings → Client settings
- **Credentials:**
  - Enter them on those pages, or as env keys from `wordpress/site/agency-env.example`.
  - The Resend webhook URL is `https://$STORE_DOMAIN/wp-json/agency-marketing/v1/receipts`.
  - The Pinterest feed is `/wp-json/agency/v1/pinterest/snapshot`.
- **Production build.** Follow `docs/runbooks/deployment.md`. The boilerplate has no deploy script.
  ```bash
  bun run blocks:sync --config agency.config.json && (cd wordpress/site && composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader)
  ```
- **Hostinger:**
  - Either use Hostinger's managed WordPress hosting and upload the built `wordpress/site`,
  - or deploy it on the VPS with the same Docker + Caddy pattern as Part 10. Put `/srv/$SLUG/site` behind Caddy and
    keep the database on a persistent volume.
- **Real cron instead of WP-Cron.** Set `DISABLE_WP_CRON=true` in the production env.
  ```bash
  ssh root@$VPS_IP "echo '*/5 * * * * www-data cd /srv/$SLUG/site && wp cron event run --due-now --path=web/wp' > /etc/cron.d/$SLUG-wpcron"
  ```
- **Health check** after deploy.
  ```bash
  curl -s "https://$STORE_DOMAIN/wp-json/agency/v1/health"
  ```
- **SEO** is the same as Part 5: `seo-agents local .`, `seo-agents fix .`. Admin values go in the SEO module or in
  Yoast/RankMath.
- **Agents for WordPress:**
  - Export the WhatsApp bundle with `--target wordpress`. The email bundle is the same file for both platforms.
  - Premium services (10.4) point their sources at the `/wp-json/agency-*-premium/v1/…` feeds. Their env keys are the
    `AGENCY_*_PREMIUM_*` settings.

---

## Appendix A: Troubleshooting

| Symptom | Fix |
|---|---|
| `create-client.sh` says "Plugin tier check failed" | The template changed in a way the pruning doesn't know about. Run `cd "$AGENCY/boilerplate" && python3 -m unittest tests.test_create_client`, then update `PREMIUM_ONLY` / `ONE_TIME_ONLY` in `shopify-boilerplate/.agents/harness/scaffold.py` (Shopify), or the module `tier` / `exclusivePaths` in `wordpress-boilerplate/modules/*/module.json` (WordPress). Run `bun test tests/plugin-dashboard` in the Shopify template to see which import crosses a tier. |
| Admin app: "no such table: Session", or empty tables after deploy | The client is missing `apps/admin/prisma/migrations/` (clients created before 2026-11-29). See Appendix B. |
| Catalog import: `No token` | Install the app first (7.1) and open it once, so the offline session is saved. Or **[Browser]** Dev Dashboard → create an app with scopes `write_products, read_products, write_inventory, read_inventory, read_locations, read_publications, write_publications, write_files` → install it → copy `shpat_…` → `export SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_…`. Uninstall it afterwards. |
| Catalog import: `missing scopes` | Restart `shopify app dev`, open the app, approve the new permissions. |
| App won't install on the client store | Check the IP allowlist (11.2), custom distribution to the exact `$SHOP`, and that `SHOPIFY_APP_URL` equals `application_url`. |
| Embedded app shows a blank page | `docker logs $SLUG-admin`. Check that `SHOPIFY_API_KEY`/`SECRET` match `shopify app env show` and that Caddy has a certificate (`journalctl -u caddy -n 50`). |
| Workers return 401 | The scheduler secret on the VPS doesn't match the one generated in `/app/setup` → Scheduler. Regenerate it, update `scheduler.env`, and run `docker restart $SLUG-scheduler`. |
| No email events in the dashboard | Resend → Webhooks → delivery log. The endpoint must be `https://$APP_DOMAIN/api/email-automation/receipts?shop=$SHOP`. |
| WhatsApp doesn't answer | Meta App → WhatsApp → Configuration: the callback must be verified, and the `messages` field and `subscribed_apps` must be set. Also check `docker logs $SLUG-admin \| grep -i whatsapp`. |
| Pinterest token health fails | The redirect URI must match exactly, and the app needs Standard access for public Pins. Re-run **Authorize Pinterest**. |
| Harness stage stuck on approval | `python3 .agents/harness/cli.py status`. Your public key must be in `.agents/harness/approvers.allowed_signers` **in the client** (Appendix B). |
| `seo-agents fix` refuses to run | The working tree is dirty. Commit or stash first (5.3). |

## Appendix B: Existing Heeman clients (created before 2026-11-29)

The current clients are in `$HOME/Desktop/clients/` (`heeman-shopify`, `heeman-shopify-caramel-arc`, …), not in
`agency/clients`, so export `AGENCY_CLIENTS_DIR="$HOME/Desktop/clients"`. They were exported before two fixes, so do
this once per client:

- **Undo the accidental smoke-test commit** in caramel-arc. Your files are kept.
  ```bash
  cd "$HOME/Desktop/clients/heeman-shopify-caramel-arc" && git log --oneline -2 && git reset --mixed 28bba1e
  ```
- **Add the files that older exports left out:** Prisma migrations (without them the admin database has no tables),
  runtime contracts, and the test preload.
  ```bash
  T="$AGENCY/boilerplate/shopify-boilerplate"; cp -R "$T/apps/admin/prisma/migrations" apps/admin/prisma/ && cp -R "$T/contracts" . && cp "$T/bunfig.toml" . && git add apps/admin/prisma/migrations contracts bunfig.toml && git commit -m "Add schema migrations, contracts and test preload from template"
  ```
- **Trust your approval key** in the client.
  ```bash
  echo "approver@youragency namespaces=\"agency-approval\" $(cut -d' ' -f1,2 ~/.ssh/agency_approver.pub)" >> .agents/harness/approvers.allowed_signers
  ```
- **Tier and engines.** These clients predate the tier split and the engine refactor (shared code moved into
  `features/*-engine/`, `/app/whatsapp-inbox` added). The safe path: re-create the client with
  `create-client.sh shopify "<name>" one-time|premium`, then ask Claude Code in the new client: "Port the
  storefront (apps/storefront signature layer, routes, content) and context/ from <old client path>, then run
  ecom-reconcile." Copying the old `apps/admin` across would undo the split.

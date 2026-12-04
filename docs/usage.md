# Using the Shopify and WordPress boilerplates

> **Project root rule (fixes most "skills not found" issues):** open the repo folder itself — `shopify-boilerplate/`, `wordpress-boilerplate/`, or `clients/<name>/` — as the agent project root. Opening parent `boilerplate/` exposes no skills. Run `install_skills.py` only from inside `clients/<name>/`.

Flow: create client project → add content → agree features → design → build/review per-feature → test → launch.

## Create a client with one command

From this `boilerplate/` directory:

```bash
./create-client.sh shopify "Heeman Furniture" one-time
./create-client.sh wordpress "Heeman Furniture" premium
```

The three positional arguments are the platform (`shopify` or `wordpress`), the
client/company name, and the agent plugin tier (`one-time` or `premium`). Quote names
containing spaces. Names become safe folder IDs; the original display name is
preserved. The commands above create separate projects inside this repo at
`clients/heeman-furniture-shopify/` and `clients/heeman-furniture-wordpress/` (the repo's `clients/` folder is
gitignored, so each client stays its own git repository).
The script works from any working directory when called by its full path, and always writes to that `clients/`
folder: an `AGENCY_CLIENTS_DIR` left in your shell is ignored (the script prints a note). Existing
destinations are refused, including empty folders.

### Agent plugin tier

The third argument selects which agent plugins the client starts with.

| Tier | Included plugins |
|---|---|
| `one-time` | Email marketing, WhatsApp marketing and Pinterest Agent (the one-time plugins). Add further one-time agents here as their plugins become available. |
| `premium` | Email Premium, WhatsApp Premium and Pinterest Premium (the premium plugin for every agent). |

In WordPress the selected plugins are added to the client's module composition
(`include`); premium modules pull in their one-time dependencies automatically. In
Shopify every plugin ships in the bundled app, so the tier records which workspaces
to add from the plugin library at `/app/plugins` during setup. Adding a plugin never
enables provider delivery, provisions a Premium account or starts sending/publishing.

The selected tier and plugin list are recorded in `context/project.json` and
`context/plugins.md` inside the generated client.

The script reuses the platform's existing clean scaffolder, initializes the client
context, links Claude/OpenCode skills, and creates this input structure:

```text
context/
  README.md
  plugins.md                # Selected agent plugin tier and list
  intake/
    onboarding.md           # Paste the complete original questionnaire/answers
    guidelines.md           # Generated from the design guidelines template
  assets/
    brand/{logos,fonts,images,videos}/
    moodboard/{references,wireframes}/
  data/
    product-template/
      metadata.json         # Copyable JSON draft; replace all placeholder values
      images/
      mockups/
    products/
      # Add <product-id>/metadata.json + images/ for each real product
```

Use `context/` as the separate client-content folder; it is already the harness's
canonical input location. Keep actual product metadata and its images together.
The product template is deliberately outside `products/` so it cannot be imported
as a real merchant product. Follow each generated README and keep unresolved facts
marked Unknown. The agent generates design/readiness JSON from these inputs.

Requirements: Python 3.10+ and Git; WordPress additionally requires Bun. WordPress
starts with the baseline commerce composition plus the selected plugin modules and
resolves a new client lockfile, which may need registry access. Its temporary
composition uses the actual display name and never writes client configuration back
into the template.

This command creates local files and the existing scaffolder's initial Git commit,
then commits the completed input templates, skill links and client identity in a
follow-up commit. It verifies a clean Git working tree before reporting success.
Existing ignore rules for dependencies, secrets and transient state remain in effect.
It does not install the client workspace dependencies, start Docker/dev servers, connect live
accounts or deploy. After filling inputs, open the generated client folder as the
agent's project root and follow its setup instructions. Run `bun install --frozen-lockfile`
there before local development. For WordPress, follow with `bun run dev` when Docker
is available. Original client answers, assets and real credentials are never copied
from a template's `context/`.

Wrapper verification (creates and removes disposable projects for both platforms):

```bash
bash -n create-client.sh
python3 tests/test_create_client.py
```

The detailed manual routes below remain available when you need a custom WordPress
module composition before export.

## 1. Client content

Add to `clients/<name>/`, never to boilerplate. Secrets go in env settings, not files.

- `context/intake/brief.md` — business, audience, pages, features, budget, deadline.
- `context/intake/content.md` — page text, menus, contact, FAQs.
- `context/intake/tools.md` — integrations/access; store: currency/shipping/tax/payments.
- `context/assets/brand/`, `context/assets/moodboard/` — logos, fonts, colours, references.
- `context/data/products/<id>/metadata.json + images/` — use `.agents/harness/templates/product.metadata.json`.
- `context/questions.md` — your answers; agent appends questions.

## 2. Shopify

```sh
cd shopify-boilerplate
python3 .agents/harness/scaffold.py --client acme-shopify --out ../../clients/acme-shopify
cd ../../clients/acme-shopify
bun install --frozen-lockfile
python3 .agents/harness/install_skills.py --runner all
# verify: ls .opencode/skills | wc -l  # expect 18
git add .
git commit -m "Link ecom skills for Claude and OpenCode"
```

Then in agent (root = `clients/acme-shopify/`): configure `.env` from examples, connect Shopify, run storefront.

## 3. WordPress

Requires Docker Desktop running, Python 3.10+, Bun, Node 22+.

```sh
cd wordpress-boilerplate
export CLIENT=acme EXAMPLE=config/clients/example-store.json
# store|marketing|headless → example-store.json|example-marketing.json|example-headless.json
python3 -c "import json,os; tpl=os.getcwd(); src=json.load(open(os.environ['EXAMPLE'])); src['name']=os.environ['CLIENT']; src['extends']=tpl+'/agency.config.json'; src.pop('\$schema',None); wh=src.setdefault('settings',{}).setdefault('crm-webhooks',{}); wh['endpoints']=[]; wh['enabled']=False; out=tpl+'/../../clients/'+os.environ['CLIENT']+'.json'; json.dump(src,open(out,'w'),indent=2); print('wrote '+out)"
bun install --frozen-lockfile
bun run agency plan --config ../../clients/acme.json
bun run agency validate --config ../../clients/acme.json
bun run agency scaffold --config ../../clients/acme.json --out ../../clients/acme-wordpress
cd ../../clients/acme-wordpress
bun install --frozen-lockfile
python3 .agents/harness/install_skills.py --runner all
# verify: ls .opencode/skills | wc -l  # expect 18
git add .
git commit -m "Link ecom skills for Claude and OpenCode"
bun run dev
```

Then in agent (root = `clients/acme-wordpress/`): add §1 content. Never write client files under `wordpress-boilerplate/config/clients/`. If `git status` in `wordpress-boilerplate/` shows new files, stop and report it.

## 4. Skills to use, in order — both platforms

`ecom-scaffold` checks setup; do not re-scaffold.

| Runner | Invoke |
|---|---|
| Claude Code | `/ecom-intake` |
| Codex CLI/app | `$ecom-intake` |
| OpenCode | `/ecom-intake` or `@ecom-intake` |

| Order | Skill | What happens |
|---|---|---|
| 1 | `ecom-explode` | Understand the project and what it already provides. |
| 2 | `ecom-intake` | Read all client inputs and ask about missing information. |
| 3 | `ecom-research` | Research the company, at least 5 direct and 3 aspirational competitors and category conventions; crawl every reference and competitor with `bun run crawl:references`; propose a brand sprint when brand inputs are missing. |
| 4 | `ecom-catalog` | Check product details and images; plan the import. |
| 5 | `ecom-scope` → `ecom-marketplace` | Agree on features and compare built-in tools, apps/plugins and custom work, including costs. |
| 6 | `ecom-scaffold` | Check the client setup, dependencies and startup. |
| 7 | `ecom-concept` → `ecom-design` | See three previewed design directions and pick one; then the chosen direction is built in the client theme and you approve the running preview. |
| 8 | `ecom-assets` | Regenerate hero, category, card and room-scene imagery in the approved style with `agents/image_agent`. PDP photos stay factual. |
| 9 | `ecom-admin-model` → `ecom-plan` | Decide how the client edits content/settings, then plan the build. |
| 10 | `ecom-test` → `ecom-implement` → `ecom-review` | Test, build and review one feature at a time. Repeat until complete. |
| 11 | `ecom-visual-qa` | Capture the real storefront, compare it with the references, get the independent vision judge and fix for up to three rounds before the final review. |
| 12 | `ecom-verify` | Test complete user journeys, mobile layouts, integrations and saved admin edits. |
| 13 | `ecom-release` | Launch after your approval, check the live application and prepare the handover. |

`ecom-service` = custom integrations, `ecom-mobile` = native apps.

### Reusing the expressive storefront library

- Shopify component contracts and four composition recipes: `packages/components/contracts/`. Repeatable, validated landing sections use `packages/commerce-core/src/home-layout.ts` and `HomeSections`; legacy `hero,products,collections` remains supported.
- WordPress contracts/recipes: `modules/components/contracts/`. Compose native `agency-storefront/*` and `agency-ui/*` blocks or the playful/editorial/dense theme patterns. WooCommerce remains authoritative for commerce behavior.
- Read `docs/architecture/expressive-commerce.md` in the selected client. Complete `context/design/reference-observations.json` for every moodboard image, choose one primary art direction, and get desktop/mobile Hero + product/collection grid approval before generating the rest.
- Recipes are not finished brands. Supply original assets, genuine catalog/review/provider data and admin persistence; omit fake subscriptions, offers, ratings, retailers, countdowns or signup success.

Start prompt:

> Read AGENTS.md and .agents/harness/README.md. Build this client’s application from context/ using the ecom skills in order. Preserve my answers, show me the design before building, and save progress and test results.

New session: **“Use ecom-resume and continue the next ready task.”** Inputs/code changed: use `ecom-reconcile`.

Detail: [Shopify harness](shopify-boilerplate/.agents/harness/README.md) · [wordpress-boilerplate harness](wordpress-boilerplate/.agents/harness/README.md).

## Maintaining the shared harness (agency maintainers only)

The skill and harness Markdown is about 97% the same in both boilerplates, so it has a
single source in `boilerplate/harness-src/`. That folder mirrors `.agents/`:
`harness-src/skills/<skill>/SKILL.md` (with any `references/`), `harness-src/skills/*.md`
and `harness-src/harness/*.md`. Each boilerplate must stay self-contained, because
`create-client.sh` copies only one of them. So the generated files stay committed in
both boilerplates, and the generator lives outside them. Python files, schemas and
templates under `.agents/harness/` aren't managed by the generator; `version.json`
`shared_files` and `runtime_pack.py --check-peer` cover their parity.

Lines shared by both platforms are written once. Platform-specific lines go inside
whole-line markers:

```markdown
<!-- platform:shopify -->
Hydrogen-only text
<!-- /platform -->
<!-- platform:wordpress -->
Block-theme-only text
<!-- /platform -->
```

A file that exists for only one platform starts with
`<!-- harness-src platforms=wordpress -->`, for example `skills/wp-block-development/SKILL.md`.

```bash
python3 harness-src/build.py                      # edit harness-src, then write both boilerplates
python3 harness-src/build.py --check              # fail if any generated file has drifted
python3 harness-src/build.py --seed-from-targets  # rebuild harness-src from both boilerplates
python3 -m unittest discover -s tests             # includes the drift and byte-for-byte round-trip tests
```

Edit `harness-src`, not the generated files. If a branch or merge edited generated
files directly, run `--seed-from-targets` once. It reverse-merges the Shopify and
WordPress copies into the source: common lines become shared, and differing lines
become platform blocks. Then run `--check`. Seeding overwrites the source, so commit
or re-apply any unbuilt source edits first.

Each stage's required reading is capped. `.agents/harness/context_budget.py` reads
the `## Reading list` section of each `ecom-*/SKILL.md` and estimates its tokens.
Documents listed after the "Appendix" line are excluded, because validators enforce
them. A skill without a reading list counts every document it links. The check
compares the estimate with `.agents/harness/context-budget.json` (target 4,000 tokens
per stage) and runs as part of `bun run harness:check`. To see the table, run
`python3 .agents/harness/context_budget.py` inside either boilerplate.

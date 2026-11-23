# Shopify agency boilerplate — complete setup guide

Verified against current official documentation on **6 November 2026**.

> **This repository is Hydrogen-only.** The Liquid theme starter and theme app
> extension sections below are retained as reference material only; they are not
> part of the active workspace, Turbo pipeline, or CI.

Reference conversation: https://chatgpt.com/share/6aedb000-8be4-83ec-b850-7511a5693f64

Quick navigation: [feature inventory](#2-feature-and-service-inventory) · [prerequisites](#4-prerequisites) · [workspace](#5-root-workspace) · [Liquid](#6-liquid-theme-starter) · [Hydrogen](#7-current-hydrogen-web-storefront) · [app](#8-embedded-shopify-app) · [extensions](#9-app-extensions-and-functions) · [mobile](#11-native-mobile-application) · [AI/UCP](#14-ai-service-and-commerce-protocols) · [verification](#18-verification-and-github-ci) · [deployment](#19-deployment).

## 1. What this guide builds

**One Bun + Turborepo repository, multiple independently deployed applications, and one Shopify commerce backend per client.**

This guide covers the Shopify areas discussed in your chat: Liquid themes, Hydrogen, Oxygen, alternative frontend stacks, mobile, apps, App Bridge, Polaris, extensions, Functions, GraphQL, authentication, webhooks, custom data, Flow, GitHub, AI tooling, Sidekick, MCP, UCP, and merchant operations.

The shared chat's last response switches to a WordPress research prompt; that detour is excluded here.

A boilerplate provides reusable starting code and integration boundaries; it cannot activate every Shopify service through terminal commands. Merchant settings, billing, domains, payment verification, extension eligibility, and app review have explicit dashboard steps below. Business features such as loyalty or ERP synchronization still need implementation.

**Read the steps in order.** Commands target macOS with zsh. Replace the marked store and GitHub values before running them. Code blocks marked **optional** are separate branches, not mandatory prerequisites. Development commands keep running until you press `Ctrl+C`.

### Important changes since older Shopify tutorials

- **Hydrogen 2026-10 is a framework-independent library:** use its current setup workflow; `shopify hydrogen init` still creates a legacy 2026-04 project. [Current Hydrogen reference](https://shopify.dev/docs/api/hydrogen/latest), [CLI compatibility](https://shopify.dev/docs/api/shopify-cli/hydrogen).
- **React Router is the recommended full-stack app template:** retain its authentication, App Bridge, and session integration. [Scaffold an app](https://shopify.dev/docs/apps/build/scaffold-app).
- **Checkout Kit v4 uses `@shopify/checkout-kit-react-native`:** older Checkout Sheet Kit examples use different names. [Upgrade guide](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4).
- **Use `/api/ucp/mcp` for agent catalog/cart integrations:** old Storefront MCP catalog/cart tools have been removed. [Migration guide](https://shopify.dev/docs/apps/build/storefront-mcp).
- **Global Catalog REST stopped serving on 2 November 2026:** use Catalog MCP for new work. [Removal announcement](https://shopify.dev/changelog/posts/global-catalog-rest-api-stops-serving-traffic-on-november-2-2026).
- **Use theme app blocks/embeds for storefront app integrations:** new ScriptTag creation and updates stopped on 1 October 2026. [Migration timeline](https://shopify.dev/docs/apps/build/online-store/script-tag-deprecation/storefront).

## 2. Feature and service inventory

Each row describes the feature in one line and identifies its setup location; the table is a map of the major surfaces from the conversation, not a claim that every API operation is implemented by a starter.

| Capability | One-line explanation | Boilerplate location / activation |
|---|---|---|
| Products, variants, collections | Shopify owns the catalog used by every sales experience. | Admin data; shared Storefront queries |
| Orders, inventory, fulfillment, refunds | Shopify records commerce operations while integrations synchronize external systems. | Admin + authenticated app backend |
| Customers and accounts | Customer Account API provides buyer authentication and account data. | Web/mobile OAuth integration |
| Checkout and Shop Pay | Shopify hosts payment collection, tax calculation, and order placement. | Cart `checkoutUrl` handoff |
| Liquid themes | Shopify renders merchant-editable storefronts using Liquid and JSON sections. | `themes/liquid` |
| Sections, blocks, snippets, locales | Reusable theme modules provide content editing and localization. | Generated theme directories |
| Ajax Cart / Section Rendering APIs | Theme-only browser APIs update cart and rendered fragments. | Liquid frontend; not a headless cart API |
| Hydrogen | Shopify's current library supplies headless commerce integrations. | `apps/storefront` |
| Oxygen | Shopify hosts compatible Hydrogen Worker builds. | Hydrogen channel + storefront deployment |
| Bring your own framework | Server-rendered Next.js, Vue, or other frameworks can use Shopify commerce. | Alternative storefront branch |
| Storefront Web Components | HTML elements add commerce to an existing website. | Optional embedded-commerce example |
| WordPress integration | A WordPress frontend can sell through Shopify integrations. | Separate WordPress project/integration |
| Native iOS / Android storefront | Expo/React Native provides mobile UI over the same Shopify store. | `apps/mobile` |
| Checkout Kit | A native SDK presents Shopify checkout from a cart URL. | Native development build |
| Accelerated mobile checkout | Supported SDKs add Shop Pay or Apple Pay to eligible mobile experiences. | Optional platform setup and approval |
| App Home | An embedded app provides merchant configuration and reporting screens. | `apps/admin` |
| App Bridge | Shopify's bridge connects the embedded app to its admin host. | Keep generated app integration |
| Polaris web components | Shopify UI primitives support merchant-facing app interfaces. | App template and extension surfaces |
| Admin UI extensions | Supported admin targets add resource actions and information. | `apps/admin/extensions/*` |
| Theme app extensions | App blocks and embeds add storefront functionality. | App extensions + merchant theme activation |
| Checkout UI extensions | Supported checkout targets add UI within eligibility rules. | Extensions + checkout editor |
| Customer account extensions | Buyer account targets add features such as loyalty and returns. | Extensions + account editor |
| POS extensions | Shopify POS targets add in-store functionality. | Extensions + POS device testing |
| Shopify Functions | Shopify executes restricted WebAssembly commerce logic. | Generated Function extension |
| Web pixels | Sandboxed event subscriptions support analytics integrations. | Pixel extension + API activation + consent |
| Flow triggers/actions | Apps participate in merchant automation workflows. | Flow extensions + backend + enabled workflow |
| Post-purchase extensions | Supported post-purchase targets implement additional offers. | Eligibility review + extension |
| Payments extensions | Approved payment partners integrate payment processing. | Separate approved payments app |
| Sidekick app data/actions | Extensions expose app information and merchant-directed actions to Sidekick. | App data/action extensions |
| Admin GraphQL API | Trusted app servers read and mutate merchant business data. | Generated authenticated server client |
| Storefront GraphQL API | Web and mobile clients query buyer-facing catalog and cart data. | `packages/commerce` + Hydrogen |
| Customer Account API | OAuth-based buyer access supplies profile and order experiences. | Platform-specific OAuth callbacks |
| Webhooks | Authenticated events drive synchronization and background work. | App routes + durable processing |
| Metafields | Typed custom fields extend existing Shopify resources. | Admin definitions or GraphQL |
| Metaobjects | Structured custom records support reusable merchant content. | Admin definitions or GraphQL |
| Bulk operations | Large Admin API exports/imports run asynchronously. | Backend integration module |
| Markets and localization | Shopify market configuration controls eligible currencies and buyer contexts. | Admin settings + frontend context |
| B2B, subscriptions, bundles | Shopify capabilities and eligible apps support specialized commerce models. | Eligibility + API/app configuration |
| Discounts and gift cards | Shopify manages incentives and stored-value commerce. | Admin + eligible APIs/Functions |
| Shipping, delivery, tax | Store rules and providers determine fulfillment and tax behavior. | Admin + provider integrations |
| SEO, search, filtering | Storefront implementations supply discoverability and product discovery. | Theme or Hydrogen + merchant configuration |
| Analytics and privacy | Consent-aware instrumentation measures customer behavior. | Storefront + pixels + privacy settings |
| Marketing, CRM, email, support | Shopify apps and external services coordinate campaigns and support. | Merchant-installed apps + integrations |
| Developer MCP / AI Toolkit | Coding assistants retrieve Shopify docs, schemas, and validation tools. | Development tool configuration |
| Custom AI services | Your hosted code connects models to explicitly permitted commerce tools. | `apps/agent-service` + `packages/ai` |
| UCP Catalog / Cart / Checkout / Order | Protocol capabilities let agents interact with supported commerce services. | `packages/ucp` + profile/auth setup |
| Global Catalog | An agent discovers products across eligible merchant catalogs. | Global Catalog MCP |
| Customer Accounts MCP | Authorized agents interact with buyer account capabilities. | Separate buyer authentication |
| GitHub integration | Git preserves source history and CI checks every change. | `.github/workflows` |
| Distribution and app billing | Shopify distribution/review and billing mechanisms commercialize apps. | Dev Dashboard + app billing integration |

References: [Shopify developer documentation](https://shopify.dev/docs), [extension catalog](https://shopify.dev/docs/apps/build/app-extensions/list-of-app-extensions), [Hydrogen](https://shopify.dev/docs/storefronts/hydrogen), [mobile](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit), [Flow](https://shopify.dev/docs/apps/build/flow), [Sidekick](https://shopify.dev/docs/apps/build/sidekick), [agent catalogs](https://shopify.dev/docs/agents/catalog).

## 3. Repository and deployment boundaries

```text
shopify/
├── apps/
│   ├── storefront/          # Hydrogen web storefront → Oxygen or compatible host
│   ├── admin/               # Embedded merchant app → separate Node hosting
│   │   ├── app/             # Authenticated routes, sessions, webhook handlers
│   │   ├── prisma/          # Template database/session persistence
│   │   └── extensions/      # UI, theme, Function, pixel, Flow, Sidekick extensions
│   ├── mobile/              # Expo → signed iOS and Android applications
│   └── agent-service/       # Local integration service → optional server hosting
├── themes/liquid/           # Shopify-hosted Liquid storefront alternative
├── packages/
│   ├── commerce/            # Portable Storefront GraphQL helper and operations
│   ├── design-tokens/       # Shared branding values, independent of React
│   ├── ai/                  # AI dependencies and integration policy
│   └── ucp/                 # UCP discovery helper and protocol integration notes
├── examples/web-components/# Embedded commerce integration example
├── scripts/                # Smoke checks and maintenance commands
├── docs/                   # Feature activation and release records
├── .agents/                # Optional agent workflow templates
├── .github/workflows/      # Automated validation
├── AGENTS.md               # Repository engineering rules
├── package.json
├── turbo.json
└── bun.lock
```

**Use the theme or the headless storefront as a client's primary web experience.** Keeping both starters does not automatically synchronize their UI. Web and mobile share queries, types, validation, and design tokens; React DOM components generally cannot render directly in React Native.

One Git repository does not imply one deployment or one database. Keep app secrets, buyer sessions, and client data isolated. Shopify apps can contain many extensions; create another app only for a separate installation/security/distribution boundary. A payments app is a notable separate boundary because of its platform restrictions. [Payments requirements](https://shopify.dev/docs/apps/build/payments/requirements).

## 4. Prerequisites

### Step 01 — Install base tools

**Explanation:** Node runs Shopify and Expo tooling, Bun manages workspaces, and Git/GitHub CLI manage source control.

Install Homebrew first from [brew.sh](https://brew.sh/) if `brew --version` is unavailable, then run from any directory:

```bash
brew install node@24 git gh jq
brew install oven-sh/bun/bun
export PATH="$(brew --prefix node@24)/bin:$PATH"
npm install --global @shopify/cli@latest
node --version
bun --version
git --version
gh --version
shopify version
```

Keep Node 24 on your PATH in your shell startup configuration if your existing Node manager selects another version. Shopify CLI requires Node **22.12+**; Node 24 is the baseline here. [CLI requirements](https://shopify.dev/docs/api/shopify-cli), [Expo with Bun](https://docs.expo.dev/guides/using-bun/).

**Manual, mobile only:** Install Xcode and its iOS simulator from Apple's official tools, and Android Studio with its SDK/emulator from Google's official tools; Android builds also need the JDK required by your generated Expo version.

### Step 02 — Create Shopify development resources

**Explanation:** A dev store and app-development permissions let you test without using a client's live store.

1. Sign in to the [Dev Dashboard](https://dev.shopify.com/dashboard/).
2. Create a dev store with generated test data; choose a Plus development configuration when testing Plus-only features.
3. Record its `your-store.myshopify.com` domain and use a store owner/staff account with suitable permissions.
4. Install the Hydrogen or Headless channel for headless API access; use the Online Store channel for Liquid.
5. Create several active products with priced variants and inventory, then publish them to the channels being tested.
6. Use Shopify test-payment facilities for checkout verification; do not run test purchases through live payment processing.

Reference: [app scaffolding prerequisites](https://shopify.dev/docs/apps/build/scaffold-app), [theme prerequisites](https://shopify.dev/docs/storefronts/themes/getting-started/create).

### Step 03 — Set local paths and store identity

**Explanation:** Shared shell variables keep later commands pointed at this repository and the intended dev store.

Run this in the same terminal used for the subsequent setup steps; replace the store value:

```bash
export SHOPIFY_REPO='/Users/lakshay/Desktop/agency/boilerplate/shopify'
export SHOPIFY_STORE='replace-with-your-dev-store.myshopify.com'
export SHOPIFY_API_VERSION='2026-10'
mkdir -p "$SHOPIFY_REPO"
cd "$SHOPIFY_REPO"
```

In a new terminal, re-run this block first. The API version is a deliberate baseline as of this guide's date; review Shopify's supported versions before future reuse.

## 5. Root workspace

### Step 04 — Initialize the repository

**Explanation:** A private Bun workspace groups deployable apps and portable packages without combining their runtimes.

This block creates configuration files; run it once in this currently empty project directory, preserving this guide.

```bash
cd "$SHOPIFY_REPO"
git init -b main
mkdir -p apps themes packages scripts docs examples/web-components
mkdir -p .github/workflows .agents/workflows .agents/templates
cat > package.json <<'JSON'
{
  "name": "shopify-agency-starter",
  "private": true,
  "version": "0.0.0",
  "workspaces": ["apps/*", "packages/*", "apps/admin/extensions/*"],
  "engines": {"node": ">=24 <25"},
  "scripts": {
    "dev": "turbo run dev --parallel",
    "build": "turbo run build",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "check:theme": "shopify theme check --path themes/liquid"
  }
}
JSON
node -e 'const fs=require("node:fs");const cp=require("node:child_process");const p=require("./package.json");p.packageManager="bun@"+cp.execFileSync("bun",["--version"],{encoding:"utf8"}).trim();fs.writeFileSync("package.json",JSON.stringify(p,null,2)+"\n")'
cat > turbo.json <<'JSON'
{
  "$schema": "https://turborepo.dev/schema.json",
  "tasks": {
    "dev": {"cache": false, "persistent": true},
    "build": {"dependsOn": ["^build"], "outputs": ["build/**", "dist/**", ".next/**", "!.next/cache/**"], "cache": false},
    "typecheck": {"dependsOn": ["^typecheck"]},
    "test": {"dependsOn": ["^build"], "cache": false}
  }
}
JSON
cat > .gitignore <<'IGNORE'
node_modules/
.turbo/
**/.env
**/.env.*
!**/.env.example
**/.shopify/
**/build/
**/dist/
**/.next/
**/.expo/
**/prisma/*.sqlite*
**/prisma/*.db*
coverage/
playwright-report/
test-results/
.DS_Store
IGNORE
printf '24\n' > .nvmrc
bun add --dev --exact turbo typescript @types/node @shopify/cli
```

Build caching is initially disabled because storefront output and integrations can depend on merchant configuration; enable it only after declaring the relevant task inputs and environment variables. [Turborepo installation](https://turborepo.dev/docs/getting-started/installation).

## 6. Liquid theme starter

### Step 05 — Generate a Shopify theme

**Explanation:** The official minimal theme supplies Shopify's standard layouts, sections, blocks, settings, and localization structure.

```bash
cd "$SHOPIFY_REPO/themes"
shopify theme init liquid
cd "$SHOPIFY_REPO"
shopify theme check --path themes/liquid
```

The current default is the **Skeleton** reference theme, not a complete branded store or a guarantee of every Dawn feature. If you want another official theme as your baseline, supply its verified Git repository using `theme init --clone-url` after checking `shopify theme init --help`. [Create a theme](https://shopify.dev/docs/storefronts/themes/getting-started/create).

### Step 06 — Preview with real store data

**Explanation:** A development theme lets you inspect changes and use the theme editor against your dev store.

```bash
cd "$SHOPIFY_REPO/themes/liquid"
shopify theme dev --store "$SHOPIFY_STORE"
```

**Interactive:** Sign in, open the preview/editor links printed by CLI, and test product, collection, search, cart, locale, and mobile layouts; stop the server before continuing in this terminal.

### Step 07 — Prepare an unpublished review theme

**Explanation:** An unpublished theme provides a persistent review artifact without replacing the live storefront.

```bash
cd "$SHOPIFY_REPO/themes/liquid"
shopify theme check
shopify theme push --unpublished --store "$SHOPIFY_STORE"
shopify theme list --store "$SHOPIFY_STORE"
```

**Manual:** Review this theme in Shopify Admin → Online Store → Themes; publish it only when the client approves launch. [Theme commands](https://shopify.dev/docs/api/shopify-cli/theme).

## 7. Current Hydrogen web storefront

### Step 08 — Scaffold the current storefront

**Explanation:** Hydrogen's setup offers a current storefront template when started interactively from an empty folder.

```bash
mkdir -p "$SHOPIFY_REPO/apps/storefront"
cd "$SHOPIFY_REPO/apps/storefront"
npx @shopify/hydrogen@latest setup
```

**Interactive:** Choose the current React Router storefront template, TypeScript, and Bun if offered; connect a real store or use mock.shop initially. Use this empty directory as the destination. If setup presents a template deployment link instead, follow its official template flow and clone the generated repository into `apps/storefront` before continuing. Do not substitute legacy `shopify hydrogen init` for this step.

Inspect `apps/storefront/package.json`: the current template should use Hydrogen **2026.10 or later**; keep the template's tested framework versions together. If a new framework major has shipped, do not independently upgrade it before verifying Hydrogen support. [Current setup behavior](https://shopify.dev/docs/api/hydrogen/latest), [template setup](https://shopify.dev/docs/storefronts/hydrogen/getting-started/deploy-a-template), [compatibility guidance](https://shopify.dev/docs/storefronts/hydrogen/migrate).

### Step 09 — Link the storefront to Shopify

**Explanation:** Linking retrieves the correct channel/storefront configuration instead of inventing API credentials.

**Manual first:** Shopify Admin → Hydrogen → Create storefront → choose manual deployments for this monorepo; record the environment you intend to use.

```bash
cd "$SHOPIFY_REPO/apps/storefront"
shopify hydrogen link
shopify hydrogen env pull
openssl rand -hex 32
```

**Manual:** Put the generated random value in the local `SESSION_SECRET` field and populate secret values that `env pull` leaves empty. Use the variable names expected by the generated template; current examples include `PUBLIC_STORE_DOMAIN`, `PRIVATE_STOREFRONT_API_TOKEN`, `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`, and `SESSION_SECRET`. Public-looking names do not make private tokens safe for browser bundles.

Keep `.env` out of Git. Create a sanitized `.env.example` containing variable names and empty values only. [Oxygen environment setup](https://shopify.dev/docs/storefronts/hydrogen/deploy/oxygen).

### Step 10 — Run and verify the web app

**Explanation:** Framework scripts run the current Hydrogen app and expose missing store, account, or Worker configuration.

```bash
cd "$SHOPIFY_REPO/apps/storefront"
bun install
bun run
bun run dev
```

`bun run` lists available scripts; use the generated `dev`, `build`, and `typecheck` scripts, not legacy `shopify hydrogen dev/build/codegen` commands.

**Manual acceptance:** Open a product, choose a variant, add it to cart, change quantity, open checkout, sign in, inspect an order, change market, and check consent behavior; mock.shop alone does not prove your store or accounts integration works.

### Optional — Use Next.js or another server-rendered framework

**Explanation:** Hydrogen can be added to a different framework when that framework is the better fit for the client.

Choose this **instead of Step 08**, using a different folder if preserving both experiments:

```bash
cd "$SHOPIFY_REPO"
bunx create-next-app@latest apps/storefront-next --typescript --eslint --app --use-bun
cd "$SHOPIFY_REPO/apps/storefront-next"
npx @shopify/hydrogen@latest setup
```

This adds integration tooling; follow the generated instructions to wire request handlers, cart, sessions, and UI. A bare Next.js starter plus a library installation is not a complete store. The official React Router template is the straightforward Oxygen target; a standard Next.js Node deployment cannot be uploaded to Oxygen unchanged. [Add Hydrogen to an existing project](https://shopify.dev/docs/storefronts/hydrogen/getting-started/add-to-existing-project), [hosting options](https://shopify.dev/docs/storefronts/hydrogen/deploy).

## 8. Embedded Shopify app

### Step 11 — Scaffold the merchant app

**Explanation:** The supported React Router template supplies the embedded app's auth, server routes, and session persistence.

```bash
cd "$SHOPIFY_REPO"
shopify app init --template reactRouter --name agency-admin --path apps/admin
```

**Interactive:** Authenticate, select your developer organization, choose TypeScript/Bun where offered, and create a development app record. If the CLI uses another package manager during scaffolding, normalize the workspace in Step 22.

Do not build app authentication from scratch or replace the template with a generic React SPA. [Scaffold an app](https://shopify.dev/docs/apps/build/scaffold-app), [init flags](https://shopify.dev/docs/api/shopify-cli/app/app-init).

### Step 12 — Install and run the app

**Explanation:** Shopify CLI starts the dev tunnel and installs the development app on your selected store.

```bash
cd "$SHOPIFY_REPO/apps/admin"
shopify app dev --store "$SHOPIFY_STORE"
```

**Interactive:** Complete the app installation and open the app in Shopify Admin; confirm the embedded screen loads and its authenticated sample operation works. Stop the server to add extensions.

### Step 13 — Configure app permissions and data access

**Explanation:** Explicit scopes grant only the merchant data required by each enabled feature.

1. Edit the generated `[access_scopes]` section in `apps/admin/shopify.app.toml`, starting with catalog scopes such as `read_products` and only adding writes when needed.
2. Use `authenticate.admin(request)` in app routes and its returned `admin.graphql` client; do not copy Admin tokens into web/mobile code.
3. Add order, inventory, fulfillment, subscription, or customer scopes only for implemented modules; some data also requires protected customer data approval.
4. Keep the generated API-version configuration and webhook version explicit; update them together after schema review.
5. Restart `shopify app dev` and follow its permission update/reinstallation flow after changing scopes.
6. Keep tenant/shop identity derived from the authenticated session; never trust a browser-supplied shop domain as authorization.

Reference: [React Router app development](https://shopify.dev/docs/apps/build/build?framework=reactRouter), [Admin GraphQL](https://shopify.dev/docs/api/admin-graphql).

## 9. App extensions and Functions

### Step 14 — Generate the extension families you intend to support

**Explanation:** The interactive generator exposes available extension templates without relying on outdated template identifiers.

From the app directory, run this command **once for each applicable row below**:

```bash
cd "$SHOPIFY_REPO/apps/admin"
shopify app generate extension
```

| Select in the generator | Suggested name | Required follow-through |
|---|---|---|
| Theme app extension | `storefront-widgets` | Implement block/embed schema and enable it in a theme. |
| Admin UI extension | `merchant-tools` | Select a supported target and authenticate backend calls. |
| Checkout UI extension | `checkout-tools` | Select an eligible target and place it in the checkout editor. |
| Customer account UI extension | `account-tools` | Select a target and add it to account pages. |
| POS UI extension | `pos-tools` | Place the extension in POS and test on a supported device. |
| Discount Function | `discount-rules` | Implement input query, logic, configuration, and discount activation. |
| Delivery customization Function | `delivery-rules` | Implement and create/activate the corresponding customization. |
| Payment customization Function | `payment-rules` | Implement eligible payment visibility/order rules. |
| Cart/checkout validation Function | `cart-validation` | Implement rules and activate the validation. |
| Flow trigger | `workflow-event` | Define fields and invoke the trigger from the backend. |
| Flow action | `workflow-action` | Implement its authenticated action endpoint and workflow. |
| Post-purchase extension | `post-purchase` | Verify access and complete the target-specific integration. |

If an extension is unavailable, confirm its current name, account access, and distribution restrictions in the [extension catalog](https://shopify.dev/docs/apps/build/app-extensions/list-of-app-extensions); do not assume the template is available to every account. Function APIs also include specialized capabilities such as cart transforms; generate their current templates when a project needs them. [Function reference](https://shopify.dev/docs/api/functions/latest).

### Step 15 — Scaffold web pixels and Sidekick extensions

**Explanation:** Verified template commands add analytics and Sidekick starting points inside the existing app.

```bash
cd "$SHOPIFY_REPO/apps/admin"
shopify app generate extension --template web_pixel --name analytics-pixel
shopify app generate extension --template app_data --name sidekick-data
shopify app generate extension --template app_action_link --name sidekick-actions
```

**Interactive:** Choose TypeScript when available.

- **Pixel:** Request `write_pixels` and `read_customer_events`, implement event subscriptions, create the pixel using the Admin API, and verify consent behavior. [Pixel guide](https://shopify.dev/docs/apps/build/marketing/build-web-pixels).
- **Sidekick data:** Implement the tool definitions and authorized data retrieval; test authenticated requests through the app. [App data guide](https://shopify.dev/docs/apps/build/sidekick/build-app-data).
- **Sidekick actions:** Define intent schemas and valid app links, then implement the destination UI that lets the merchant perform the action. [App action guide](https://shopify.dev/docs/apps/build/sidekick/build-app-actions).

Sidekick is Shopify's hosted merchant assistant; these extensions do not create or self-host Sidekick. [Sidekick overview](https://shopify.dev/docs/apps/build/sidekick).

### Step 16 — Check eligibility before promising a feature

**Explanation:** Platform access depends on the store plan, extension target, app distribution, and approvals.

| Feature | Constraint to verify |
|---|---|
| Checkout information/shipping/payment UI | Shopify Plus is required for these checkout steps. |
| Thank you / Order status UI | Different availability applies; do not inherit the in-checkout Plus rule blindly. |
| Custom-distributed apps containing Functions | Shopify Plus is required. |
| Public apps containing Functions | Other plans can use eligible App Store apps, subject to each API's limits. |
| Custom app Flow triggers/actions | Current guidance restricts these to Plus stores and Plus dev stores. |
| Payments extensions | Approved Payments Partner access and a restricted payments-app architecture are required. |
| Post-purchase, protected data, special APIs | Confirm the target/API's access and review requirements before implementation. |

Sources: [checkout extensions](https://shopify.dev/docs/apps/build/checkout), [checkout extension types](https://shopify.dev/docs/apps/build/checkout/technologies), [Functions availability](https://shopify.dev/docs/api/functions/latest), [Flow trigger restrictions](https://shopify.dev/docs/apps/build/flow/triggers/create), [payments requirements](https://shopify.dev/docs/apps/build/payments/requirements).

### Step 17 — Preview and build the extension bundle

**Explanation:** CLI validates configuration and compiles the app/extension project before deployment.

```bash
cd "$SHOPIFY_REPO/apps/admin"
shopify app build
shopify app dev --store "$SHOPIFY_STORE"
```

**Manual:** Exercise each extension on its actual target; use the generated Function package's test script and Shopify's Function tools for fixture-based logic checks. A successful build does not activate discounts, pixels, app blocks, Flow workflows, or checkout placement.

## 10. Shared Storefront API package

### Step 18 — Create a portable GraphQL client

**Explanation:** A framework-independent public Storefront client lets native and non-Hydrogen clients reuse catalog/cart operations.

Hydrogen should keep its own request-scoped client for server caching and sessions; this small helper does not replace it.

```bash
cd "$SHOPIFY_REPO"
mkdir -p packages/commerce/src
cat > packages/commerce/package.json <<'JSON'
{
  "name": "@agency/commerce",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "exports": {".": "./src/index.ts"},
  "scripts": {"typecheck": "tsc --noEmit", "test": "bun test"}
}
JSON
cat > packages/commerce/tsconfig.json <<'JSON'
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"], "strict": true, "noEmit": true
  },
  "include": ["src/**/*.ts"]
}
JSON
cat > packages/commerce/src/index.ts <<'TS'
export type StorefrontConfig = {
  domain: string;
  publicToken: string;
  apiVersion: string;
};

export function storefrontClient(config: StorefrontConfig) {
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(config.domain)) {
    throw new Error('Expected a myshopify.com hostname without a URL scheme');
  }
  if (!/^\d{4}-(01|04|07|10)$/.test(config.apiVersion)) {
    throw new Error('Expected a quarterly Shopify API version');
  }
  return async function query<T>(document: string, variables: Record<string, unknown> = {}): Promise<T> {
    const response = await fetch(`https://${config.domain}/api/${config.apiVersion}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': config.publicToken,
      },
      body: JSON.stringify({query: document, variables}),
    });
    if (!response.ok) throw new Error(`Storefront HTTP ${response.status}`);
    const body = await response.json() as {data?: T; errors?: unknown[]};
    if (body.errors?.length || !body.data) throw new Error('Storefront GraphQL request failed');
    return body.data;
  };
}

export const PRODUCTS_QUERY = `#graphql
query Products($first: Int!) {
  products(first: $first) {
    nodes { id handle title variants(first: 1) { nodes { id availableForSale } } }
  }
}`;

export const CART_CREATE_MUTATION = `#graphql
mutation CartCreate($input: CartInput!) {
  cartCreate(input: $input) {
    cart { id checkoutUrl totalQuantity }
    userErrors { field message }
  }
}`;
TS
cat > packages/commerce/client.test.ts <<'TS'
import {expect, test} from 'bun:test';
import {storefrontClient} from './src/index';
test('rejects an arbitrary endpoint before sending the storefront token', () => {
  expect(() => storefrontClient({domain: 'attacker.example', publicToken: 'test', apiVersion: '2026-10'})).toThrow();
});
test('rejects invalid API version paths', () => {
  expect(() => storefrontClient({domain: 'example.myshopify.com', publicToken: 'test', apiVersion: '../admin'})).toThrow();
});
TS
```

The generic result type is a caller assertion, not generated schema validation; add operation-specific generated types as your query library grows. Check mutation `userErrors` even when HTTP and GraphQL execution succeed. [Storefront API reference](https://shopify.dev/docs/api/storefront), [cartCreate](https://shopify.dev/docs/api/storefront/latest/mutations/cartCreate).

### Step 19 — Add a live catalog/cart smoke check

**Explanation:** A real API call proves channel publication, token access, variant availability, and checkout URL generation.

```bash
cd "$SHOPIFY_REPO"
cat > scripts/storefront-smoke.ts <<'TS'
import {storefrontClient, PRODUCTS_QUERY, CART_CREATE_MUTATION} from '../packages/commerce/src/index';
const domain = process.env.SHOPIFY_STORE;
const publicToken = process.env.SHOPIFY_STOREFRONT_PUBLIC_TOKEN;
if (!domain || !publicToken) throw new Error('Set SHOPIFY_STORE and SHOPIFY_STOREFRONT_PUBLIC_TOKEN');
const query = storefrontClient({domain, publicToken, apiVersion: process.env.SHOPIFY_API_VERSION || '2026-10'});
const products = await query<{products: {nodes: Array<{title: string; variants: {nodes: Array<{id: string; availableForSale: boolean}>}}>}}>(PRODUCTS_QUERY, {first: 10});
const variant = products.products.nodes.flatMap(p => p.variants.nodes).find(v => v.availableForSale);
if (!variant) throw new Error('Publish an available variant to this storefront channel');
const result = await query<{cartCreate: {cart: {checkoutUrl: string; totalQuantity: number} | null; userErrors: Array<{message: string}>}}>(CART_CREATE_MUTATION, {input: {lines: [{merchandiseId: variant.id, quantity: 1}]}});
if (result.cartCreate.userErrors.length || !result.cartCreate.cart) throw new Error(JSON.stringify(result.cartCreate.userErrors));
if (result.cartCreate.cart.totalQuantity !== 1) throw new Error('Unexpected cart quantity');
console.log('Catalog and cart passed; checkout URL returned:', Boolean(result.cartCreate.cart.checkoutUrl));
TS
read -r -s 'SHOPIFY_STOREFRONT_PUBLIC_TOKEN?Paste the PUBLIC Storefront token: '
printf '\n'
export SHOPIFY_STOREFRONT_PUBLIC_TOKEN
bun scripts/storefront-smoke.ts
unset SHOPIFY_STOREFRONT_PUBLIC_TOKEN
```

Obtain the **public** token through the Headless channel. This creates an unpaid cart; it does not place an order. Never supply an Admin or private Storefront token to this helper.

## 11. Native mobile application

### Step 20 — Create the Expo starter

**Explanation:** Expo supplies native iOS/Android screens while Shopify remains the shared commerce backend.

```bash
cd "$SHOPIFY_REPO"
bunx create-expo-app@latest apps/mobile
cd "$SHOPIFY_REPO/apps/mobile"
bun add '@agency/commerce@workspace:*'
bun add @shopify/checkout-kit-react-native
bunx expo install expo-dev-client expo-auth-session expo-secure-store
bunx expo-doctor
```

Keep the Expo-generated React/React Native versions; do not force the web app's React version onto mobile. Expo supports Bun workspaces and automatic Metro monorepo configuration. [Expo monorepos](https://docs.expo.dev/guides/monorepos/), [Checkout Kit](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit).

### Step 21 — Configure and run native checkout

**Explanation:** Checkout Kit needs compiled native modules, so it must run in a development build rather than Expo Go.

1. Set `ios.bundleIdentifier`, `android.package`, and an app URL `scheme` in the Expo app configuration for this client.
2. Add `EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN`, `EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN`, and `EXPO_PUBLIC_SHOPIFY_API_VERSION` to the mobile `.env`; only public storefront values belong here.
3. Wrap the app root with `ShopifyCheckoutProvider` from `@shopify/checkout-kit-react-native` using the installed SDK's configuration types.
4. Build a product screen using `@agency/commerce`, invoke `cartCreate`, check `userErrors`, and pass its `checkoutUrl` to `useShopifyCheckout().present(checkoutUrl, callbacks)`.
5. Use the SDK completion/failure/dismiss callbacks and confirm resulting orders through Shopify, not a locally invented payment status.
6. Implement Customer Account OAuth with PKCE, registered mobile redirects, and secure token storage; a public app cannot protect a client secret.
7. Rebuild native binaries after changing Checkout Kit or its native dependencies; keep iOS and Android SDK components aligned.

```bash
cd "$SHOPIFY_REPO/apps/mobile"
bunx expo run:ios
```

Run Android separately after configuring its emulator/toolchain:

```bash
cd "$SHOPIFY_REPO/apps/mobile"
bunx expo run:android
```

These commands may generate native projects and update platform dependencies; review those changes. Verify the installed SDK's minimum iOS/Android/React Native versions before distributing. The screen/provider wiring is an explicit implementation task, not completed by dependency installation. [Checkout Kit usage](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit), [buyer authentication](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/authenticate-checkouts).

## 12. Normalize workspace ownership

### Step 22 — Assign package names and one lockfile

**Explanation:** One root lockfile and explicit workspace ownership prevent nested generators from creating competing dependency trees.

Run after generating the selected apps and extensions:

```bash
cd "$SHOPIFY_REPO"
node --input-type=module <<'JS'
import fs from 'node:fs';
import path from 'node:path';
const names = {storefront:'@agency/storefront', admin:'@agency/admin', mobile:'@agency/mobile'};
for (const [folder, name] of Object.entries(names)) {
  const dir = path.join('apps', folder);
  const file = path.join(dir, 'package.json');
  if (!fs.existsSync(file)) continue;
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  p.name = name;
  p.private = true;
  delete p.workspaces;
  delete p.packageManager;
  if (folder === 'mobile') {
    p.scripts = {...p.scripts, dev: 'expo start --dev-client', typecheck: 'tsc --noEmit'};
  }
  fs.writeFileSync(file, JSON.stringify(p, null, 2) + '\n');
  for (const lock of ['package-lock.json','yarn.lock','pnpm-lock.yaml','bun.lock','bun.lockb']) {
    const target = path.join(dir, lock);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  }
}
JS
bun install
bun pm untrusted
bunx turbo run build --dry=json > /tmp/shopify-turbo-build-plan.json
```

Review any blocked dependency lifecycle scripts and trust only packages whose documented build steps require them using `bun pm trust PACKAGE_NAME`, then rerun installation/checks. Do not blindly trust all scripts.

If a scaffold created its own `.git` directory, preserve any needed history elsewhere and remove **only that generated nested Git metadata** before adding it to the parent repository; otherwise Git records an embedded repository rather than the source files. Inspect first:

```bash
cd "$SHOPIFY_REPO"
find apps themes -name .git -prune -print
```

This guide does not delete nested Git histories automatically. Review generated app extension manifests for duplicate package names and make names unique if needed.

## 13. Shared design tokens

### Step 23 — Create platform-neutral branding values

**Explanation:** Tokens share brand decisions across web, theme, and native UI without forcing incompatible components together.

```bash
cd "$SHOPIFY_REPO"
mkdir -p packages/design-tokens/src
cat > packages/design-tokens/package.json <<'JSON'
{
  "name": "@agency/design-tokens", "private": true, "version": "0.0.0",
  "type": "module", "exports": {".": "./src/index.ts", "./tokens.json": "./tokens.json"}
}
JSON
cat > packages/design-tokens/tokens.json <<'JSON'
{
  "colors": {"brand": "#245B47", "text": "#17201B", "background": "#FFFFFF"},
  "spacing": {"small": 8, "medium": 16, "large": 24},
  "radius": {"control": 8}
}
JSON
cat > packages/design-tokens/src/index.ts <<'TS'
import tokens from '../tokens.json';
export {tokens};
TS
bun install
```

**Implementation:** Consume the JSON/TS values in native styles and web CSS generation; map Liquid colors and spacing to editable theme settings. Keep Polaris styling within its supported customization APIs. Store client overrides separately, and version tokens with the client code.

## 14. AI service and commerce protocols

### Step 24 — Add AI dependencies and a local service boundary

**Explanation:** AI-specific dependencies and server code remain outside buyer bundles and Shopify's extension sandboxes.

This creates a **local service shell**, not a complete shopping assistant.

```bash
cd "$SHOPIFY_REPO"
mkdir -p packages/ai/src apps/agent-service/src
cat > packages/ai/package.json <<'JSON'
{
  "name": "@agency/ai", "private": true, "version": "0.0.0", "type": "module",
  "exports": {".": "./src/index.ts"}
}
JSON
cat > packages/ai/src/index.ts <<'TS'
export const commerceToolPolicy = {
  catalogReads: 'allowed',
  cartChanges: 'buyer-directed',
  paymentsAndRefunds: 'explicit-approval-required',
} as const;
TS
cat > apps/agent-service/package.json <<'JSON'
{
  "name": "@agency/agent-service", "private": true, "version": "0.0.0", "type": "module",
  "scripts": {"dev": "tsx watch src/server.ts", "start": "tsx src/server.ts", "typecheck": "tsc --noEmit"}
}
JSON
cat > apps/agent-service/tsconfig.json <<'JSON'
{
  "compilerOptions": {"target": "ES2022", "module": "NodeNext", "moduleResolution": "NodeNext", "strict": true, "noEmit": true, "types": ["node"]},
  "include": ["src/**/*.ts"]
}
JSON
cat > apps/agent-service/src/server.ts <<'TS'
import {createServer} from 'node:http';
const server = createServer((request, response) => {
  if (request.method !== 'GET' || request.url !== '/health') {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {'Content-Type': 'application/json'});
  response.end(JSON.stringify({status:'ok', assistantConfigured:false}));
});
server.listen(4100, '127.0.0.1', () => console.log('Local service: http://127.0.0.1:4100/health'));
TS
cd "$SHOPIFY_REPO/packages/ai"
bun add ai zod
cd "$SHOPIFY_REPO/apps/agent-service"
bun add '@agency/ai@workspace:*' '@agency/commerce@workspace:*'
bun add --dev tsx typescript @types/node
bun run dev
```

In another terminal, run `curl --fail http://127.0.0.1:4100/health`; `assistantConfigured:false` deliberately reports the remaining work.

**Required implementation sequence:** Choose a model/provider → inspect the installed `ai` package's version-matched docs → configure server-only credentials → implement schema-validated tools → add bounded model/tool execution → add authenticated chat endpoint → add streaming UI → add request limits and cost budgets → verify actual tool results → deploy. Do not expose this development shell as an unauthenticated production agent.

A model dependency does not include model hosting, API credits, merchant authorization, or a catalog integration. The AI SDK is an optional third-party library, not a Shopify service. [AI SDK docs](https://ai-sdk.dev/docs/introduction).

### Step 25 — Add UCP discovery support

**Explanation:** Discovering the store's UCP profile identifies supported protocol capabilities before an agent invokes them.

```bash
cd "$SHOPIFY_REPO"
mkdir -p packages/ucp/src
cat > packages/ucp/package.json <<'JSON'
{
  "name": "@agency/ucp", "private": true, "version": "0.0.0", "type": "module",
  "exports": {".": "./src/index.ts"}
}
JSON
cat > packages/ucp/src/index.ts <<'TS'
export async function discoverShopifyUcp(domain: string) {
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(domain)) throw new Error('Invalid Shopify domain');
  const response = await fetch(`https://${domain}/.well-known/ucp`, {redirect: 'error'});
  if (!response.ok) throw new Error(`UCP discovery HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}
TS
curl --fail --silent --show-error "https://$SHOPIFY_STORE/.well-known/ucp" | jq .
```

| Interface | Endpoint / role | Integration requirement |
|---|---|---|
| Developer MCP | Local `@shopify/dev-mcp` | Documentation/schema tooling; no merchant credentials. |
| Storefront UCP MCP | `https://STORE.myshopify.com/api/ucp/mcp` | Agent profile, capability negotiation, current tool schemas. |
| Global Catalog MCP | `https://catalog.shopify.com/api/ucp/mcp` | Current catalog access rules and agent profile. |
| Cart MCP | Store UCP endpoint | Buyer-directed cart operations; updates replace full cart state. |
| Checkout / Order MCP | Advertised UCP services | Capability-specific authentication/signatures and buyer authorization. |
| Customer Accounts MCP | Buyer account integration | Separate authenticated customer context. |
| Your custom merchant MCP server | Your app/backend | Authenticated merchant session and tool-specific permissions. |

**Manual implementation:** Publish your own HTTPS agent profile; send its URI in `meta.ucp-agent.profile`; negotiate supported versions; validate requests/results against current tool schemas; store session/cart identifiers securely; enforce buyer approval for consequential actions. Do not copy Shopify's sample agent identity into production.

The discovery helper does not implement an MCP server/client, tool loop, or checkout. Do not assume anonymous Catalog access permits order reads or checkout completion; apply the relevant capability's documented authentication. [Agent profile negotiation](https://shopify.dev/docs/agents/profiles), [Catalog interfaces](https://shopify.dev/docs/agents/catalog), [cart migration](https://shopify.dev/changelog/posts/storefront-mcp-cart-tools-are-being-deprecated-in-favour-of-ucp-cart-mcp).

### Step 26 — Configure Shopify developer AI tooling

**Explanation:** Developer MCP gives your coding assistant Shopify documentation and schema tools without granting store administration.

Add this server entry to the configuration supported by your MCP-capable editor; merge it with existing entries rather than overwriting them:

```json
{
  "mcpServers": {
    "shopify-dev-mcp": {
      "command": "npx",
      "args": ["-y", "@shopify/dev-mcp@latest"]
    }
  }
}
```

**Manual:** Restart the editor, confirm the server is connected, and ask it to retrieve and validate the exact API/extension schema before generating Shopify code. Editor configuration formats differ; this JSON is for clients that accept `mcpServers`. The Shopify AI Toolkit also has an installation flow in the official guide. [Shopify AI Toolkit](https://shopify.dev/docs/apps/build/ai-toolkit).

## 15. Merchant data, workflows, and integrations

### Step 27 — Configure metafields and metaobjects

**Explanation:** Structured Shopify data gives themes, apps, and headless frontends a common merchant-managed content model.

1. Shopify Admin → Settings → Custom data: create typed product fields such as dimensions, materials, and warranty details.
2. Create a metaobject definition for reusable records such as size guides, FAQs, or brand stories.
3. Set storefront access only for data buyers should read and configure entries for publication where required.
4. Bind fields to theme dynamic sources or request permitted data through Storefront GraphQL.
5. Use app-owned definitions for app-specific configuration and test access permissions from the appropriate API context.
6. Commit your definition/migration scripts and sample schemas; do not commit production customer exports.

Reference: [custom data](https://shopify.dev/docs/apps/build/custom-data).

### Step 28 — Implement webhooks and background processing

**Explanation:** Verified webhooks and durable jobs keep external systems synchronized despite retries or temporary downtime.

1. Preserve the template's app-uninstalled and scope-update behavior.
2. Add required subscriptions in generated app configuration with routes matching the selected topics.
3. Authenticate using the template's webhook authentication helper before processing payloads.
4. Deduplicate deliveries using Shopify delivery identifiers and persist work before acknowledging success.
5. Process CRM/ERP/warehouse/AI calls through durable jobs with retry, backoff, and a failure queue.
6. Add applicable privacy/compliance webhook handlers and data-retention/deletion behavior.
7. Test real delivery, duplicate delivery, failures, and uninstallation cleanup; synthetic payload tests alone do not verify registration.

```bash
cd "$SHOPIFY_REPO/apps/admin"
shopify app webhook trigger --help
```

Use the command's interactive/current topic options to trigger a supported test delivery, then verify your stored event and job result. [Webhook documentation](https://shopify.dev/docs/apps/build/webhooks).

### Step 29 — Configure Flow and merchant service modules

**Explanation:** Each business service combines native merchant settings with only the custom code its requirements need.

| Module | Shopify/admin work | Custom implementation / verification |
|---|---|---|
| Flow | Install Flow and enable a test workflow. | Wire triggers/actions and observe a completed workflow execution. |
| Markets | Configure markets, languages, currencies, and shipping availability. | Forward buyer context and verify prices/checkout for each market. |
| B2B | Confirm current eligibility and configure companies/catalogs where supported. | Verify company authentication and buyer-specific pricing. |
| Subscriptions | Choose a selling-plan app or approved custom integration. | Display plans and verify recurring purchase lifecycle behavior. |
| Bundles | Configure an appropriate bundle app/model. | Verify inventory and checkout behavior for component items. |
| Discounts | Configure codes/automatic discounts or activate Functions. | Verify eligibility, combinations, rounding, and exclusions. |
| Payments | Complete provider onboarding in Shopify Admin. | Test successful, failed, and abandoned payments with approved test facilities. |
| Shipping/tax | Configure locations, zones, delivery rates, registrations, and providers. | Verify representative destinations and fulfillment paths. |
| POS | Configure locations, devices, and app placement. | Exercise inventory/order synchronization on supported hardware. |
| SEO/search | Configure navigation, redirects, metadata, filters, and product publication. | Verify canonical URLs, structured data, sitemap, robots, and search results. |
| Marketing/CRM | Install selected services and grant their specific permissions. | Verify consent, attribution, unsubscribe handling, and synchronization. |
| Support/loyalty/returns | Configure an existing app or implement app modules. | Authorize customer operations and verify the complete workflow. |
| App billing | Choose distribution and supported pricing/billing mechanisms. | Verify test subscriptions, cancellation, and entitlements. |

Do not silently install every marketplace app or buy subscriptions for a universal starter; each client chooses the services they need. Shopify platform/backend services remain hosted by Shopify. [Apps documentation](https://shopify.dev/docs/apps), [Flow documentation](https://shopify.dev/docs/apps/build/flow).

## 16. Commerce on existing websites

### Step 30 — Save an embedded-commerce integration starting point

**Explanation:** Storefront Web Components can add commerce to an existing marketing site without building a separate Hydrogen storefront.

```bash
cd "$SHOPIFY_REPO"
cat > examples/web-components/index.html <<'HTML'
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Embedded Shopify commerce</title></head>
<body>
  <script src="https://cdn.shopify.com/storefront/web-components.js"></script>
  <!-- Replace the store-domain value and add product/collection templates before use. -->
  <shopify-store store-domain="https://replace-with-your-store.myshopify.com" country="IN" language="en">
  </shopify-store>
</body>
</html>
HTML
```

Follow the official product/collection/cart template examples to render a working buying experience; the connection element alone renders no product catalog. Use only a public token if additional storefront data requires one. [Web Components getting started](https://shopify.dev/docs/api/storefront-web-components/getting-started).

For a WordPress client, evaluate Shopify's supported WordPress commerce integration separately; WordPress needs its own PHP/plugin hosting and is not another JavaScript workspace in this Shopify boilerplate.

## 17. Agent development instructions

### Step 31 — Add repository rules and task templates

**Explanation:** Shared instructions make implementation and review expectations explicit for future coding sessions.

```bash
cd "$SHOPIFY_REPO"
cat > AGENTS.md <<'MD'
# Shopify engineering rules
- Read the relevant official Shopify schema and docs before changing an API integration.
- Keep Admin/private tokens and model credentials in server-only environments.
- Derive merchant identity from verified sessions; isolate every client's secrets and data.
- Preserve the Shopify template's authentication, session, and webhook helpers.
- Keep Hydrogen's request-scoped state separate for every request and buyer.
- Keep Oxygen code compatible with Web APIs; do not assume a Node filesystem exists.
- Use public Storefront APIs in native clients and browser bundles.
- Check GraphQL errors and mutation userErrors; never invent commerce success.
- Implement the selected extension's activation step as well as its generated code.
- Require authorized buyer/merchant approval for payments, refunds, and sensitive writes.
- Keep generated extension UIDs and production configuration under controlled review.
- Run affected type/build/test checks and record manual Shopify verification.
- Use separate client repositories from this template; never reuse client credentials.
- Do not use parallel agents unless the user explicitly requests them.
MD
cat > .agents/templates/task.md <<'MD'
# Feature implementation
- Requirement and business outcome:
- Shopify capability, plan, target, and distribution eligibility:
- Official documentation and API version:
- Merchant settings and access scopes:
- Files/packages affected:
- Data/authentication boundaries:
- Acceptance checks, including failure paths:
- Implementation and activation steps:
- Build/type/test results:
- Manual web/mobile/Shopify verification:
- Deployment, rollback, and client handover:
MD
cat > .agents/workflows/delivery.md <<'MD'
Requirements → architecture decision → technical specification → test plan → implementation → integration → automated verification → review → Shopify/device QA → deployment → client documentation.
MD
```

These files document a workflow; they do not install editor plugins or automatically start agents.

## 18. Verification and GitHub CI

### Step 32 — Run local validation

**Explanation:** Independent checks expose integration failures before code is reused for another client.

```bash
cd "$SHOPIFY_REPO"
bun install
bun run typecheck
bun run test
bun run build
bun run check:theme
cd "$SHOPIFY_REPO/apps/admin"
shopify app build
cd "$SHOPIFY_REPO/apps/mobile"
bunx expo-doctor
```

Turbo runs scripts that packages actually define; it does not create missing tests. Confirm the dry-run task list includes the intended packages. Native compilation, merchant authentication, extension placement, external providers, and checkout still require the checks below.

| Area | Minimum evidence before release |
|---|---|
| Catalog | Correct publication, pagination, variant selection, sold-out behavior, and currency. |
| Cart | Correct add/update/remove, discount behavior, persistence, and invalid input handling. |
| Checkout | Test-mode payment succeeds/fails correctly and creates the expected order. |
| Accounts | Login/logout, OAuth callbacks, account isolation, refresh, and expired-token handling. |
| Admin app | Install/reinstall, scope changes, expired sessions, uninstall cleanup, shop isolation. |
| Extensions | Actual target rendering/activation, eligibility, backend auth, failure behavior. |
| Functions | Fixtures cover boundaries, money rounding, combinations, and invalid carts. |
| Webhooks | Signature rejection, duplicate delivery, retry, durable processing, deletion flow. |
| Mobile | iOS and Android device runs, deep links, checkout callbacks, secure storage. |
| SEO/performance | Metadata, canonical URLs, sitemap, noindex previews, images, and real page measurements. |
| Analytics | Consent acceptance/rejection, event accuracy, duplicate prevention. |
| AI/UCP | Schema validation, tool isolation, prompt-injection handling, denied writes, buyer approval. |
| Recovery | Database backup/restore, failed migration, application rollback, extension rollback. |

### Step 33 — Add a CI workflow

**Explanation:** Pull requests repeat deterministic checks without automatically deploying merchant changes.

```bash
cd "$SHOPIFY_REPO"
cat > .github/workflows/validate.yml <<'YAML'
name: Validate
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - name: Read pinned Bun version
        id: bun
        run: echo "version=$(node -p 'require("./package.json").packageManager.split("@")[1]')" >> "$GITHUB_OUTPUT"
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: ${{ steps.bun.outputs.version }}
      - run: bun install --frozen-lockfile
      - run: bun run typecheck
      - run: bun run test
      - run: bun run build
      - run: bun run check:theme
      - name: Build app extensions
        working-directory: apps/admin
        run: bunx shopify app build
YAML
```

For a storefront build that needs environment values, provide the generated template's documented build-time variables through a GitHub environment using test-store values. Do not expose production secrets to untrusted pull requests. Native/device checks and authenticated external integration checks belong in separate gated jobs.

### Step 34 — Commit and create the reusable GitHub template

**Explanation:** A private template provides clean client repositories while preserving shared starter history.

Before committing, check that generated nested `.git` folders have been resolved and `.env` files are ignored:

```bash
cd "$SHOPIFY_REPO"
git check-ignore apps/storefront/.env apps/admin/.env apps/mobile/.env
git status --short
git add .
git diff --cached --stat
```

Review staged files for credentials, database files, customer data, and local URLs. Then:

```bash
cd "$SHOPIFY_REPO"
git commit -m "Create Shopify agency starter"
gh auth login
gh repo create shopify-agency-starter --private --source=. --remote=origin --push
gh repo edit --template
```

**Interactive:** Select the intended GitHub account/organization; if a repository of that name already exists, choose a unique name instead of overwriting it.

To create a client project later, replace the owner/client names:

```bash
gh repo create YOUR_GITHUB_OWNER/client-shopify --private --template YOUR_GITHUB_OWNER/shopify-agency-starter --clone
```

Create a fresh Shopify app record and channel/storefront credentials per client; never reuse the template's development app ID, store tokens, session secrets, or OAuth redirects unchanged.

## 19. Deployment

### Step 35 — Deploy the Hydrogen storefront

**Explanation:** Oxygen runs the storefront Worker and serves built assets after the linked environment is configured.

```bash
cd "$SHOPIFY_REPO/apps/storefront"
bun run typecheck
bun run build
```

For a **current template that outputs `dist/client` and `dist/server`**, deploy using:

```bash
cd "$SHOPIFY_REPO/apps/storefront"
shopify hydrogen deploy --assets-dir dist/client --worker-dir dist/server
```

If your generated template outputs different paths, use its generated deployment script/paths instead; do not guess. Oxygen requires a compatible Worker build, not a generic Node server. Review the returned deployment URL and environment before assigning the live domain. Use the channel's production variables and set secrets omitted by environment pulls. [Oxygen deployment](https://shopify.dev/docs/storefronts/hydrogen/deploy/oxygen), [runtime requirements](https://shopify.dev/docs/storefronts/hydrogen/deploy/oxygen/runtime).

**Monorepo GitHub integration:** Configure the storefront build context as `apps/storefront` while installing dependencies from the repository root; adapt Shopify's generated Oxygen workflow to the monorepo rather than assuming its standalone defaults fit. Store an Oxygen deployment token as a CI secret for the intended environment. [Deploy CLI flags](https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-deploy).

### Step 36 — Deploy the app backend and app version separately

**Explanation:** Your host runs server routes and sessions, while Shopify deploys extension code and app configuration.

1. Choose a supported Node host using the official deployment instructions.
2. Provision persistent session storage; the template's local SQLite database is not a shared production database unless deliberately hosted on persistent storage with suitable operational constraints.
3. Build the app from its generated scripts and apply its database migrations using the chosen provider's release process.
4. Set the generated server environment values, including the app URL, client credentials, and database configuration.
5. Create/select a production app configuration; align `application_url`, OAuth redirects, and webhook routes with the deployed HTTPS backend.
6. Verify install/auth/webhook/session flows against the deployed backend before release.

```bash
cd "$SHOPIFY_REPO/apps/admin"
bun run build
shopify app config link
shopify app config use
shopify app deploy
```

**Interactive:** Select the intended production app/configuration and review release changes. `shopify app deploy` deploys configuration/extensions; it **does not host your web backend**. Do not substitute a dev tunnel for hosting. [App deployment](https://shopify.dev/docs/apps/launch/deployment), [hosted backend setup](https://shopify.dev/docs/apps/launch/deployment/deploy-to-hosting-service).

### Step 37 — Build and distribute mobile binaries

**Explanation:** Signed mobile builds are distributed through Apple/Google rather than deployed to Oxygen.

```bash
cd "$SHOPIFY_REPO/apps/mobile"
bunx eas-cli@latest login
bunx eas-cli@latest build:configure
bunx eas-cli@latest build --platform ios --profile production
bunx eas-cli@latest build --platform android --profile production
```

**Interactive/manual:** Configure developer accounts, signing credentials, version numbers, app icons, privacy disclosures, permission descriptions, support URLs, and store review submissions. Review the configured build profiles before running cloud builds. Set the Expo/Bun version and monorepo build context explicitly as needed. [Expo build setup](https://docs.expo.dev/build/setup/).

### Step 38 — Release remaining services and merchant configuration

**Explanation:** Each runtime and Shopify-hosted feature needs its own activation and rollback procedure.

- **Liquid:** Upload an unpublished theme, complete preview review, then publish through Shopify Admin.
- **Extensions/Functions:** Release the app version and complete the feature's editor/API activation.
- **AI service:** Implement the authenticated API and tool layer, choose a host, supply server credentials, and verify actual agent workflows.
- **Flow:** Enable verified workflows and inspect runs on representative store events.
- **Domain:** Configure the intended online-store/headless domain and verify SSL and OAuth/checkout redirects.
- **App distribution:** Select custom distribution or complete public App Store review; configure billing/entitlements where applicable.
- **Merchant services:** Complete payment/shipping/tax/provider setup and client staff permissions.

There is no provider-neutral command that provisions and deploys every app backend or AI service; use the selected host's documented procedure after choosing its database, runtime, and credentials.

## 20. Cost and reuse model

| Component | Runs where | Cost/ownership distinction |
|---|---|---|
| Core commerce and Liquid | Shopify | Merchant plan, provider transaction terms, and optional apps apply. |
| Hydrogen on Oxygen | Shopify's eligible hosting environments | Verify current plan eligibility and limits; subscription alone does not deploy local code. |
| Alternate frontend hosting | Selected provider | Provider compute/build/bandwidth pricing applies. |
| Embedded app backend | Your chosen host | Server, database, jobs, and observability remain your responsibility. |
| Extensions/Functions | Shopify-supported runtime | Plan/distribution limits and app operations still apply. |
| Mobile | Buyer devices + build/store services | Signing, developer accounts, build services, and maintenance may cost extra. |
| AI | Your service + model provider | Hosting, tokens, tool calls, and supporting storage may cost extra. |
| CRM/email/support/POS | Shopify and selected vendors | Service-specific subscriptions, devices, and usage charges may apply. |

This guide intentionally gives no unverified numerical prices; check the selected plan and provider before purchasing.

Use a central agency template to create **separate client repositories and credentials**. Share stable packages through versioned releases or deliberate template updates. A monorepo is a source-code arrangement; it is not automatically a multi-tenant SaaS system.

## 21. Completion record

Mark each area honestly after running the guide:

| Area | Result provided by these setup steps | Further work before client release |
|---|---|---|
| Workspace/Git/CI | Reusable configuration and validation workflow | Run it on the actual generated packages. |
| Liquid | Official reference theme and preview/upload commands | Client UI, content, accessibility, and storefront QA. |
| Hydrogen | Current interactive template/setup workflow | Real store/account configuration and end-to-end acceptance. |
| Admin app | Supported app template and installation workflow | Business modules, production database/hosting, and scope review. |
| Extensions/Functions | Official scaffolds and activation instructions | Feature logic, target placement, eligibility, and tests. |
| Commerce package | Working public API helper, queries, and smoke script | Full operations, generated types, buyer context, and resilient UX. |
| Mobile | Expo starter, shared dependency, and native checkout integration steps | Screens, provider wiring, OAuth, device tests, and distribution. |
| AI | AI dependency package and truthful local health service | Model, tools, authorization, chat UI, evaluations, and hosting. |
| UCP/MCP | Discovery helper and current protocol/service map | Profiles, authenticated client/tool implementation, negotiated schemas. |
| Merchant services | Complete configuration/activation checklist | Client-specific choices, approvals, data, and real workflow checks. |

**Verification performed:** All 37 shell blocks passed `zsh -n`; generated JSON configurations and the GitHub Actions YAML parsed successfully; 23 example files were extracted for inspection; both included commerce validation tests passed. Shopify login, interactive scaffolding, authenticated store operations, native builds, and deployments were not executed while producing this guide. Those checks remain part of running the setup, and the complete generated application stack has not been integration-tested.

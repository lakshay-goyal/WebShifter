# WordPress Ecosystem & Agency Architecture — Deep Research Report

## Executive summary, scope, assumptions and methodology

This report answers the full architecture brief supplied in the uploaded master prompt, including WordPress and WooCommerce ecosystem mapping, traditional versus headless architecture, plugins and APIs, mobile commerce, AI/MCP/agentic commerce, hosting, tooling, a reusable agency monorepo, an executable bootstrap, deployment/cost modelling, agency services, Shopify-to-WordPress conceptual mapping and a developer-focused learning roadmap. fileciteturn0file0

**Research snapshot:** 23 October 2026. The user-provided prompt states 24 October 2026; the environment date available to this research session is 23 October 2026, so all "current" statements below use 23 October as the cut-off. The most recent stable WordPress release I verified is **WordPress 7.1.3**, released 6 October 2026. WordPress currently requires at least PHP 7.4 and MySQL 5.7 or MariaDB 10.3, although modern agency projects should use a materially newer PHP baseline. citeturn0search5turn0search17 The latest stable WooCommerce release I verified is **WooCommerce 11.2.1**, released 9 October 2026. citeturn1search0

The most important conclusion is that **there should not be one universal rendering architecture for every agency client**. There should instead be one universal *engineering platform* capable of producing several deployment shapes:

1. **Block-theme WordPress as the default website architecture.** For small businesses, content sites and ordinary WooCommerce stores, use WordPress rendering, a custom block theme, `theme.json`, patterns and purpose-built blocks. This provides the strongest combination of merchant independence, plugin compatibility, SEO simplicity, low infrastructure cost and editorial flexibility. WordPress's block-theme system uses block templates, while `theme.json` provides a structured styling/configuration layer integrated with the Site Editor. citeturn7search5turn23search4turn23search7
2. **Native WooCommerce storefronts as the default commerce architecture.** Do not go headless merely because your team knows React. Keeping Woo's checkout, payment extensions, cart/session behaviour and plugin-rendered features in their native environment substantially reduces integration surface. Woo's Store API exists specifically for customer-facing product/cart/checkout clients, whereas its authenticated REST API exists for privileged store operations. citeturn13search1turn13search2turn13search3
3. **Next.js headless storefronts as a deliberate premium architecture.** Choose them when the client genuinely benefits from a bespoke interaction model, unusual compositional UI, multi-channel frontend, advanced personalisation or an application-like customer experience. A headless build introduces a second runtime, cache invalidation, preview/editorial integration, SEO responsibility and checkout/plugin compatibility work; React expertise does not remove those costs.
4. **A WordPress plugin is the correct home for business functionality that must survive a theme change.** Blocks, APIs, WooCommerce rules, webhooks, background jobs, integrations, custom admin screens and domain logic should generally live in plugins rather than themes. WordPress's Plugin API is built around actions and filters, and must-use plugins provide an additional always-loaded layer for agency/platform concerns. citeturn7search0turn14search7turn23search17
5. **Bedrock is a sensible agency baseline for self-hosted projects, but not a requirement imposed on every client.** Current Bedrock provides Composer-managed WordPress, environment-oriented configuration and a cleaner application layout; current Bedrock requires PHP 8.3+. WordPress Core should consequently be a Composer dependency rather than committed to Git. citeturn20search5turn20search16
6. **WordPress's AI situation has changed materially.** WordPress 6.9 introduced the Abilities API; WordPress 7.0 added the provider-independent AI Client and Connectors infrastructure; WordPress also maintains an official MCP Adapter and agent-skills repository. WooCommerce has canonical product/order abilities and an official MCP integration path, although Woo explicitly labels the current MCP implementation as a **developer preview**. citeturn2search10turn3search0turn3search1turn3search2turn21search0
7. **WooCommerce is not yet an official UCP/ACP-native commerce platform in the way Shopify is positioning itself.** UCP itself is an open agentic-commerce protocol spanning discovery, checkout and post-purchase, and ACP is an open commerce interoperability layer used by OpenAI. I found third-party WordPress/WooCommerce UCP and ACP implementations, but did not verify a first-party WooCommerce UCP or ACP adapter. Treat such Woo implementations as emerging integrations, not core functionality. citeturn4search4turn4search9turn5search0turn5search4turn5search7
8. **For mobile, share the domain layer, not blindly the UI layer.** Expo has first-class monorepo/workspace support including Bun, and a Next.js/Expo repository can share TypeScript schemas, commerce clients, domain logic, validation, analytics contracts and design tokens. Native UI, navigation, secure storage, payment surfaces, push notifications and other platform integrations remain platform-specific. citeturn17search1turn17search2
9. **Do not make unrelated clients tenants of the same WordPress installation simply for code reuse.** WordPress Multisite deliberately shares one WordPress installation and users while sites have separate content tables. That is suitable for an organisational network, not a substitute for isolated client repositories, credentials, databases and deployments. citeturn14search1turn14search10turn14search16
10. **Your real reusable asset should be three layers:** a template repository, versioned agency packages/plugins, and deployment/runbook automation. This allows client codebases to evolve independently without turning every client into a tenant of an agency-operated monolith.

### Assumptions and missing constraints

No client geography, payment provider, average catalogue size, peak traffic, availability SLA, data-residency regime, budget, preferred WordPress host, plugin-licence portfolio or mobile-app-store strategy was provided. Accordingly, the report assumes independent small-to-enterprise client installations; PHP 8.3+ as the new-project agency baseline; MariaDB/MySQL as WordPress's primary database; GitHub-hosted repositories; Docker for development; Bun as the JavaScript package manager where the underlying project supports it; and separate production runtimes where architectural boundaries require them. WordPress itself permits older PHP, while WooCommerce 11.2 still has a PHP 7.4 minimum; WooCommerce has announced that 11.6, planned for February 2027, will require PHP 8.1+, and currently recommends PHP 8.3 or newer. citeturn0search17turn20search0turn20search12

The research prioritised WordPress, WooCommerce, WP-CLI, WordPress.com, WPGraphQL, Roots/Bedrock, Next.js, Bun, Expo, UCP and ACP primary documentation. Current documentation was preferred over historical tutorials; experimental and preview features are labelled as such rather than treated as production guarantees.

## WordPress ecosystem map and complete capability catalogue

**Deliverable A — WordPress ecosystem map**

```mermaid
flowchart TB
    A[WordPress ecosystem]

    A --> C[WordPress Core]
    A --> H[Hosting / Operations]
    A --> W[Web presentation]
    A --> P[Plugins / Extensions]
    A --> E[WooCommerce]
    A --> API[APIs / Headless]
    A --> M[Mobile]
    A --> AI[AI / Agents]
    A --> D[Developer tooling]

    C --> C1[Posts / Pages / CPTs]
    C --> C2[Taxonomies / Metadata]
    C --> C3[Users / Roles / Capabilities]
    C --> C4[Hooks: actions + filters]
    C --> C5[REST API]
    C --> C6[Abilities API]
    C --> C7[Settings / Options / HTTP / Cron / DB APIs]

    W --> W1[Classic themes]
    W --> W2[Block themes]
    W2 --> W3[Site Editor / FSE]
    W2 --> W4[theme.json]
    W --> W5[Patterns]
    W --> W6[Custom Gutenberg blocks]
    W6 --> W7[Interactivity API]

    P --> P1[Normal plugins]
    P --> P2[MU plugins]
    P --> P3[React admin apps]
    P --> P4[Blocks]
    P --> P5[REST endpoints]
    P --> P6[Webhooks / integrations]
    P --> P7[Background jobs]

    E --> E1[Catalogue]
    E --> E2[Cart / Checkout]
    E --> E3[Orders / HPOS]
    E --> E4[Inventory]
    E --> E5[Payments / Shipping / Tax]
    E --> E6[Extensions]
    E --> E7[Store API]
    E --> E8[REST API]
    E --> E9[Abilities / MCP]

    API --> API1[WordPress REST]
    API --> API2[Woo REST]
    API --> API3[Woo Store API]
    API --> API4[WPGraphQL]
    API --> API5[Custom REST]
    API --> API6[Next.js storefront]

    M --> M1[Expo / React Native shopper app]
    M --> M2[Official Woo merchant app]
    M --> M3[Shared TS domain packages]

    AI --> AI1[AI Client]
    AI --> AI2[Connectors]
    AI --> AI3[Abilities]
    AI --> AI4[WordPress MCP Adapter]
    AI --> AI5[Woo abilities]
    AI --> AI6[Custom agent services]
    AI --> AI7[UCP / ACP adapters]

    H --> H1[WordPress.com]
    H --> H2[Managed WordPress]
    H --> H3[Self-hosted VPS / Cloud]
    H --> H4[WordPress VIP]
    H --> H5[Separate Next.js runtime]
    H --> H6[Separate agent runtime]

    D --> D1[WP-CLI]
    D --> D2[wp-env / Docker]
    D --> D3[Composer / Bedrock]
    D --> D4[create-block / wp-scripts]
    D --> D5[Bun / Turborepo]
    D --> D6[Testing / CI / Plugin Check]
```

At the platform level, **WordPress.org** is the open-source software and ecosystem; a self-hosted installation means you choose infrastructure and operational responsibility. **WordPress.com** is a managed commercial hosting/service platform for WordPress. In 2026, an important change from older advice is that plugin installation is available on **all paid WordPress.com plans**, not just Business/Commerce. citeturn22search0turn22search10 **WordPress VIP** is the enterprise Automattic platform, with managed WordPress and Node.js application support, rather than simply another cheap shared WordPress host. citeturn9search10turn9search14

WordPress Core remains primarily a PHP application whose extensibility model is the Plugin API: actions let code react to events; filters transform values. Its Common APIs also include metadata, options, settings, database, HTTP, security, transient and other APIs. citeturn7search0turn23search16 This is the mental model an experienced Node/React developer should internalise first: in WordPress, you are usually **extending a running application through lifecycle hooks and registered capabilities**, not constructing an application bootstrap from an empty server process.

A **classic theme** owns PHP templates and presentation. A **block theme** expresses templates in block markup, with an `index.html` template and the Site Editor capable of editing the site's composition. `theme.json` provides structured global and block settings/styles; its current format is version 3. citeturn7search5turn23search4 Custom blocks are the principal editor extensibility unit. WordPress's Interactivity API provides a standard mechanism for interactive frontend blocks rather than requiring every interactive feature to ship an independent client runtime. citeturn7search7turn7search3

**Deliverable B — capability and service catalogue**

| Domain | Native/current platform capability | Maturity / ownership | When to build custom code | Agency opportunity |
|---|---|---|---|---|
| Content modelling | Posts, pages, CPTs, taxonomies, metadata | WordPress Core | Bespoke domain entities, workflows or validation | Structured CMS implementations |
| Site presentation | Classic themes; block themes; Site Editor; patterns; `theme.json` | Core | Distinctive design systems, bespoke layouts | Sites, rebrands, editorial systems |
| Interactive UI | Blocks + Interactivity API | Core | Product configurators, calculators, rich content | Premium UX development citeturn7search3turn7search7 |
| Business extensions | Plugins, hooks, settings/admin APIs | Core | Client-specific domain behaviour | Reusable agency plugins citeturn7search0turn23search17 |
| Mandatory platform rules | MU plugins | Core | Agency security/bootstrap/hosting conventions that must always load | Managed-site platform layer citeturn14search7 |
| API integration | WordPress REST API | Core | New resources/actions not covered natively | Headless/mobile/SaaS integration citeturn6search3 |
| GraphQL | WPGraphQL plugin | Open-source third-party project | Custom fields/types/resolvers | GraphQL-first headless builds citeturn14search2turn14search21 |
| Commerce | WooCommerce | First-party Automattic/Woo plugin | Unique products, pricing, fulfilment, commerce workflows | Store builds and retainers citeturn20search2 |
| Customer storefront API | Woo Store API | WooCommerce | Bespoke fields/routes where extension API is insufficient | Headless shopping UX citeturn13search3 |
| Privileged commerce API | Woo REST API v3 | WooCommerce | Domain-specific orchestration | ERP, WMS, CRM, accounting integration citeturn13search1 |
| Orders at scale | HPOS dedicated order storage | WooCommerce | Extensions must use Woo CRUD rather than assuming `wp_posts` | Extension modernisation/performance work citeturn13search0 |
| Payments | Payment Gateway API + Checkout-block registration | WooCommerce | New gateway or unusual payment workflow | Gateway engineering citeturn13search4 |
| Background workloads | WP-Cron; Action Scheduler commonly used by Woo | Core / Woo ecosystem | Reliable imports, sync, webhooks, bulk processing | Automation/integration services citeturn14search19 |
| Mobile merchant management | WooCommerce iOS/Android app | First-party Woo | Merchant-specific mobile workflow | Usually integrate existing app instead of rebuilding citeturn15search0turn15search3 |
| Shopper mobile apps | No first-party Woo equivalent to a complete Shopify-style native shopper SDK/Checkout Kit verified | Custom architecture | Premium customer apps | Expo/React Native commerce |
| AI execution layer | AI Client + Connectors | WordPress Core from 7.0 | Provider configuration and domain-specific applications | AI feature engineering citeturn3search0turn3search7 |
| Machine-action capability layer | Abilities API | WordPress Core from 6.9 | Register your own typed capabilities | Agent-ready plugins citeturn2search10 |
| MCP | Official WordPress MCP Adapter | First-party project/plugin | Agent workflows and permission model | AI operations integration citeturn3search1turn3search3 |
| Woo MCP | Woo abilities projected via WordPress MCP Adapter | Woo developer preview | Merchant agents, specialised extension abilities | High-differentiation service citeturn21search0 |
| Agentic-commerce protocols | UCP/ACP exist externally | Protocols; no verified first-party Woo UCP/ACP adapter | Adapter/service required | Emerging R&D offering citeturn4search4turn4search9 |
| Multi-site estates | WordPress Multisite | Core | Related brands/regional sites under common governance | Network platforms, not arbitrary client consolidation citeturn14search1 |

### The WordPress application mental model

A typical request lifecycle is conceptually:

```mermaid
flowchart LR
    R[HTTP request] --> B[wp-config / bootstrap]
    B --> C[WordPress Core loads]
    C --> MU[MU plugins]
    MU --> P[Normal plugins]
    P --> T[Theme setup]
    T --> Q[Main query / route]
    Q --> H[Actions + filters]
    H --> O[HTML or REST response]
```

That differs fundamentally from building an Express or Next.js server where the application code directly defines the entire request graph. WordPress already owns bootstrap, routing, user/session management, content persistence and much of the runtime. Your code usually **registers itself with WordPress**, then executes when the relevant hook, REST route, block, admin page or commerce event is reached. WordPress documents its extensibility around actions/filters and the broad Common APIs rather than treating themes as the only application surface. citeturn7search0turn23search16

## Architecture decision matrix: themes, plugins, WooCommerce, headless APIs and mobile

**Deliverable C — architecture decision matrix**

| Architecture | Rendering / code location | Editing experience | Plugin compatibility | Commerce / checkout | Infra burden | Best use |
|---|---|---|---|---|---|---|
| Classic PHP theme | PHP templates in WordPress | Mature wp-admin editor; less whole-site block control | **Highest** for conventional frontend plugins | Native Woo | One main runtime | Legacy sites; projects constrained by classic-theme ecosystem |
| Block theme / Site Editor | WordPress renders block templates; theme uses `theme.json` | **Excellent** visual site/content editing | Very high | Native Woo | One main runtime | **Default new content/business site** citeturn7search5turn23search4 |
| Block theme + custom blocks | Same, plus JS/React editor components and optional interactive frontend | Excellent when block constraints are well designed | Very high | Native Woo | One main runtime + build tooling | **Default premium WordPress architecture** |
| Headless WordPress + Next.js REST | Next.js renders; WP is CMS/API | WordPress editing remains, but frontend preview fidelity requires work | Backend plugins work if their data/behaviour is exposed; presentation plugins often do not | Requires explicit integration | WP + Next deployment | Bespoke sites/application UX citeturn6search3turn16search7 |
| Headless WordPress + WPGraphQL | Same, GraphQL data layer | Same headless trade-off | Same; GraphQL extensions needed for plugin data | Commerce needs WooGraphQL or REST/Store API | WP + Next | Complex content graphs and colocated frontend queries citeturn14search2 |
| Hybrid | WordPress renders most routes; React/Next serves selected experiences | Strong where WP remains authoritative | Higher than fully headless | Keep native checkout where possible | Potentially two runtimes | Migration, account portals, configurators, premium microsurfaces |
| Native Woo storefront | WordPress/block/classic theme + Woo frontend | Excellent merchant operability | **Best Woo extension compatibility** | **Native** | Lowest commerce complexity | **Default ordinary WooCommerce store** |
| Headless Woo | Next/mobile uses Store API for shopper flows and REST/BFF for privileged operations | Merchant still manages Woo backend | Frontend-dependent extensions require explicit recreation | Custom integration; gateway compatibility must be tested | Highest | Premium/custom/multi-channel commerce |

Block themes are not "low-code WordPress" in an architectural sense. They are WordPress's native modern theme model and can contain a tightly governed design system, custom blocks, patterns, PHP integrations and JavaScript interactivity. `theme.json` explicitly integrates structured theme styles into the editor so that the theme, Core and user customisations can participate in one styling system. citeturn23search4turn23search7

### Which architecture should your agency choose?

For an experienced React/Next developer, **knowing React is not by itself a reason to choose headless WordPress**. Headless should solve a customer requirement.

| Client type | Recommended default | Why |
|---|---|---|
| Small-business marketing site | Custom block theme + patterns | Least operational complexity and highest merchant independence |
| Standard Woo store | Block theme + native Woo + custom plugin | Maximum extension/checkout compatibility |
| Premium branded store | Block theme + bespoke blocks first; headless only when interaction requirements justify it | Keeps operational reliability while allowing strong visual differentiation |
| Highly customised interactive commerce | Next.js + Woo Store API + BFF/plugin integration | Developer control and application-level UX justify decoupling |
| Content-heavy publication | Block theme unless cross-channel/API requirements are dominant | Native editorial model remains a major advantage |
| Enterprise content platform | WordPress/VIP; block or headless according to organisational requirements | Enterprise hosting/governance may dominate frontend choice citeturn9search10turn9search14 |
| Frequent nontechnical editing | Block theme + curated blocks/patterns | Editors work directly with final layout |
| Native mobile requirement | WordPress/Woo backend + web architecture appropriate to site + Expo app sharing domain packages | Mobile should consume the same authoritative commerce backend |

A practical decision tree is:

```mermaid
flowchart TD
    A[New client requirement] --> B{Commerce?}
    B -- No --> C{Does a separate frontend provide concrete business value?}
    C -- No --> D[Block theme + custom blocks]
    C -- Yes --> E[Next.js headless or hybrid]

    B -- Yes --> F{Can native Woo meet UX and channel requirements?}
    F -- Yes --> G[Block theme + native Woo checkout]
    F -- No --> H{Is custom frontend value worth an additional runtime + checkout integration?}
    H -- No --> G
    H -- Yes --> I[Next.js headless storefront]

    I --> J[Store API for shopper state]
    I --> K[BFF/server APIs for privileged operations]
    I --> L{Native mobile too?}
    L -- Yes --> M[Expo app + shared commerce/domain packages]
    L -- No --> N[Web only]

    G --> O{Native mobile too?}
    O -- Yes --> M
```

### Plugins are closer to platform extensions than Shopify apps — but not equivalent

A WordPress plugin can execute **inside the WordPress PHP process**, register hooks, change data models, create REST routes, add database tables, load admin JavaScript, register Gutenberg blocks, alter WooCommerce checkout, receive webhooks and run background work. A Shopify app normally interacts with Shopify through the app/API/extension contracts rather than running arbitrary server-side code inside Shopify's commerce runtime. Therefore, "WordPress plugin = Shopify app" is only a rough product-level analogy, not an architectural equivalence.

A single plugin can contain many cohesive features. The boundary should be **domain cohesion**, not one plugin per tiny feature. A useful agency plugin might own a client's ERP sync, admin settings, Woo hooks, webhooks, scheduled sync jobs and API endpoints together. If the code changes business behaviour and should survive a theme switch, it belongs in a plugin. If it solely determines visual presentation, it belongs in the theme. WordPress explicitly recommends plugin-based blocks so functionality is not lost on a theme change. citeturn10search5turn23search17

Use an **external backend service** instead of WordPress PHP when the workload needs independent scaling, long-running workers, GPU/LLM execution, high-volume event processing, cross-client SaaS tenancy, a language/runtime unavailable on the WordPress host, or isolation from WordPress request latency. Keep capability enforcement and authoritative commerce changes on the WordPress/Woo side where appropriate.

```mermaid
flowchart TB
    WP[WordPress]
    PL[agency-commerce plugin]

    PL --> PHP[PHP domain services]
    PL --> HOOKS[Actions / Filters]
    PL --> REST[REST endpoints]
    PL --> BLOCKS[Blocks]
    PL --> ADMIN[React admin app]
    PL --> JOBS[Scheduled / background jobs]
    PL --> WEBHOOKS[Webhooks]
    PL --> AB[Abilities]

    BLOCKS --> JS[JS / TS / React]
    ADMIN --> JS

    PHP --> WC[WooCommerce CRUD APIs]
    PHP --> DB[WordPress DB / metadata APIs]
    JOBS --> AS[Action Scheduler]
    WEBHOOKS --> EXT[External SaaS / ERP / CRM]
    REST --> WEB[Next.js / mobile]
    AB --> MCP[MCP Adapter]
    MCP --> AGENT[AI agent]
```

WordPress's hooks form the plugin/event layer, while Action Scheduler provides a traceable job queue heavily used in WooCommerce for deferred workloads. citeturn7search0turn14search19 For order code, do **not** assume Woo orders remain ordinary posts: HPOS uses dedicated order tables, and Woo explicitly tells extension authors to use WooCommerce CRUD APIs rather than direct `wp_posts`/`postmeta` operations. citeturn13search0

### WooCommerce development surface

WooCommerce's model covers products and variations, product attributes/categories, customers, carts, coupons, orders and line items, inventory, tax, shipping, payments, refunds and reporting; extensions add domains such as subscriptions, memberships, bookings, B2B rules and marketplaces. Woo is an open-source commerce application built on WordPress rather than a remote SaaS API that happens to expose products. citeturn20search2

For new code, think in three primary access layers:

| Layer | Trust model | Good for | Do not use it for |
|---|---|---|---|
| Woo PHP/CRUD APIs | Code executing inside trusted WordPress | Plugins, checkout rules, order/inventory logic | External clients |
| Woo Store API `/wc/store/v1` | Customer-facing/session-oriented | Product browsing, cart, shipping, checkout | Arbitrary customer lookup, admin/store settings citeturn13search3 |
| Woo REST API `/wc/v3` | Authenticated privileged API | Orders, products, customers, inventory, integrations | Shipping API credentials to browsers/mobile apps citeturn13search1 |

The Store API deliberately restricts exposed data to public information or the **current shopper/session**. Cart writes and checkout use nonce protection or a Cart Token; the Cart Token is particularly useful to headless clients because it can represent cart state without relying solely on a Woo browser cookie. citeturn13search6turn6search13turn6search14

For payment extensions, modern Checkout Blocks expose client-side payment registration while actual payment processing remains tied to Woo's server-side payment gateway machinery. citeturn13search4 This matters for headless architecture: implementing a React cart is relatively straightforward; obtaining parity with the full ecosystem of checkout/payment extensions is the difficult part.

**Agency scenario mapping:**

| Requirement | Preferred implementation |
|---|---|
| Furniture catalogue/store | Woo products/variations + block theme; custom plugin for material/size business rules |
| Complex configurator | Custom React/block UI; calculate/validate authoritative price server-side in Woo plugin |
| Multiple warehouses | Woo authoritative inventory + dedicated connector/plugin to WMS; queue sync work |
| ERP order sync | Woo hooks → Action Scheduler job → ERP API; idempotent external IDs |
| Loyalty programme | Established plugin if requirements fit; otherwise domain plugin with customer/order metadata |
| Subscription business | Proven subscription extension before custom recurring billing |
| Accounting integration | Existing supported connector where adequate; custom integration only for unsupported workflows |
| CRM | Order/customer events → webhook/queue → CRM |
| AI shopping assistant | Retrieval/product tools over Store API plus server-side agent/BFF; final checkout through Woo-controlled flow |
| Merchant operations agent | Woo abilities → WordPress MCP Adapter → approved agent client |

### WordPress API inventory and authentication

WordPress's core API surface includes hooks/actions/filters, REST, metadata, options, settings, transients, HTTP, database, users/roles/capabilities and other Common APIs. citeturn23search16 Add the block-editor APIs, Block API and Interactivity API for editor/frontend extensions, and Woo's specialised commerce APIs for stores. citeturn7search7turn7search3turn13search2

**REST versus GraphQL:** WordPress REST is first-party and ubiquitous. WPGraphQL is a separate free/open-source plugin providing an extensible GraphQL schema and is attractive when components need nested, declarative graphs with colocated fragments. citeturn6search3turn14search2 For Woo, do not conflate WPGraphQL with WooCommerce Core: WooGraphQL is an extension project, while Woo's own experimental "Dual API" GraphQL engine was moved out of Core into a dedicated plugin in WooCommerce 11.2 and the Core proof-of-concept product/coupon endpoints were removed. citeturn14search4turn21search14

Authentication mechanisms are not interchangeable:

| Mechanism | Correct context |
|---|---|
| WordPress login cookie + `X-WP-Nonce` | Same-origin authenticated browser/admin requests |
| REST nonce | CSRF protection for a logged-in session; **not** independent authentication/authorisation |
| Application Password | Revocable per-application credential for REST/API integrations; use over HTTPS |
| Woo REST consumer key/secret | Trusted integration using Woo `/wc/v3`; never embed secrets in public frontend/mobile |
| Store API nonce | Customer-facing mutating Store API requests |
| Store API Cart Token | Headless cart/session continuity |
| OAuth/JWT plugin | Optional third-party authentication architecture; selection and threat model are your responsibility |

WordPress documents cookie authentication and its REST nonce for logged-in users, and Application Passwords as revocable application credentials. WordPress also explicitly warns that nonces are not authentication or authorisation mechanisms; capability checks remain necessary. citeturn6search0turn6search1turn6search7

### Next.js + React Native + WooCommerce

A strong mobile/web architecture is:

```mermaid
flowchart TB
    WP[WordPress + WooCommerce]
    STORE[Store API]
    REST[Woo REST / custom REST]
    PLUGIN[Agency commerce plugin]
    BFF[Next.js BFF / API layer]
    WEB[Next.js storefront]
    MOBILE[Expo React Native app]
    PACK[Shared TS packages]
    PAY[Payment provider / Woo checkout]

    WP --> STORE
    WP --> REST
    PLUGIN --> REST

    WEB --> BFF
    MOBILE --> BFF
    BFF --> STORE
    BFF --> REST

    PACK --> WEB
    PACK --> MOBILE
    PACK --> BFF

    STORE --> PAY
```

Expo explicitly supports Bun workspaces and monorepos, and current Expo documentation shows SDK 58 scaffolding with Bun. Node LTS is still required for some Expo/Bun operations. citeturn17search1turn17search2turn17search6

Share **types, Zod/validation schemas, API DTOs, GraphQL documents, Store API wrappers, price/cart domain logic, analytics events, translations and tokens**. Share UI only where the abstraction genuinely works across DOM and React Native. HTML semantics, CSS layout, web accessibility primitives, native navigation, secure storage, deep links, camera, push notifications, Apple/Google payment SDKs and platform lifecycle code should remain platform adapters.

The official Woo mobile application is a **merchant operations app**, including order/product management and POS capabilities; it is not a first-party shopper checkout SDK for your React Native application. citeturn15search0turn15search1turn15search4 I found no verified first-party Woo equivalent of Shopify Checkout Kit. For a shopper app, integrate Woo's Store API and carefully test each payment gateway; a hosted Woo checkout opened through an appropriate browser surface is often the compatibility fallback, while a truly native checkout requires gateway-specific engineering.

## AI, MCP and agentic commerce landscape

**Deliverable D — current AI/MCP/agentic commerce landscape**

WordPress's AI story in late 2026 is no longer simply "install an AI plugin". It now has several first-party infrastructure layers.

| Capability | Current status | Ownership | What it actually provides |
|---|---|---|---|
| Abilities API | In Core since WP 6.9 | WordPress Core | Typed registry of callable, permission-checked capabilities citeturn2search10 |
| Client-side abilities | WP 7.0 | WordPress Core packages | JS access to registered abilities citeturn2search1 |
| Public ability exposure metadata | Enhanced in WP 7.1 | WordPress Core | Controls discoverability/exposure, **not authorisation**; permission callback still matters citeturn2search3 |
| AI Client | WP 7.0 | WordPress Core | Provider-independent PHP interface for model requests; does not bundle a model/provider citeturn3search0 |
| Connectors | WP 7.0 | WordPress Core | Standard connection/provider configuration layer, initially useful for AI providers citeturn3search7 |
| WordPress MCP Adapter | Current official plugin/project; 0.7.0 first WordPress.org release | WordPress project | Projects abilities as MCP tools/resources/prompts over supported transports citeturn3search1turn3search3 |
| WordPress agent skills | Current official repository | WordPress project | Skills/instructions for AI development agents working on WordPress citeturn3search2 |
| Woo canonical abilities | In Woo Core | WooCommerce | Product/order domain operations with schemas and permissions citeturn21search1 |
| Woo MCP | **Developer preview** | WooCommerce + WP MCP Adapter | Exposes Woo abilities to MCP clients citeturn21search0 |
| Legacy Woo-specific MCP endpoint | Deprecated in current transition | WooCommerce | Transitional REST-derived path; Woo 11.3 is scheduled to remove it citeturn21search3 |
| Extensible Woo abilities fields | Planned/experimental in Woo 11.3 | WooCommerce | Extension-owned fields inside Woo abilities; not current stable 11.2 functionality citeturn21search8 |
| UCP | Current open agentic-commerce protocol | Cross-industry protocol | Discovery, checkout and post-purchase interoperability citeturn4search4 |
| ACP | Current open commerce protocol | OpenAI ecosystem | Agent/merchant commerce interoperability citeturn4search9 |
| First-party Woo UCP/ACP adapter | **Not verified** | — | Treat as a gap; third-party plugins exist but are early-stage citeturn5search0turn5search4turn5search7 |

WordPress 7.0's AI Client is particularly important architecturally: Core provides a provider-neutral API, but **does not ship an AI provider or silently enable model calls**. Provider plugins/configuration remain necessary. citeturn3search0 That is materially different from a vertically integrated SaaS commerce assistant.

WooCommerce's current MCP path is also more nuanced than "Woo has MCP". Woo's developer docs say Woo registers product/order abilities and the **separate WordPress MCP Adapter plugin** turns them into MCP-accessible tools; Woo labels this implementation a developer preview. citeturn21search0 WooCommerce 10.9 moved from REST-shaped MCP tools toward canonical domain abilities such as product query/create/update/delete and order query/status/note operations, with schema and permission metadata. citeturn21search1turn21search11

For WooCommerce 11.3, Woo has announced that product/order abilities will be enabled by default, the shared WordPress MCP Adapter becomes the required connection path, and the old Woo-specific `/wp-json/woocommerce/mcp` endpoint is removed. That is **future relative to the verified stable 11.2.1 release**, so do not build today's production integration as though 11.3 were already stable. citeturn1search0turn21search3

### What exists versus what you must build

**Developer-facing AI** is now the most mature first-party layer: WordPress agent skills, WordPress MCP Adapter, abilities, AI Client, Connectors, and even Expo's official Codex/agent integrations give your agency useful tooling for code and operations. Expo now documents an official MCP/skills integration for Codex, for example. citeturn3search2turn17search6turn17search13

**Merchant-facing operational AI** can be built on Woo abilities, but a complete WordPress equivalent to Shopify Sidekick should not be claimed. Woo marketplace extensions such as Kestrel AI provide specific content-generation features, while Woo's mobile app now has an AI support chat aimed at troubleshooting/support. Neither is a universal autonomous merchant administrator. citeturn21search6turn15search2

**Customer-facing shopping agents** are mostly application architectures rather than a single Core feature. Product recommendations, conversational shopping, comparisons, voice commerce and order-status assistants can use Woo's public Store API plus custom retrieval/tools. An agent that modifies carts, customer data, orders or refunds needs a trusted server-side layer and explicit authorisation.

```mermaid
sequenceDiagram
    participant U as Customer
    participant A as AI Agent
    participant T as Agent Tool Layer / MCP
    participant B as BFF / Permission Gateway
    participant W as WordPress + Woo
    participant P as Payment / Checkout

    U->>A: Find a sofa under £1,500
    A->>T: Search catalogue
    T->>B: Read-only product tool
    B->>W: Store API / approved ability
    W-->>A: Candidate products

    U->>A: Add the blue one
    A->>T: Request cart mutation
    T->>B: Customer-scoped cart action
    B->>W: Store API + Cart Token
    W-->>U: Updated cart

    U->>A: Buy it
    A-->>U: Present final cart, price, delivery, payment
    U->>B: Explicit confirmation
    B->>W: Create/advance checkout
    W->>P: Authorised payment flow
    P-->>W: Payment result
    W-->>U: Order confirmation
```

### Agent security model

The important security boundary is not MCP itself. It is the **ability/tool permission model behind it**. WordPress 7.1's public ability metadata controls exposure/discovery but explicitly does not replace `permission_callback`. citeturn2search3

For agency implementations, enforce:

- a dedicated agent identity with the minimum WordPress capabilities required;
- read-only tools by default and separate explicit write abilities;
- server-side validation of price, stock, order ownership and allowed transitions;
- explicit customer confirmation before purchase, cancellation, refund, address or payment-affecting actions;
- idempotency keys for external and financial operations;
- immutable audit records containing actor, tool, arguments, resulting resource IDs and outcome;
- no model-generated direct SQL;
- no Woo REST consumer secret embedded in a browser/mobile agent;
- strict schemas and allow-lists instead of free-form arbitrary WordPress method execution;
- rate limits and anomaly controls around destructive tools.

These controls fit WordPress's existing ability permission callbacks and Woo's schema-backed capabilities rather than bypassing them. citeturn21search1turn21search0

### UCP and ACP

UCP describes an open commerce protocol for agentic commerce with discovery, checkout and post-purchase capabilities and interoperability with transports/protocols including MCP. Google's current documentation also describes merchant-of-record participation and expanded cart/catalog capabilities. citeturn4search4turn4search12turn4search13 ACP is likewise an open commerce interoperability layer documented by OpenAI. citeturn4search9

For WooCommerce, the correct 2026 position is:

> **Build an adapter boundary, not UCP/ACP assumptions into your core domain model.**

Define your own internal commerce service interfaces — catalogue search, availability, cart, quote, checkout hand-off, order status — and adapt those to Store API/Woo internally. Then add UCP or ACP adapters as protocol-specific packages if/when a client's channel strategy requires them. Third-party WordPress.org implementations already demonstrate UCP/ACP interest, but their early version numbers and low installation counts make them inappropriate as universal agency infrastructure without independent review. citeturn5search0turn5search4turn5search7

## Universal monorepo, design system and agent-driven engineering

**Deliverable E — universal agency monorepo**

The key distinction is:

> **One repository can coordinate many applications; it does not make them one runtime.**

A technically clean master template is:

```text
wordpress-agency-starter/
├── apps/
│   ├── storefront/                 # Next.js — optional deployable
│   ├── mobile/                     # Expo — optional iOS/Android deployable
│   ├── agent-service/              # Bun/Node service — optional deployable
│   └── ops-dashboard/              # Optional external agency/client UI
│
├── wordpress/
│   ├── site/                       # Bedrock WordPress application
│   │   ├── composer.json
│   │   ├── composer.lock
│   │   ├── config/
│   │   ├── web/
│   │   │   ├── app/
│   │   │   └── wp/                 # Composer-installed Core; not Git source
│   │   └── .env.example
│   │
│   ├── plugins/
│   │   ├── agency-core/            # Client/business-domain WordPress plugin
│   │   ├── agency-commerce/        # Optional Woo-specific extension
│   │   └── agency-blocks/          # Block plugin
│   │
│   ├── themes/
│   │   └── agency-block-theme/
│   │       ├── style.css
│   │       ├── theme.json
│   │       ├── templates/
│   │       ├── parts/
│   │       └── patterns/
│   │
│   └── mu-plugins/
│       └── agency-platform/        # Minimal always-on platform rules
│
├── packages/
│   ├── commerce/                   # Framework-agnostic cart/catalog domain layer
│   ├── wordpress-api/              # WP REST clients
│   ├── store-api/                  # Woo Store API client
│   ├── graphql/                    # Documents/client where used
│   ├── schemas/                    # Zod/JSON schemas
│   ├── types/                      # Shared TS contracts
│   ├── design-tokens/              # Canonical token data
│   ├── analytics/                  # Cross-channel event contracts
│   ├── ai/                         # Prompts/tool schemas/policies, not secrets
│   └── config/                     # TS/ESLint/build config
│
├── services/
│   └── automation/                 # Optional n8n/workflow definitions
│
├── infrastructure/
│   ├── docker/
│   │   └── wordpress/
│   ├── deploy/
│   ├── migrations/
│   ├── backup/
│   └── scripts/
│
├── tests/
│   ├── e2e-web/
│   ├── api/
│   └── fixtures/
│
├── .agents/
│   ├── instructions/
│   ├── skills/
│   ├── architecture/
│   ├── workflows/
│   ├── templates/
│   ├── reviews/
│   └── checklists/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── runbooks/
│   ├── client/
│   └── rfc/
│
├── .github/
│   └── workflows/
├── package.json
├── bun.lock
├── turbo.json
├── composer.json                    # optional tooling-only PHP workspace root
├── AGENTS.md
└── README.md
```

### Why Bedrock belongs under `wordpress/site`

Bedrock is a WordPress **application skeleton**, not a JavaScript workspace package. Current Bedrock manages WordPress through Composer, separates configuration and environment variables from the public web root, and requires PHP 8.3+. citeturn20search5 Its standard structure puts WordPress Core under `web/wp` and application content under `web/app`. citeturn10search10

This means:

- **Do not commit WordPress Core.** Composer installs it.
- **Do commit `composer.lock`.** It defines the reproducible WordPress/PHP dependency graph.
- Third-party plugins installed through supported Composer repositories should be dependencies, not copied vendor source.
- Your own themes/plugins remain first-class source directories in the monorepo and are mounted/symlinked locally or assembled into a deployment artefact by CI.
- A plugin requiring its own Composer dependencies can have its own `composer.json`; do not force PHP code into Bun workspaces.
- Bun/Turborepo orchestrates JS/TS packages and build commands; Composer remains authoritative for PHP dependencies.
- The WooCommerce source repository itself uses its own development stack; you do not need to adopt Woo's internal pnpm workflow unless you are contributing to Woo Core. Woo's developer documentation specifically notes pnpm when building WooCommerce *from its repository*. citeturn20search7

Bedrock supports Composer-managed WordPress/plugin dependencies rather than checking them all into version control. Roots documents package-managed WordPress/plugin workflows, including WooCommerce as a package. citeturn10search0turn10search8

### Deployable units

| Component | Same repo? | Same runtime? | Production deployment |
|---|---:|---:|---|
| Bedrock WordPress | Yes | PHP only | Managed WordPress/VPS/cloud/VIP-compatible architecture |
| Custom theme | Yes | Runs inside WP | Bundled/deployed with WP |
| WP plugins | Yes | Runs inside WP | Bundled/deployed with WP |
| Next storefront | Yes | **No** | Vercel/Node/Bun-capable runtime |
| Expo app | Yes | **No** | iOS/Android binaries, typically EAS/app stores |
| Agent service | Yes | **No** | Server/container/function platform |
| n8n | Yes configs | Usually **No** | Managed n8n or separate service |
| Shared TS packages | Yes | Library, not deployment | Built into consuming apps |
| Design tokens | Yes | Library/data | Transformed into consuming platforms |

Vercel supports multiple projects rooted at different monorepo directories and supports Bun workspaces; Expo likewise has first-class workspace/monorepo support. citeturn19search0turn17search2

### Minimal versus comprehensive starter

The **minimal usable agency starter** should contain only:

```text
wordpress/site
wordpress/plugins/agency-core
wordpress/themes/agency-block-theme
packages/design-tokens
packages/schemas
infrastructure/docker
tests/e2e-web
.github/workflows
.agents
```

Add `apps/storefront` only for headless clients, `apps/mobile` only for app clients, and `apps/agent-service` only when you genuinely require an external AI runtime. This prevents the "universal template" from becoming a universal maintenance liability.

### Reusable client architecture

A **monorepo** is a source-control organisation technique.

A **template repository** is the starting snapshot from which a new client repository is created.

A **multi-tenant system** is one running application serving multiple customers through explicit tenant isolation.

**WordPress Multisite** is one WordPress installation hosting multiple sites that share Core and users while keeping site content tables separate. citeturn14search1turn14search10

A **shared SaaS service** is a separately deployed system that multiple client WordPress instances call.

These are not synonyms.

For unrelated clients, use:

```mermaid
flowchart TB
    TEMPLATE[Agency template]
    SHARED[Versioned private agency packages]

    TEMPLATE --> A[Client A repo]
    TEMPLATE --> B[Client B repo]
    TEMPLATE --> C[Client C repo]

    SHARED --> A
    SHARED --> B
    SHARED --> C

    A --> ADB[(Client A DB)]
    B --> BDB[(Client B DB)]
    C --> CDB[(Client C DB)]

    A --> APROD[Client A production]
    B --> BPROD[Client B production]
    C --> CPROD[Client C production]
```

This gives every client independent secrets, database, release cadence, WordPress version constraints, plugin licences and incident blast radius. Shared modules should be published/versioned internally using semantic releases so clients can upgrade deliberately rather than receiving breaking template changes automatically.

Use Multisite for a genuine network — for example, one corporation's country sites using common plugins/theme/governance. WordPress describes precisely this style of shared-resource use. citeturn14search1 Do not use it simply because your agency owns 40 unrelated websites.

### Universal design system

Keep the **canonical semantic tokens** platform-neutral:

```json
{
  "colour": {
    "brand": {
      "primary": "#...",
      "surface": "#...",
      "text": "#..."
    }
  },
  "space": {
    "sm": "0.5rem",
    "md": "1rem",
    "lg": "2rem"
  },
  "radius": {
    "sm": "4px",
    "md": "8px"
  }
}
```

Generate/adapt those tokens into:

```text
packages/design-tokens/
├── tokens.json                 # canonical semantic source
├── generated/
│   ├── css-vars.css
│   ├── theme-json.tokens.json
│   ├── react.ts
│   └── native.ts
└── clients/
    └── client-a.json           # overrides
```

For WordPress, translate tokens into `theme.json` presets. WordPress presets generate standard CSS custom properties and make choices available to the editor. citeturn23search13 Current `theme.json` can configure global, element and block styles and is integrated with the Site Editor. citeturn23search4turn23search7

Do **not** try to share every component implementation between Gutenberg, Next.js and React Native. Share design intent, tokens, variant definitions and behavioural contracts; implement platform-specific components where semantics differ. A WordPress Button block, HTML `<button>` and React Native `Pressable` are not the same runtime primitive.

Figma fits above the code implementation layer:

```text
Brand strategy
      ↓
Figma variables/components
      ↕ reviewed synchronisation
Canonical token JSON in Git
      ↓
┌─────────────┬─────────────┬──────────────┐
│ theme.json  │ React/CSS   │ React Native │
└─────────────┴─────────────┴──────────────┘
```

Figma remains the editable design artefact; Git-tracked token data is the reproducible software artefact. Do not assume a Figma component automatically becomes a production Gutenberg/React Native component.

### Agent-driven development environment

Recommended structure:

```text
.agents/
├── instructions/
│   ├── global.md
│   ├── wordpress.md
│   ├── woocommerce.md
│   ├── typescript.md
│   └── security.md
├── skills/
│   ├── block-development.md
│   ├── plugin-development.md
│   ├── woo-extension.md
│   ├── rest-api.md
│   └── release.md
├── architecture/
│   ├── boundaries.md
│   ├── data-ownership.md
│   └── deployment-map.md
├── workflows/
│   ├── feature.md
│   ├── hotfix.md
│   ├── migration.md
│   └── parallel-work.md
├── templates/
│   ├── requirement.md
│   ├── rfc.md
│   ├── technical-spec.md
│   ├── test-plan.md
│   └── adr.md
├── reviews/
│   ├── php.md
│   ├── frontend.md
│   ├── commerce.md
│   └── security.md
└── checklists/
    ├── definition-of-done.md
    └── release.md
```

WordPress itself now publishes an official `agent-skills` project covering WordPress-oriented development tasks, so your agency skills should extend rather than blindly duplicate those conventions. citeturn3search2 Expo similarly now scaffolds agent context and documents official Codex/Expo skills/MCP support. citeturn17search6turn17search13

Your workflow should be:

```mermaid
flowchart LR
    R[Requirements] --> RFC[RFC]
    RFC --> S[Technical spec]
    S --> T[Test plan]
    T --> W[Parallel workstreams]
    W --> I[Integration]
    I --> V[Deterministic verification]
    V --> CR[Code review]
    CR --> QA[Final QA]
    QA --> DOC[Client docs + insights]
```

"Agent says done" must never be a completion criterion. Completion requires deterministic evidence: static analysis, unit/integration tests, browser tests, API contract tests, screenshots where relevant, database migration checks, no unexpected Git diff, build artefacts, security checks and acceptance criteria tied back to the RFC.

## Executable agency bootstrap, hosting, deployment, cost and quality model

**Deliverable F — step-by-step setup**

The commands below form a **scaffolded development baseline**, not an assertion that a payment gateway, customer authentication, production caching, monitoring or AI provider is automatically production-ready merely because dependencies exist.

Current official tooling supports Homebrew WP-CLI installation, `@wordpress/create-block`, `wp-env`, current Next.js scaffolding, Bun and Expo/Bun workflows. `wp scaffold block` is deprecated in favour of `@wordpress/create-block`. citeturn12search0turn10search5turn10search17turn11search1turn16search1turn17search1

**Prerequisites**

Use Node LTS even though Bun is the primary package manager. Next.js currently requires at least Node 20.9, modern `create-block` documentation requires Node 22.13+, and Expo explicitly says Node LTS remains required for some Bun-backed scaffolding. A Node 22 LTS baseline therefore avoids unnecessary incompatibility. citeturn16search1turn10search7turn17search1

```bash
# Working directory: anywhere
brew update

# Runtime / build tooling
brew install node@22
brew install oven-sh/bun/bun
brew install php@8.3
brew install composer
brew install wp-cli

# Docker Desktop is normally installed as an application:
brew install --cask docker

# Verify
node --version
bun --version
php --version
composer --version
wp --info
docker --version
docker compose version
git --version
```

Bun officially supports Homebrew and verification through `bun --version`. citeturn16search0 The PHP 8.3 baseline aligns with current Bedrock requirements and WooCommerce's recommended modern environment. citeturn20search5turn20search0

**Initialise the monorepo**

```bash
# Working directory: parent folder where you want the project
mkdir wordpress-agency-starter
cd wordpress-agency-starter
git init

mkdir -p \
  apps \
  packages/{commerce,wordpress-api,store-api,schemas,types,design-tokens,analytics,ai,config} \
  wordpress/{plugins, themes,mu-plugins} \
  infrastructure/docker/wordpress \
  tests/{e2e-web,api,fixtures} \
  .agents/{instructions,skills,architecture,workflows,templates,reviews,checklists} \
  docs/{architecture,decisions,runbooks,client,rfc} \
  .github/workflows

BUN_VERSION="$(bun --version)"

cat > package.json <<JSON
{
  "name": "wordpress-agency-starter",
  "private": true,
  "version": "0.1.0",
  "packageManager": "bun@${BUN_VERSION}",
  "workspaces": [
    "apps/*",
    "packages/*",
    "wordpress/plugins/*",
    "wordpress/themes/*"
  ],
  "scripts": {
    "dev": "turbo run dev --parallel",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "check": "bun run lint && bun run typecheck && bun run test && bun run build"
  }
}
JSON

bun add --dev turbo@latest typescript@latest

cat > turbo.json <<'JSON'
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [
        ".next/**",
        "!.next/cache/**",
        "dist/**",
        "build/**",
        "coverage/**"
      ]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^lint"]
    },
    "typecheck": {
      "dependsOn": ["^typecheck"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    }
  }
}
JSON
```

Expo officially recognises Bun/npm/Yarn workspace definitions in the root `package.json`, which is exactly why the workspace declaration above is useful. citeturn17search2

**Create the Composer-managed WordPress application**

```bash
# Working directory: wordpress-agency-starter/
composer create-project roots/bedrock wordpress/site

cd wordpress/site
cp .env.example .env
cd ../..
```

Bedrock's current documented installation command is `composer create-project roots/bedrock`; its requirements are PHP 8.3+ and Composer. citeturn20search5

Create a development `.env`:

```bash
# Working directory: repository root
cat > wordpress/site/.env <<'ENV'
DB_NAME='wordpress'
DB_USER='wordpress'
DB_PASSWORD='wordpress'
DB_HOST='db'

WP_ENV='development'
WP_HOME='http://localhost:8080'
WP_SITEURL="${WP_HOME}/wp"

AUTH_KEY='CHANGE_ME'
SECURE_AUTH_KEY='CHANGE_ME'
LOGGED_IN_KEY='CHANGE_ME'
NONCE_KEY='CHANGE_ME'
AUTH_SALT='CHANGE_ME'
SECURE_AUTH_SALT='CHANGE_ME'
LOGGED_IN_SALT='CHANGE_ME'
NONCE_SALT='CHANGE_ME'
ENV
```

Generate local salts:

```bash
cd wordpress/site

for KEY in \
  AUTH_KEY SECURE_AUTH_KEY LOGGED_IN_KEY NONCE_KEY \
  AUTH_SALT SECURE_AUTH_SALT LOGGED_IN_SALT NONCE_SALT
do
  VALUE="$(openssl rand -base64 48 | tr -d '\n')"
  perl -0pi -e "s|${KEY}='CHANGE_ME'|${KEY}='${VALUE}'|" .env
done

cd ../..
```

Never commit the resulting `.env`.

**Add Docker infrastructure**

```bash
# Working directory: repository root
cat > infrastructure/docker/wordpress/Dockerfile <<'DOCKER'
FROM php:8.3-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       curl git unzip libicu-dev libzip-dev \
    && docker-php-ext-install mysqli pdo_mysql intl zip \
    && a2enmod rewrite headers expires \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer

RUN curl -fsSL \
      https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar \
      -o /usr/local/bin/wp \
    && chmod +x /usr/local/bin/wp

ENV APACHE_DOCUMENT_ROOT=/var/www/html/web

RUN sed -ri \
      -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' \
      /etc/apache2/sites-available/*.conf \
      /etc/apache2/apache2.conf \
      /etc/apache2/conf-available/*.conf \
    && sed -ri 's/AllowOverride None/AllowOverride All/g' \
      /etc/apache2/apache2.conf

WORKDIR /var/www/html
DOCKER

cat > compose.yaml <<'YAML'
services:
  db:
    image: mariadb:10.11
    environment:
      MARIADB_DATABASE: wordpress
      MARIADB_USER: wordpress
      MARIADB_PASSWORD: wordpress
      MARIADB_ROOT_PASSWORD: root
    volumes:
      - wp_db:/var/lib/mysql
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 5s
      timeout: 5s
      retries: 20

  wordpress:
    build:
      context: .
      dockerfile: infrastructure/docker/wordpress/Dockerfile
    depends_on:
      db:
        condition: service_healthy
    ports:
      - "8080:80"
    volumes:
      - ./wordpress/site:/var/www/html
      - ./wordpress/plugins/agency-core:/var/www/html/web/app/plugins/agency-core
      - ./wordpress/plugins/agency-blocks:/var/www/html/web/app/plugins/agency-blocks
      - ./wordpress/themes/agency-block-theme:/var/www/html/web/app/themes/agency-block-theme

volumes:
  wp_db:
YAML

mkdir -p \
  wordpress/plugins/agency-core \
  wordpress/plugins/agency-blocks \
  wordpress/themes/agency-block-theme
```

Install the Bedrock dependencies and start:

```bash
docker compose build wordpress
docker compose run --rm wordpress composer install
docker compose up -d

docker compose ps
```

**Install WordPress**

```bash
# Working directory: repository root
docker compose exec wordpress wp core install \
  --path=web/wp \
  --url=http://localhost:8080 \
  --title="Agency Development Site" \
  --admin_user=agencyadmin \
  --admin_password='CHANGE_THIS_LOCAL_PASSWORD' \
  --admin_email='dev@example.test'
```

WP-CLI's standard Core workflow supports download/config/install operations; Bedrock has already supplied Core through Composer, so only installation against the database is needed here. citeturn12search6turn20search5

Verify:

```bash
docker compose exec wordpress wp core version --path=web/wp
docker compose exec wordpress wp option get siteurl --path=web/wp
```

**Install WooCommerce**

Prefer the Composer-managed dependency in the Bedrock application:

```bash
cd wordpress/site
composer require wp-plugin/woocommerce
cd ../..

docker compose exec wordpress wp plugin activate woocommerce --path=web/wp
docker compose exec wordpress wp plugin status woocommerce --path=web/wp
```

Alternatively, standard WordPress installs can use `wp plugin install woocommerce --activate`; WP-CLI documents that plugin installation syntax. citeturn12search1turn12search3

Woo still requires merchant configuration — country, currency, taxes, payment methods, shipping, emails and store policies. Installation is therefore **not** equivalent to a configured store.

**Create the block-theme boilerplate**

```bash
mkdir -p \
  wordpress/themes/agency-block-theme/templates \
  wordpress/themes/agency-block-theme/parts \
  wordpress/themes/agency-block-theme/patterns

cat > wordpress/themes/agency-block-theme/style.css <<'CSS'
/*
Theme Name: Agency Block Theme
Author: Agency
Version: 0.1.0
Text Domain: agency-block-theme
*/
CSS

cat > wordpress/themes/agency-block-theme/theme.json <<'JSON'
{
  "$schema": "https://schemas.wp.org/trunk/theme.json",
  "version": 3,
  "settings": {
    "appearanceTools": true,
    "layout": {
      "contentSize": "760px",
      "wideSize": "1200px"
    },
    "color": {
      "palette": [
        {
          "slug": "brand",
          "name": "Brand",
          "color": "#111111"
        },
        {
          "slug": "surface",
          "name": "Surface",
          "color": "#ffffff"
        }
      ]
    },
    "spacing": {
      "units": ["px", "rem", "vw", "%"]
    }
  },
  "styles": {
    "color": {
      "background": "var:preset|color|surface",
      "text": "var:preset|color|brand"
    }
  }
}
JSON

cat > wordpress/themes/agency-block-theme/templates/index.html <<'HTML'
<!-- wp:template-part {"slug":"header","tagName":"header"} /-->
<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
  <!-- wp:post-content /-->
</main>
<!-- /wp:group -->
<!-- wp:template-part {"slug":"footer","tagName":"footer"} /-->
HTML

cat > wordpress/themes/agency-block-theme/parts/header.html <<'HTML'
<!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group">
  <!-- wp:site-title /-->
  <!-- wp:navigation /-->
</div>
<!-- /wp:group -->
HTML

cat > wordpress/themes/agency-block-theme/parts/footer.html <<'HTML'
<!-- wp:group {"layout":{"type":"constrained"}} -->
<div class="wp-block-group">
  <!-- wp:paragraph -->
  <p>© Agency Client</p>
  <!-- /wp:paragraph -->
</div>
<!-- /wp:group -->
HTML

docker compose exec wordpress wp theme activate agency-block-theme --path=web/wp
```

A block theme requires block templates and WordPress's documentation identifies `templates/index.html` as the required fallback template. citeturn7search5 `theme.json` version 3 is the current format. citeturn23search4

**Create the custom agency plugin**

```bash
cat > wordpress/plugins/agency-core/agency-core.php <<'PHP'
<?php
/**
 * Plugin Name: Agency Core
 * Description: Client-specific application and integration layer.
 * Version: 0.1.0
 * Requires PHP: 8.3
 * Text Domain: agency-core
 */

declare(strict_types=1);

namespace Agency\Core;

if (! defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    public static function boot(): void
    {
        add_action('rest_api_init', [self::class, 'registerRoutes']);
    }

    public static function registerRoutes(): void
    {
        register_rest_route(
            'agency/v1',
            '/health',
            [
                'methods'             => 'GET',
                'callback'            => static fn (): array => [
                    'ok' => true,
                    'service' => 'agency-core',
                ],
                'permission_callback' => '__return_true',
            ]
        );
    }
}

Plugin::boot();
PHP

docker compose exec wordpress wp plugin activate agency-core --path=web/wp

curl -fsS http://localhost:8080/wp-json/agency/v1/health
```

For real data-modifying routes, replace public permissions with explicit authentication and capability checks. WordPress's security model distinguishes capability/authorisation from nonce protection. citeturn6search7

**Create Gutenberg block tooling**

Current WordPress guidance uses `@wordpress/create-block`; the older `wp scaffold block` command is deprecated. citeturn10search5turn10search17 Because the target directory already exists for the Docker mount, scaffold in a temporary path and move its contents:

```bash
rm -rf /tmp/agency-blocks
cd /tmp

npx @wordpress/create-block@latest agency-blocks

cd -
rsync -a --delete /tmp/agency-blocks/ wordpress/plugins/agency-blocks/

rm -rf wordpress/plugins/agency-blocks/node_modules
rm -f wordpress/plugins/agency-blocks/package-lock.json

bun install

docker compose exec wordpress wp plugin activate agency-blocks --path=web/wp
```

Treat the generated package scripts as the authoritative build commands for that generated version. Most WordPress hosts do not provide Node/Composer at runtime, so distribute built plugin/theme assets rather than expecting production to compile source. citeturn20search7

**Create the Next.js storefront**

Current Next.js supports Bun as a package-manager option and requires Node 20.9+; the App Router is the current primary architecture. citeturn16search1turn16search7

```bash
# Working directory: repo root
bunx create-next-app@latest apps/storefront --yes

cat > apps/storefront/.env.local.example <<'ENV'
NEXT_PUBLIC_WORDPRESS_URL=http://localhost:8080
WORDPRESS_URL=http://localhost:8080
ENV

cp apps/storefront/.env.local.example apps/storefront/.env.local
```

Create a Store API client:

```bash
mkdir -p packages/store-api/src

cat > packages/store-api/package.json <<'JSON'
{
  "name": "@agency/store-api",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts"
  }
}
JSON

cat > packages/store-api/src/index.ts <<'TS'
export interface WooProduct {
  id: number;
  name: string;
  slug: string;
  prices: {
    price: string;
    currency_code: string;
    currency_minor_unit: number;
  };
}

export async function getProducts(
  wordpressUrl: string,
): Promise<WooProduct[]> {
  const response = await fetch(
    `${wordpressUrl}/wp-json/wc/store/v1/products`,
    { next: { revalidate: 60 } },
  );

  if (!response.ok) {
    throw new Error(`Woo Store API failed: ${response.status}`);
  }

  return response.json() as Promise<WooProduct[]>;
}
TS
```

Add it to the storefront:

```bash
cd apps/storefront
bun add @agency/store-api@workspace:*
cd ../..
```

The Woo Store API is specifically intended for customer-facing product/cart/checkout functionality and exposes `/wp-json/wc/store/v1/...`. citeturn13search3

**Add commerce cart integration**

A headless cart should preserve the Store API's cart state and use its Cart Token rather than inventing a parallel cart database. Woo documents Cart Tokens as a headless-friendly mechanism and requires a Store API nonce or Cart Token for relevant mutations. citeturn6search13turn6search14

Conceptually:

```ts
export async function getCart(
  wordpressUrl: string,
  cartToken?: string,
) {
  const headers: Record<string, string> = {};

  if (cartToken) {
    headers["Cart-Token"] = cartToken;
  }

  const response = await fetch(
    `${wordpressUrl}/wp-json/wc/store/v1/cart`,
    { headers, cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`Cart request failed: ${response.status}`);
  }

  return {
    cart: await response.json(),
    cartToken: response.headers.get("Cart-Token"),
  };
}
```

Do **not** expose `/wc/v3` consumer secrets through `NEXT_PUBLIC_*`.

**Create the Expo mobile application**

At the current Expo transition, the official docs explicitly show SDK 58 scaffolding using Bun. citeturn17search6turn17search11

```bash
# Working directory: repository root
bun create expo apps/mobile --template default@sdk-58

cd apps/mobile
bun add @agency/store-api@workspace:*
cd ../..

bun install
```

Current Expo supports workspaces managed by Bun. citeturn17search2

For builds:

```bash
bun add --global eas-cli

cd apps/mobile
eas login
eas build:configure
eas build --platform all
```

EAS is a separate build/distribution service; `eas build --platform all` produces Android/iOS builds after project credentials/configuration are complete. citeturn17search5turn17search14

**Add shared schemas/domain packages**

```bash
cat > packages/schemas/package.json <<'JSON'
{
  "name": "@agency/schemas",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts"
  },
  "dependencies": {
    "zod": "latest"
  }
}
JSON

mkdir -p packages/schemas/src

cat > packages/schemas/src/index.ts <<'TS'
import { z } from "zod";

export const MoneySchema = z.object({
  amount: z.string(),
  currency: z.string().length(3),
  minorUnit: z.number().int().nonnegative(),
});

export type Money = z.infer<typeof MoneySchema>;
TS

bun install
```

Keep shared packages free of Next.js, browser DOM or React Native imports unless that package intentionally targets one of those runtimes.

**Add GraphQL when a client actually needs it**

WPGraphQL remains a separate open-source plugin and is actively maintained; in 2026 it moved to a monorepo development structure. citeturn14search0turn14search2

```bash
cd wordpress/site
composer require wp-graphql/wp-graphql
cd ../..

docker compose exec wordpress wp plugin activate wp-graphql --path=web/wp
```

Use WPGraphQL for WordPress content graphs. For WooCommerce data, separately evaluate current WooGraphQL compatibility or use Store API/REST. Do not assume WooCommerce Core's experimental Dual API is a stable replacement: Woo moved it to a separate plugin in 11.2 and removed the Core proof-of-concept endpoints. citeturn21search14

**Add the AI/MCP service**

```bash
mkdir -p apps/agent-service/src

cat > apps/agent-service/package.json <<'JSON'
{
  "name": "@agency/agent-service",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "bun --watch src/index.ts",
    "start": "bun src/index.ts",
    "typecheck": "tsc --noEmit"
  }
}
JSON

cd apps/agent-service
bun add ai @modelcontextprotocol/sdk
bun add --dev typescript @types/bun
cd ../..
```

This is only a **service scaffold**. It does not become a useful agent until you configure a model provider, tool schemas, authentication, permission policy, rate limits and audit logging.

For WordPress/Woo MCP itself, current Woo documentation gives the supported plugin command:

```bash
docker compose exec wordpress \
  wp plugin install mcp-adapter --activate --path=web/wp
```

WooCommerce explicitly says the adapter is separate, and its MCP integration is currently a developer preview. citeturn21search0

Use WordPress Application Passwords for a remote WordPress MCP connection rather than sharing a user's normal password. WordPress Application Passwords are revocable application credentials designed for programmatic access. citeturn6search1

**Authentication architecture**

Use:

```text
WordPress admin
  → WordPress cookies + REST nonce

Next.js server / trusted integration
  → Application Password or Woo REST credentials
  → secrets only server-side

Next.js browser
  → BFF session
  → Store API cart token for cart
  → never Woo REST consumer secret

Expo shopper app
  → agency/BFF customer auth
  → secure device token storage
  → customer-scoped API
  → never privileged Woo keys

MCP agent
  → dedicated WordPress identity
  → Application Password
  → explicitly permissioned abilities
```

**Testing**

WordPress provides official coding standards and Plugin Check; Plugin Check tests directory requirements plus security, accessibility, performance and other best-practice concerns. citeturn23search2turn23search5 Add project-specific PHP static analysis, PHPUnit/Pest, JS unit tests and Playwright.

A minimum CI quality gate should run:

```bash
# JS/TS
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run test
bun run build

# PHP dependency integrity
cd wordpress/site
composer validate --strict
composer install --no-interaction --prefer-dist
cd ../..

# WordPress runtime
docker compose up -d
docker compose exec wordpress wp core version --path=web/wp
docker compose exec wordpress wp plugin list --path=web/wp
```

Functional E2E suites should cover registration/login where applicable, variable products, cart, coupon, shipping, checkout, test payment, order creation, stock mutation, refunds, account history, block rendering, admin screens and every agent tool with both permitted and forbidden identities.

**GitHub CI**

```yaml
# .github/workflows/validate.yml
name: Validate

on:
  pull_request:
  push:
    branches: [main]

jobs:
  js:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bun run lint
      - run: bun run typecheck
      - run: bun run test
      - run: bun run build

  php:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.3'
          tools: composer
      - working-directory: wordpress/site
        run: composer validate --strict
      - working-directory: wordpress/site
        run: composer install --no-interaction --prefer-dist
```

Add separate E2E and WordPress integration workflows rather than pretending a successful TypeScript build proves checkout works.

**Deployment**

A commit from one repository can fan out into independent deployments:

```mermaid
flowchart LR
    G[GitHub main] --> CI[CI validation]

    CI --> WP[Build WordPress artefact]
    CI --> NEXT[Build Next storefront]
    CI --> MOB[Build Expo app]
    CI --> AG[Build agent service]

    WP --> WH[WordPress host]
    NEXT --> V[Vercel / Node runtime]
    MOB --> EAS[EAS / App Stores]
    AG --> AH[Service/container runtime]
```

Vercel supports selecting separate root directories/projects in a monorepo, with unchanged-project skipping for supported workspace layouts. citeturn19search0turn19search1 Expo's EAS Build can build both mobile platforms and integrate with GitHub/CI. citeturn17search14

**Turn it into a template**

After sanitising secrets and replacing client-specific identifiers:

```bash
git add .
git commit -m "chore: initialise WordPress agency starter"
git branch -M main

# Create a GitHub repository, then:
git remote add origin git@github.com:YOUR_ORG/wordpress-agency-starter.git
git push -u origin main
```

Enable **Template repository** in GitHub repository settings. For future clients, create a new repository from the template and immediately change domains, namespaces, bundle IDs, secrets, database names and client-specific design token overrides.

### Deployment and cost model

**Deliverable G — hosting and costs**

WordPress software and WooCommerce Core are open source, but a production WordPress installation still requires compute/storage/network infrastructure unless supplied by a managed host. WordPress.com is itself a managed hosting service; current 2026 plans include plugin installation on every paid plan. citeturn22search0turn22search10

Current advertised US-dollar WordPress.com pricing found on the official pricing page is:

| Plan | Monthly billing | Effective monthly on annual billing | Storage shown | Notes |
|---|---:|---:|---:|---|
| Free | $0 | $0 | plan dependent | No third-party plugin installation |
| Personal | $9 | $4 | 6 GB | Plugins now allowed |
| Premium | $18 | $8 | 13 GB on current pricing material | Plugins allowed |
| Business | $40 | $25 | 50 GB | More advanced managed features |
| Commerce | $70 | $45 | 50 GB | Commerce-focused plan |

Official WordPress.com pricing varies with country, currency and billing duration, so these are a **23 October 2026 snapshot rather than permanent prices**. citeturn22search3turn22search5turn22search10 WordPress.com hosting includes infrastructure features such as CDN, caching, SSL and WAF protections. citeturn22search4 Business/Commerce plans expose current dashboard backup/restore functionality with at least daily automatic backups and six-month accessible history under the documented service. citeturn22search16

| Cost category | Mandatory? | Who pays / what drives it |
|---|---|---|
| WordPress Core | No licence fee | Open source |
| WooCommerce Core | No licence fee | Open source |
| Hosting | **Yes for production** | WordPress.com/managed host/VPS/cloud |
| Domain | Usually | Registrar |
| Premium theme | No | Avoid when custom agency theme covers requirements |
| Premium Woo extensions | Requirement-dependent | Subscription/membership/payment/shipping/marketing features |
| Custom plugin development | Requirement-dependent | Agency engineering + maintenance |
| Next.js hosting | Only for headless | Separate frontend runtime |
| Mobile build/distribution | Only for native apps | Apple/Google developer programmes + optional EAS |
| AI model API | Only when used | Provider token/model consumption |
| Agent service runtime | Only if external service needed | Functions/container/server |
| Object storage/CDN | Optional/host-dependent | Media scale and architecture |
| Payment processing | Commerce-dependent | Gateway/merchant contract |
| Observability | Recommended | Logs/APM/error tracking |
| Maintenance | **Operationally essential** | Updates, backups, testing, incidents |

Standard WordPress.com should be treated as WordPress/PHP hosting, not as an automatic deployment target for an arbitrary Next.js application. For ordinary headless projects, plan a separate Next.js runtime. WordPress VIP is a notable enterprise exception because VIP currently supports managed Node.js applications alongside WordPress. citeturn9search14

VIP's current main pricing path is quote-based rather than a simple public self-service price list. citeturn9search4 Therefore, do not hard-code a VIP budget into the agency template.

### Security, performance and quality

The security baseline is:

```text
Input
  → validate against expected schema
  → sanitise where appropriate
  → capability/authorisation check
  → nonce/CSRF check where session context requires it
  → perform operation through official API
  → escape output for its destination
```

WordPress's Common APIs explicitly document sanitisation, validation, escaping, nonces, roles/capabilities and common vulnerabilities, and its coding standards include security and interoperability practices. citeturn23search16turn23search5

For Woo, write order changes through Woo CRUD APIs so your extension remains compatible with HPOS. citeturn13search0 Payment and checkout tests must be run against the actual Checkout Block/payment extension combination rather than just unit testing your own code. Woo's payment-block integration is a distinct client/server extension surface. citeturn13search4

Performance responsibility splits approximately like this:

| Layer | Primary optimisation responsibilities |
|---|---|
| WordPress | PHP runtime, object cache, DB indexes/queries, HPOS compatibility, plugin count/behaviour, server/page caching, media |
| Woo | cart/session correctness, order queries, scheduled actions, checkout extensions, inventory contention |
| Next.js | server rendering strategy, data cache, revalidation, bundle size, image delivery, edge/CDN behaviour |
| Mobile | network request minimisation, image caching, offline state, startup/bundle performance |
| Infrastructure | CDN, TLS, autoscaling, DB capacity, object storage, monitoring |
| Agent service | model latency, tool-call limits, retries, queues, token cost, audit storage |

Do not full-page-cache personalised cart/checkout responses. Do cache public catalogue/content aggressively where invalidation is sound. Use Action Scheduler rather than forcing slow bulk integrations into front-end requests. Action Scheduler is built as a scalable and traceable WordPress job queue and is heavily used by Woo. citeturn14search19

WP-Cron itself is request-triggered WordPress scheduling machinery; for production stores requiring precise background execution, configure infrastructure to invoke WordPress cron reliably rather than assuming normal visitor traffic will provide ideal timing. WordPress's internal cron implementation explicitly spawns ready scheduled events through its cron machinery. citeturn23search15

## Agency services, Shopify mapping, learning roadmap and final recommendation

**Deliverable H — agency service matrix**

The ranking below is **strategic judgement**, not a quantitative market-demand study. It weights client business impact, repeatability, recurring-revenue potential, technical differentiation and maintenance opportunity based on the platform capabilities established above.

| Rank | Service | Client problem | Technical architecture | Recurring potential |
|---:|---|---|---|---|
| 1 | WooCommerce implementation + optimisation | Client needs reliable online revenue | Block theme + Woo + selected extensions + agency plugin | **Very high** |
| 2 | Maintenance/security/performance retainer | Store/site degrades as dependencies and traffic change | Updates, staging, backup, E2E, monitoring, performance | **Very high** |
| 3 | ERP/inventory/fulfilment integration | Manual double-entry and stock errors | Woo hooks/REST + queues + external APIs | **Very high** |
| 4 | Custom commerce UX / configurators | Commodity storefront cannot express product | Custom blocks/React + server-validated Woo rules | High |
| 5 | CRM/marketing lifecycle automation | Fragmented customer follow-up | Woo events → CRM/automation platform | **Very high** |
| 6 | Premium branded websites | Brand needs differentiation and editorial independence | Custom block theme/design system | Medium-high |
| 7 | Search/product discovery | Large catalogue hard to navigate | Woo catalogue + search service/custom filtering | High |
| 8 | Analytics/reporting | Merchant cannot reconcile business data | Woo/analytics sources → warehouse/dashboard | High |
| 9 | Subscription/member commerce | Recurring revenue business model | Proven extension + custom UX/integration | High |
| 10 | Native mobile shopping | High-value repeat users need mobile channel | Expo + shared commerce packages + Woo | High, but higher delivery cost |
| 11 | AI merchant operations | Manual catalogue/order administration | Woo Abilities + MCP + guarded agent | High emerging differentiation |
| 12 | AI shopping assistant | Discovery/support cost or complex catalogue | Store API + retrieval/tools + agent service | High emerging differentiation |
| 13 | Headless premium storefront | Native theme cannot satisfy application UX | Next + Store API + BFF | High project value; maintenance heavy |
| 14 | Marketplace/multivendor | Multi-seller business model | Proven marketplace extension + custom workflows | High complexity/retainer |
| 15 | International commerce | Localisation/tax/payment/shipping complexity | Woo + localisation/tax/shipping stack | High |
| 16 | Custom plugins | Missing business capability | PHP/React plugin | Reusable IP if abstracted well |
| 17 | Agentic-commerce adapters | Merchant needs new AI channels | Internal commerce layer → UCP/ACP adapter | Emerging/R&D |

A particularly attractive agency niche is **"commerce operations engineering"**, not merely store design: inventory reconciliation, fulfilment orchestration, order exception workflows, accounting sync, customer-service tooling and AI-assisted merchant operations have strong ongoing-maintenance characteristics because they sit in a client's operating system rather than a one-off brochure redesign.

### Shopify-to-WordPress conceptual map

**Deliverable — conceptual mapping requested in the brief**

| Shopify concept | Closest WordPress/Woo concept | Important difference |
|---|---|---|
| Liquid Themes | Classic or block themes | WordPress themes execute within an open PHP application and can be much less constrained |
| Hydrogen | Next.js/headless WordPress/Woo | No single official WordPress storefront framework equivalent |
| Oxygen | Managed WordPress + separate frontend host | No universal first-party WordPress headless deployment equivalent; VIP can host Node apps at enterprise level citeturn9search14 |
| Shopify Apps | WordPress plugins + external SaaS | Plugins can execute inside WordPress itself |
| Theme App Extensions | Plugin-provided blocks/patterns | Gutenberg's block model is the nearest native composition mechanism |
| Admin UI Extensions | WP admin pages / React admin apps | WordPress permits much broader in-process modification |
| Checkout UI Extensions | Woo Checkout Block extension points | Woo is more open but less uniformly sandboxed/integrated citeturn13search4 |
| Shopify Functions | Woo hooks/filters/domain plugin code | No direct equivalent sandboxed functions runtime |
| App Bridge | No single equivalent | WP plugins directly participate in admin/runtime |
| Polaris | WordPress component/design packages + admin conventions | No complete one-for-one platform design-system equivalent |
| Admin GraphQL API | WP REST; WPGraphQL optionally | GraphQL is not WordPress Core's principal admin API citeturn6search3turn14search2 |
| Storefront API | Woo Store API | Strong conceptual match for customer-facing commerce citeturn13search3 |
| Metafields | WordPress metadata | WordPress metadata is pervasive across object types |
| Metaobjects | CPTs + taxonomies + fields | More general CMS modelling, but fewer Shopify-specific conventions |
| Shopify Flow | Automation plugins / Woo hooks / n8n / custom workflows | No single equivalent Core automation product |
| Webhooks | Woo webhooks + WordPress/Woo hooks | Internal hooks and external webhooks are separate mechanisms |
| Checkout Kit | **No verified direct Woo equivalent** | Custom mobile checkout or hosted Woo checkout integration required |
| Sidekick | **No direct equivalent** | WP AI Client/Abilities/MCP are infrastructure, not a turnkey merchant copilot citeturn3search0turn21search0 |
| Shopify MCP | WordPress MCP Adapter + Woo abilities | Current Woo integration is developer preview citeturn21search0 |
| UCP / agentic commerce | Custom/third-party Woo UCP integration | No verified first-party Woo adapter at research cut-off |
| Shopify CLI | WP-CLI + WordPress build tools | WP-CLI mainly manages WordPress/runtime rather than one hosted SaaS developer platform citeturn12search0 |
| Dev Dashboard | wp-admin + host tooling + WP-CLI/GitHub | Decentralised across host/project |
| GitHub theme integration | Git/CI deployment chosen by host/agency | No universal WordPress platform mechanism |
| Shopify extensions | Plugins, blocks, hooks, APIs, Woo extensions | WordPress extensibility has broader in-process freedom |

The broad strategic distinction is that **Shopify gives you a narrower but highly integrated controlled platform**, while WordPress/Woo gives you much more ownership of runtime behaviour at the cost of assuming more architecture, compatibility, security and operational responsibility. Neither property is automatically better.

### Tooling recommendations

| Tool | Status / purpose | Agency position |
|---|---|---|
| WP-CLI | Official WordPress CLI ecosystem | Every project citeturn12search0 |
| `wp-env` | Official WordPress Docker-oriented development utility | Excellent for isolated plugin/block development; optional for full Bedrock stack citeturn11search1turn11search2 |
| Docker | Containerised development infrastructure | Standardise local DB/PHP dependencies |
| Composer | PHP dependency manager | Every custom PHP/Bedrock project citeturn20search3turn20search15 |
| Bedrock | Roots community boilerplate | Agency default for self-managed/portable deployments, not mandatory everywhere citeturn20search5 |
| Bun | JS runtime/package manager | Root JS workspace manager where compatible citeturn16search0 |
| Turborepo | JS/TS monorepo task/build orchestration | Valuable once multiple JS apps/packages exist citeturn19search1 |
| `@wordpress/create-block` | Official block scaffold | Standard Gutenberg starter citeturn10search5 |
| `@wordpress/scripts` | WordPress JS build tooling | Good default for block plugins |
| WordPress Coding Standards/PHPCS | Official coding conventions/tooling recommendation | Required PHP lint gate citeturn23search5turn23search6 |
| Plugin Check | WordPress plugin validation tool | Required for reusable/distributed plugins citeturn23search2 |
| Query Monitor | Developer debugging/performance helper recognised in WP docs | Local/staging diagnostics citeturn23search2 |
| PHPUnit/Pest | PHP tests | Custom plugin/domain tests |
| Vitest/Jest | JS unit tests | Shared packages/admin/block logic |
| Playwright | Browser E2E | Mandatory commerce critical-path suite |
| Action Scheduler | Background task queue widely used by Woo | Long-running commerce/integration jobs citeturn14search19 |

### Learning roadmap

**Deliverable I — roadmap for an experienced full-stack developer**

| Phase | Indicative focused period | Learn | Practical project | Move on when… |
|---|---:|---|---|---|
| WordPress runtime | 3–5 days | Bootstrap, hooks, query model, CPT/taxonomy/meta, roles/capabilities | Tiny domain plugin | You can predict where business logic belongs |
| Plugin engineering | 1 week | Plugin lifecycle, settings, admin, REST, security, Composer | CRM-sync plugin | You can build without putting business logic in theme |
| Block/theme architecture | 1–2 weeks | Block themes, Site Editor, `theme.json`, patterns, blocks, Interactivity API | Branded business site | Editors can change content without breaking system design |
| Woo internals | 2–3 weeks | Products/orders, CRUD, HPOS, Store API, REST, checkout/payment extensions, queues | Production-style store | You can trace cart→checkout→order and safely extend it |
| Headless | 1–2 weeks | REST/WPGraphQL, preview, cache invalidation, Store API cart/checkout | Next storefront | You understand what native Woo compatibility you lost |
| Mobile | 1–2 weeks | Expo monorepo, customer auth, Store API, payments/deep links | Shopping prototype | Shared domain layer works without leaking privileged credentials |
| Operations/testing | 1–2 weeks | Docker, Bedrock, CI, backup, E2E, upgrades, observability | Automated staging deployment | A version upgrade can be tested/released repeatably |
| AI/agents | 1–2 weeks initial | Abilities, AI Client, MCP Adapter, Woo abilities, tool security | Read-only merchant agent then one guarded write tool | Agent actions are schema-validated, authorised and audited |
| Advanced specialisation | Ongoing | Scale, enterprise hosting, payments, search, WMS/ERP, multi-region, agentic protocols | Real client systems | Production incidents and upgrades inform architecture |

The **minimum viable learning path** is WordPress runtime → plugins → block themes → Woo architecture → security/testing. Do not begin by memorising thousands of theme functions, page-builder ecosystems or obscure legacy shortcodes.

The **advanced path** adds headless commerce, native mobile, enterprise infrastructure, payment systems, inventory/fulfilment integration, MCP/Abilities and protocol adapters. "Mastery" is an ongoing production discipline rather than the end of this sequence.

Official documentation should remain your source of truth because WordPress/Woo are actively changing. A striking example is AI infrastructure: Abilities arrived in WordPress 6.9, the AI Client/Connectors in 7.0, and Woo's MCP architecture has already evolved from a Woo-specific beta endpoint to shared WordPress abilities/MCP infrastructure. citeturn2search10turn3search0turn21search1turn21search3

### Final recommendation

**Deliverable J — recommended default agency architecture**

Adopt this as the agency standard:

```mermaid
flowchart TB
    CLIENT[Independent client repository from agency template]

    CLIENT --> WP[Bedrock-managed WordPress]
    WP --> THEME[Custom block theme]
    WP --> CORE[Agency core plugin]
    WP --> WC{Woo required?}
    WC -- yes --> WOO[WooCommerce]
    WC -- no --> NOWOO[WordPress only]

    CLIENT --> TOKENS[Shared design tokens]
    CLIENT --> TESTS[Automated tests]
    CLIENT --> CI[GitHub CI]

    WOO --> HEADLESS{Custom headless value justified?}
    HEADLESS -- no --> NATIVE[Native Woo storefront + checkout]
    HEADLESS -- yes --> NEXT[Next.js storefront]
    NEXT --> STORE[Woo Store API]
    NEXT --> BFF[Server-side BFF]

    WOO --> MOBILE{Native app required?}
    MOBILE -- yes --> EXPO[Expo app]
    EXPO --> SHARED[Shared TS commerce/schema packages]
    NEXT --> SHARED

    WOO --> AGENT{AI operations required?}
    AGENT -- yes --> AB[Woo/WordPress Abilities]
    AB --> MCP[WordPress MCP Adapter]
    MCP --> SVC[Guarded agent service/client]
```

The concrete defaults are:

**Use PHP/WordPress where WordPress is already the correct runtime.** Put durable business behaviour in plugins. Put presentation/editor structure in a custom block theme. Use `theme.json`, patterns and custom blocks instead of fighting the native editor. Use Interactivity API when native block interactivity is sufficient. citeturn7search3turn23search4

**Use native WooCommerce checkout by default.** Keep payment gateways, order creation and merchant-facing compatibility inside Woo unless a measurable business requirement justifies decoupling them. Use Store API for public shopper flows and Woo REST/custom APIs for trusted integrations. citeturn13search1turn13search3

**Use Next.js selectively, not ideologically.** It is the premium/custom storefront option, not the "senior developer" option. Your React knowledge makes headless achievable; it does not make its additional deployment, editorial-preview, cache and checkout obligations disappear.

**Use Expo for clients whose mobile economics justify an actual app.** Share commerce/domain/types/tokens with Next.js, but accept platform-specific native UI and checkout code. Expo's current monorepo/Bun support makes this an entirely reasonable repository architecture. citeturn17search1turn17search2

**Use WordPress Abilities as your future-proof agent boundary.** Do not expose arbitrary PHP methods or raw REST endpoints directly to models. WordPress now has an official capabilities abstraction and MCP Adapter; Woo is aligning product/order operations with it. citeturn2search10turn21search1 Treat Woo MCP as preview-grade until the relevant integration reaches the maturity your client's risk profile demands. citeturn21search0

**Use UCP/ACP behind adapters.** They are strategically important, but Woo's current ecosystem does not justify making either an unavoidable dependency of every store.

**Use Bedrock/Composer for agency-controlled self-hosted deployments**, with WordPress Core and third-party dependencies installed rather than copied into source control. Current Bedrock's PHP 8.3 requirement is a reasonable modern baseline and is ahead of WordPress/Woo's legacy minimums. citeturn20search5turn20search0

**Create one template, not one giant client runtime.** Every unrelated client should normally receive a separate repository derived from the template, separate secrets, separate WordPress/database deployment and separate release lifecycle. Reuse code through versioned agency packages and plugins. Reserve Multisite for organisations whose sites genuinely belong in one governed network. citeturn14search1turn14search10

That architecture gives the agency what the brief ultimately asks for: not a single inflexible WordPress stack, but a **decision system** in which a client requirement can be mapped quickly to the lowest-complexity native capability, proven extension, custom plugin, API, external service, headless frontend, mobile app or AI integration that genuinely solves it.
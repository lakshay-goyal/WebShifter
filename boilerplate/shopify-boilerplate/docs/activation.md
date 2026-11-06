# Feature activation

Scaffolding creates code and configuration. Shopify still requires merchant,
plan, distribution, and review steps. Use this list before promising a feature.

## Eligibility to verify first

| Feature | Constraint |
|---|---|
| Checkout information/shipping/payment UI | Shopify Plus for these checkout steps |
| Thank you / Order status UI | Separate availability from in-checkout Plus rules |
| Custom-distributed apps with Functions | Shopify Plus |
| Public apps with Functions | Eligible plans, subject to API limits |
| Custom app Flow triggers/actions | Plus stores and Plus dev stores per current guidance |
| Payments extensions | Approved Payments Partner and restricted app architecture |
| Post-purchase, protected customer data, special APIs | Confirm target/API access and review |
| Customer accounts | Customer Account API client and HTTPS callbacks |

## Liquid theme

1. `bun run theme:dev` (or `cd themes/liquid && shopify theme dev --store "$SHOPIFY_STORE"`).
2. Exercise product, collection, search, cart, locale, and mobile layouts.
3. `bun run check:theme`, then `bun run theme:push` for an unpublished review theme.
4. Review in Admin → Online Store → Themes. Publish only after client approval.

## Hydrogen / Oxygen

1. Create the storefront in Admin → Hydrogen with manual deployments.
2. `cd apps/storefront && shopify hydrogen link && shopify hydrogen env pull`.
3. Fill `SESSION_SECRET` and any values the pull leaves empty.
4. Verify product → variant → cart → checkout → account → market → consent.
5. Deploy with:
   `shopify hydrogen deploy --assets-dir dist/client --worker-dir dist/server`.

## Admin app

1. `cd apps/admin && shopify app dev --store "$SHOPIFY_STORE"`.
2. Install the app and confirm the embedded screen loads.
3. Keep `read_products` until a module needs writes; add order/customer scopes only
   with protected-customer-data approval where required.
4. Keep API and webhook versions aligned (`2026-10` in this template).
5. After scope changes, restart dev and follow the reinstall flow.
6. For production, provision a persistent database, run `prisma migrate deploy`,
   set the app URL/OAuth redirects/webhook routes, and host the backend separately
   from `shopify app deploy` (which deploys config/extensions only).

## Extensions

Each extension is under `apps/admin/extensions`. Build all of them with:

```bash
cd apps/admin
bunx shopify app build --skip-dependencies-installation
```

Activation is per target:

| Extension | Activate |
|---|---|
| `storefront-widgets` | Theme editor: add the app block/embed |
| `merchant-tools` | Product detail action; confirm the target and backend auth |
| `checkout-tools` | Checkout editor (Plus) |
| `account-tools` | Customer account editor |
| `pos-tools` | POS device; add action/block |
| `discount-rules` | Create an automatic discount using the Function |
| `delivery-rules` | Create a delivery customization |
| `payment-rules` | Activate payment customization rules |
| `cart-validation` | Create and activate the validation |
| `workflow-event` | Enable a Flow workflow that starts from the trigger |
| `workflow-action` | Implement an authenticated `runtime_url` endpoint |
| `post-purchase` | Confirm access and place the post-purchase target |
| `analytics-pixel` | Add `write_pixels` / `read_customer_events`, create pixel, check consent |
| `sidekick-data` | Implement tool data retrieval and authorized responses |
| `sidekick-actions` | Implement the intent destination UI and test via Sidekick |

Functions require plan/distribution eligibility. A successful build does not
activate a discount, validation, pixel, app block, or Flow workflow.

## Webhooks and background work

The template handles `app/uninstalled`, `app/scopes_update`, a product update
event, and the three privacy compliance topics. Before production:

1. Deduplicate by Shopify delivery identifier and persist work before acknowledging.
2. Move CRM/ERP/warehouse/AI work to durable jobs with retry, backoff, and a
   failure queue.
3. Test real delivery, duplicate delivery, retries, failures, and uninstall cleanup.
4. Keep compliance handlers consistent with the data the app actually stores.

## Custom data

Create metafield and metaobject definitions in Admin → Settings → Custom data (or
via GraphQL). Enable storefront access only for buyer-readable data. Bind fields
to theme dynamic sources or query them through Storefront GraphQL. Commit
definition scripts and sample schemas; never commit production customer exports.

## Merchant services

| Module | Shopify/admin work | Verify |
|---|---|---|
| Flow | Install Flow, enable a test workflow | A completed execution |
| Markets | Markets, languages, currencies, shipping availability | Prices and checkout per market |
| B2B | Eligibility, companies, catalogs | Company auth and buyer pricing |
| Subscriptions | Selling-plan app or approved integration | Recurring lifecycle |
| Bundles | Bundle app/model | Component inventory and checkout |
| Discounts | Codes/automatic discounts or Functions | Eligibility, combinations, rounding |
| Payments | Provider onboarding | Success, failure, abandonment (test) |
| Shipping/tax | Locations, zones, rates, registrations | Representative destinations |
| POS | Locations, devices, app placement | Inventory/order sync on device |
| SEO/search | Navigation, redirects, metadata, filters | Canonical URLs, schema, sitemap, robots |
| Marketing/CRM | Install services and grant scopes | Consent, attribution, unsubscribe, sync |
| Support/loyalty/returns | Install an app or build a module | Complete authorized workflow |
| App billing | Distribution and pricing | Test subscriptions, cancellation, entitlements |

Do not install every marketplace app in a starter; each client chooses services.

## AI, UCP, and MCP

- `apps/agent-service` is a local health shell only. Choose a model provider,
  keep credentials server-side, add schema-validated tools, bound execution,
  authentication, streaming UI, limits, and cost budgets before deployment.
- `packages/ucp` only performs `.well-known/ucp` discovery. Publish an HTTPS agent
  profile, negotiate versions, validate tool schemas, store cart/session state
  securely, and require buyer approval for consequential actions.
- `.mcp.json` registers `@shopify/dev-mcp` for development documentation/schema
  tools. It grants no store administration.

## Mobile

1. Keep the Expo-generated React/React Native versions.
2. Set a real bundle identifier, package, and scheme in `app.json`.
3. Put only public Storefront values in `.env`.
4. Build a development client (`bunx expo run:ios` / `run:android`); Checkout Kit
   does not work in Expo Go.
5. Implement Customer Account OAuth with PKCE, registered redirects, and secure
   token storage.
6. Verify completion/failure/dismiss callbacks and confirm orders in Shopify.
7. Rebuild native binaries after changing Checkout Kit or native dependencies.

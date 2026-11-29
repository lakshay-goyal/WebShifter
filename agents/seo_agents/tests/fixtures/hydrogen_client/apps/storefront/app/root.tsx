import { recordAuthenticatedCartEvent, type EmailCart } from "~/lib/email-automation";
import {
  fontFaceCss,
  fontPreloads,
  parseStoreSettings,
  SETTINGS_DEFAULTS,
  settingsCss,
  settingsFontIds,
} from "@agency/commerce-core";
import type { I18nConfig } from "@shopify/hydrogen";
import { loadStoreSettings, settingsContext } from "~/lib/settings";
import { handleShopifyRedirects, handleShopifyRoutes } from "@shopify/hydrogen";
import { ShopifyScripts } from "@shopify/hydrogen/react";
import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  useMatches,
  Scripts,
  ScrollRestoration,
  useNavigate,
  useRouteLoaderData,
} from "react-router";

import {
  CartAnalyticsTracker,
  PageViewedTracker,
} from "~/components/AnalyticsTrackers";
import { AnnouncementBar } from "~/components/AnnouncementBar";
import { CartDrawer } from "~/components/CartDrawer";
import { Footer } from "~/components/Footer";
import { Header } from "~/components/Header";
import { SearchDrawer } from "~/components/SearchDrawer";
import { NotFoundScene } from "~/signature/EmptyScene";
import { CartProvider } from "~/lib/cart";
import { applyPageCacheHeaders } from "~/lib/cache-policy";
import { cartHandlers, cartReaderContext } from "~/lib/cart-handlers";
import { parseMoneyAmount } from "~/lib/checkout";
import {
  createRequestCustomerAccount,
  customerAccountContext,
} from "~/lib/customer-account";
import { envContext } from "~/lib/env";
import { predictiveSearchHandlers } from "~/lib/predictive-search-handlers";
import { isPrototypeCatalogEnabled } from "~/lib/prototype-catalog/prototype-catalog-activation";
import { loadRootLayout } from "~/lib/root-layout";
import { routeTemplates } from "~/lib/route-templates";
import { createEphemeralSessionManager } from "~/lib/session";
import {
  analyticsConsent,
  resolveShopIdentity,
  storefrontConfig,
  shouldUseMockShop,
} from "~/lib/shop";
import {
  createRequestStorefrontClient,
  storefrontClientContext,
  storefrontRequestContext,
} from "~/lib/storefront";

import type { Route } from "./+types/root";

import appStylesHref from "./app.css?url";

export const links: Route.LinksFunction = () => [
  { rel: "stylesheet", href: appStylesHref },
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
];

export const middleware: Route.MiddlewareFunction[] = [
  async ({ context, request }, next) => {
    const env = context.get(envContext);
    let storefrontClient = createRequestStorefrontClient(
      request,
      env,
      context.cache,
      context.waitUntil,
    );
    const settings = shouldUseMockShop(env)
      ? parseStoreSettings({})
      : await loadStoreSettings(storefrontClient);
    const i18n = {
      country: settings.country,
      language: settings.language,
    } as I18nConfig;
    storefrontClient = createRequestStorefrontClient(
      request,
      env,
      context.cache,
      context.waitUntil,
      i18n,
    );
    context.set(settingsContext, settings);
    const requestContext = storefrontClient.requestContext;
    const customerAccount = await createRequestCustomerAccount(
      request,
      env,
      requestContext,
    );
    const sessionManager =
      customerAccount?.customerAccount.sessionManager ??
      createEphemeralSessionManager(request);

    const selectedCartHandlers = customerAccount?.cartHandlers ?? cartHandlers;
    // Record whether this request rendered a cart: Hydrogen also reads a
    // `cartId` query parameter, so a cookie-less request can still be personal.
    let cartRendered = false;
    context.set(cartReaderContext, async () => {
      const result = await selectedCartHandlers.get({
        storefrontClient,
        request,
        ...{sessionManager, requestContext},
      });
      if (result.data) cartRendered = true;
      return result;
    });

    const shopifyRoute = handleShopifyRoutes({
      request,
      requestContext,
      sessionManager,
      storefrontClient,
      routeTemplates,
      handlers: customerAccount
        ? [
            customerAccount.cartHandlers,
            predictiveSearchHandlers,
            customerAccount.handlers,
          ]
        : [cartHandlers, predictiveSearchHandlers],
    });

    if (shopifyRoute) {
      const response = await shopifyRoute;
      // Hydrogen owns cart validation and mutation results. Observe successful JSON responses only.
      if (env.EMAIL_AUTOMATION_APP_URL && request.method === "POST" && new URL(request.url).pathname === "/api/cart" && response.ok && response.headers.get("content-type")?.includes("application/json")) {
        context.waitUntil((async () => {
          const result = await response.clone().json() as { cart?: EmailCart; userErrors?: unknown[]; errors?: unknown[] };
          if (result.cart && !result.userErrors?.length && !result.errors?.length) await recordAuthenticatedCartEvent(env, request, customerAccount?.customerAccount || null, result.cart, "cart.updated");
        })().catch(() => console.error("Email cart event was not recorded")));
      }
      return response;
    }

    context.set(storefrontClientContext, storefrontClient);
    context.set(storefrontRequestContext, requestContext);
    context.set(
      customerAccountContext,
      customerAccount?.customerAccount ?? null,
    );

    const response = await next();
    const sessionHeaders = new Headers(
      (await sessionManager.commit?.()) ?? undefined,
    );
    for (const [name, value] of sessionHeaders)
      response.headers.append(name, value);
    if (response.status === 404) {
      const redirect = await handleShopifyRedirects({
        request,
        storefrontClient,
        routeTemplates,
      });

      if (redirect) return redirect;
    }

    requestContext.applyResponseHeaders(response.headers);
    // Anonymous catalogue pages: short shared cache + stale-while-revalidate,
    // varying on Cookie. Account, cart, mutations, cookie-bearing or
    // `cartId` requests, and any page that rendered a cart stay no-store.
    applyPageCacheHeaders(request, response, { cartRendered });
    return response;
  },
];

export async function loader({ context, request }: Route.LoaderArgs) {
  const env = context.get(envContext);
  const storefrontClient = context.get(storefrontClientContext);
  const settings = context.get(settingsContext);
  const [cartResult, layout] = await Promise.all([
    context.get(cartReaderContext)(),
    loadRootLayout(storefrontClient, {
      mainMenu: settings.main_menu,
      footerMenu: settings.footer_menu,
    }),
  ]);

  return {
    settings,
    cartData: cartResult.data,
    navigation: layout.navigation,
    footerNavigation: layout.footerNavigation,
    shopInfo: settings.logo_url
      ? {
          ...layout.shopInfo,
          logo: {
            url: settings.logo_url,
            altText: settings.logo_alt,
            width: null,
            height: null,
          },
        }
      : layout.shopInfo,
    shopIdentity: resolveShopIdentity(env, layout.shopId),
    currency: layout.currency,
    // Prototype catalog: no Shopify checkout exists; the cart says so honestly.
    prototypeCatalog: isPrototypeCatalogEnabled(env),
    freeShippingThreshold: parseMoneyAmount(
      settings.free_shipping_threshold,
      layout.currency,
    ),
  };
}

export function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  // Absent when the root loader failed (error page only).
  const rootData = useRouteLoaderData<typeof loader>("root");

  return (
    <html
      lang={rootData?.settings.language.toLowerCase() ?? "en"}
      style={rootData ? settingsCss(rootData.settings) : undefined}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {rootData ? (
          <ShopifyScripts
            i18n={
              {
                country: rootData.settings.country,
                language: rootData.settings.language,
                currency: rootData.currency,
              } as I18nConfig & { currency: string }
            }
            shop={rootData.shopIdentity.scriptShop}
            analytics={{ channel: rootData.shopIdentity.analyticsShop.channel }}
            shopifyAnalytics={rootData.shopIdentity.shopifyAnalytics}
            consent={analyticsConsent}
            navigate={navigate}
            routes={routeTemplates}
          />
        ) : null}
        <Meta />
        {rootData ? <FontAssets ids={settingsFontIds(rootData.settings)} /> : null}
        <Links />
      </head>
      <body
        className="bg-canvas text-on-surface font-body flex min-h-svh flex-col antialiased"
        data-signature-palette={usesSignaturePalette(rootData?.settings) ? "" : undefined}
      >
        <a
          href="#main-content"
          className="focus-visible:bg-interactive focus-visible:text-interactive-text sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:start-4 focus-visible:top-4 focus-visible:z-50 focus-visible:rounded focus-visible:px-4 focus-visible:py-2"
        >
          Skip to content
        </a>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/**
 * The caramel-arc palette drives the theme until the merchant publishes their
 * own accent or canvas; then their values (inline on <html>) take over.
 */
function usesSignaturePalette(settings: { accent: string; canvas: string } | undefined) {
  if (!settings) return true;
  return (
    settings.accent.toLowerCase() === SETTINGS_DEFAULTS.accent.toLowerCase() &&
    settings.canvas.toLowerCase() === SETTINGS_DEFAULTS.canvas.toLowerCase()
  );
}

/**
 * Self-hosted faces for the selected display/body fonts only. The CSS is built
 * from the static font registry (never merchant text), and the display face is
 * preloaded first because it is usually part of the LCP heading.
 */
function FontAssets({ ids }: { ids: string[] }) {
  const css = fontFaceCss(ids);
  if (!css) return null;
  return (
    <>
      {fontPreloads(ids).map((font) => (
        <link key={font.href} {...font} />
      ))}
      <style data-font-faces dangerouslySetInnerHTML={{ __html: css }} />
    </>
  );
}

/** Routes that draw their own page chrome export `handle = { siteChrome: false }`. */
function useSiteChrome() {
  return !useMatches().some(
    (match) => (match.handle as { siteChrome?: boolean } | undefined)?.siteChrome === false,
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const siteChrome = useSiteChrome();
  return (
    <CartProvider initialData={loaderData.cartData}>
      <PageViewedTracker />
      <CartAnalyticsTracker />
      {siteChrome ? (
        <>
          <AnnouncementBar text={loaderData.settings.announcement} />
          <Header
            shopInfo={loaderData.shopInfo}
            navigation={loaderData.navigation}
          />
        </>
      ) : null}
      <Outlet />
      {siteChrome ? (
        <Footer
          shopInfo={loaderData.shopInfo}
          settings={loaderData.settings}
          navigation={loaderData.footerNavigation}
          mainNavigation={loaderData.navigation}
        />
      ) : null}
      <CartDrawer freeShippingThreshold={loaderData.freeShippingThreshold} />
      <SearchDrawer />
    </CartProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  // Present when only a child route failed: the page keeps its site chrome.
  const rootData = useRouteLoaderData<typeof loader>("root");
  let status = "Error";
  let title = "Something went wrong";
  let details = "An unexpected error occurred. Try again, or head back into the catalogue.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    status = String(error.status);
    if (error.status === 404) {
      title = "Page not found";
      details = "The page you asked for doesn't exist or has moved.";
    } else if (error.statusText) {
      details = error.statusText;
    }
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  const scene = (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <NotFoundScene status={status} title={title} description={details} links={rootData?.navigation ?? []} />
      {stack ? (
        <pre className="ca-wrap ca-error-stack">
          <code>{stack}</code>
        </pre>
      ) : null}
    </main>
  );

  if (!rootData) return scene;
  return (
    <CartProvider initialData={rootData.cartData}>
      <AnnouncementBar text={rootData.settings.announcement} />
      <Header shopInfo={rootData.shopInfo} navigation={rootData.navigation} />
      {scene}
      <Footer
        shopInfo={rootData.shopInfo}
        settings={rootData.settings}
        navigation={rootData.footerNavigation}
        mainNavigation={rootData.navigation}
      />
      <CartDrawer freeShippingThreshold={rootData.freeShippingThreshold} />
      <SearchDrawer />
    </CartProvider>
  );
}

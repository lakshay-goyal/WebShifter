import "@shopify/app-bridge-react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { DashboardShell } from "../features/plugin-dashboard/DashboardLayout";
import { readPluginWorkspaceSummaries } from "../features/plugin-dashboard/plugin-workspaces.server";
import { pluginCatalog } from "../features/plugin-dashboard/plugin-catalog";

import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  // eslint-disable-next-line no-undef
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
    plugins: await readPluginWorkspaceSummaries(session.shop),
  };
};

export default function App() {
  const { apiKey, shop, plugins } = useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link {...{ href: "/app", rel: "home" }}>Overview</s-link>
        {pluginCatalog
          .filter((plugin) =>
            plugins.some((status) => status.id === plugin.id && status.added),
          )
          .map((plugin) => (
            <s-link key={plugin.id} href={plugin.href}>
              {plugin.name}
            </s-link>
          ))}
        <s-link href="/app/plugins">Add plugins</s-link>
        <s-link href="/app/agents">Agents</s-link>
        <s-link href="/app/setup">Agents setup</s-link>
        <s-link href="/app/agent-packages">Agent packages</s-link>
        <s-link href="/app/marketing">Customer history</s-link>
        <s-link href="/app/settings">Storefront settings</s-link>
        <s-link href="/app/privacy-exports">Customer data requests</s-link>
      </s-app-nav>
      <DashboardShell shop={shop} plugins={plugins}>
        <Outlet />
      </DashboardShell>
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

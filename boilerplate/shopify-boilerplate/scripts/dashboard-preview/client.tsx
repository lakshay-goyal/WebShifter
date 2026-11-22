/** Local browser entry. Production Shopify authentication is unchanged. */
import React from "../../apps/admin/node_modules/react";
import { createRoot } from "../../apps/admin/node_modules/react-dom/client";
import {
  createBrowserRouter,
  RouterProvider,
} from "../../apps/admin/node_modules/react-router";
import EmailEditor from "../../apps/admin/app/features/email-marketing/EmailTemplateAndSequenceEditorPage";
import EmailSettings from "../../apps/admin/app/features/email-marketing/EmailAutomationSettingsPage";
import WhatsApp from "../../apps/admin/app/features/whatsapp-support/WhatsAppSupportDashboardPage";
import Marketing from "../../apps/admin/app/features/marketing-history/MarketingHistoryDashboardPage";
import Pinterest from "../../apps/admin/app/features/pinterest-agent/PinterestAgentDashboardPage";
import EmailPremium from "../../apps/admin/app/features/email-agent-premium/EmailAgentPremiumDashboardPage";
import WhatsAppPremium from "../../apps/admin/app/features/whatsapp-agent-premium/WhatsAppPremiumDashboardPage";
import {
  Outlet,
  useLoaderData,
} from "../../apps/admin/node_modules/react-router";
import { DashboardShell } from "../../apps/admin/app/features/plugin-dashboard/DashboardLayout";
import Overview from "../../apps/admin/app/features/plugin-dashboard/PluginOverviewPage";
import PluginLibrary from "../../apps/admin/app/features/plugin-dashboard/PluginLibraryPage";
const pages = [
  ["/app", Overview],
  ["/app/plugins", PluginLibrary],
  ["/app/email-editor", EmailEditor],
  ["/app/email-automation", EmailSettings],
  ["/app/whatsapp", WhatsApp],
  ["/app/marketing", Marketing],
  ["/app/pinterest-agent", Pinterest],
  ["/app/pinterest-agent-premium", Pinterest],
  ["/app/email-agent-premium", EmailPremium],
  ["/app/whatsapp-premium", WhatsAppPremium],
] as const;
async function readResult(response: Response) {
  const value = await response.json();
  if (!response.ok && response.status >= 500)
    throw new Error(value.error || "Local request failed");
  return value;
}
function PreviewShell() {
  const state = useLoaderData();
  return (
    <DashboardShell shop={state.shop} plugins={state.plugins}>
      <Outlet />
    </DashboardShell>
  );
}
const router = createBrowserRouter([
  {
    id: "routes/app",
    Component: PreviewShell,
    loader: () => fetch("/_data?path=/workspace").then(readResult),
    children: pages.map(([path, Component]) => ({
      path,
      Component,
      loader: ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        return fetch(
          `/_data?path=${encodeURIComponent(url.pathname + url.search)}`,
        ).then(readResult);
      },
      action: async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        const response = await fetch(url.pathname + url.search, {
          method: "POST",
          body: await request.arrayBuffer(),
          headers: {
            "content-type":
              request.headers.get("content-type") ||
              "application/x-www-form-urlencoded",
          },
        });
        return readResult(response);
      },
    })),
  },
]);
createRoot(document.getElementById("plugin-root")!).render(
  <RouterProvider router={router} />,
);

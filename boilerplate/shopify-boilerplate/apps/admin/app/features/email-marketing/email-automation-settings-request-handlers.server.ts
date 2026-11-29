/** Authorize and process email-marketing dashboard reads and writes. */
import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import db from "../../db.server";
import { authenticate } from "../../shopify.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import { EmailMarketingWorkspaceRepository } from "./email-editor-workspace-repository.server";
import {
  requeueEmailAutomationJobs,
  resumePausedEmailAutomationJobs,
} from "./email-sequence-enrollment-and-delivery.server";
import { requireCompleteEmailSenderSettings } from "../email-engine/email-sender-and-delivery-settings";
import {
  getEmailDeliveryCredentials,
  getEmailRuntimeSettings,
} from "../email-engine/email-runtime-settings.server";
import { readAgencyChannelSecret } from "../agency-setup/agency-channel-settings.server";

/** A shop-scoped scheduler secret, or the env worker secret bound to (or not limited from) this shop. */
async function readSchedulerReadiness(shop: string) {
  if (await readAgencyChannelSecret(shop, "scheduler", "schedulerSecret")) return true;
  return (
    !!process.env.EMAIL_AUTOMATION_WORKER_SECRET &&
    (!process.env.EMAIL_AUTOMATION_SHOP || process.env.EMAIL_AUTOMATION_SHOP === shop)
  );
}
import {
  parseEmailRecoveryInactivityInMilliseconds,
  validateEmailAutomationRuntimePackage,
} from "./email-workflow-package-validation";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const installed = await db.emailAutomationPackage.findUnique({
    where: { shop: session.shop },
  });
  const jobs = await db.emailAutomationJob.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      workflowId: true,
      stepId: true,
      status: true,
      dueAt: true,
    },
  });
  const expiredJobs = await db.emailAutomationJob.findMany({
    where: { shop: session.shop, status: "expired" },
    orderBy: { dueAt: "desc" },
    take: 50,
    select: {
      id: true,
      workflowId: true,
      stepId: true,
      dueAt: true,
      error: true,
    },
  });
  const editor = await new EmailMarketingWorkspaceRepository(
    session.shop,
  ).loadEmailEditorWorkspace();
  return data(
    {
      editorVersion: editor.version,
      publishedRevision: installed?.revision || "",
      jobs,
      expiredJobs,
      active: installed?.active ?? false,
      installed: Boolean(installed),
      updatedAt: installed?.updatedAt.toISOString() ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSameOriginMarketingFormPost(request);
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    if (intent === "import") {
      const file = form.get("bundle");
      if (!(file instanceof File) || file.size > 5_000_000)
        throw new Error("Choose a bundle JSON file under 5 MB");
      const bundle = validateEmailAutomationRuntimePackage(
        JSON.parse(await file.text()),
      );
      const store = new EmailMarketingWorkspaceRepository(session.shop);
      await store.loadEmailEditorWorkspace();
      await store.importAgentPackageIntoEmailDraft(
        Number(form.get("version")),
        bundle,
        form.get("replace") === "yes",
      );
      return data({
        message:
          "Imported into draft. Open the editor to preview and publish; the existing live package is unchanged.",
      });
    }
    if (intent === "activate") {
      const installed = await db.emailAutomationPackage.findUnique({
        where: { shop: session.shop },
      });
      if (!installed) throw new Error("Import a package first");
      if (form.get("revision") !== installed.revision)
        throw new Error(
          "The published package changed. Reload and review it before activation.",
        );
      const bundle = validateEmailAutomationRuntimePackage(
        JSON.parse(installed.payload),
      );
      // Settings: setup wizard values over package delivery over env agency defaults.
      const settings = await getEmailRuntimeSettings(session.shop);
      const credentials = await getEmailDeliveryCredentials(session.shop);
      parseEmailRecoveryInactivityInMilliseconds(String(settings.inactivitySeconds));
      if (settings.source !== "environment") requireCompleteEmailSenderSettings(settings);
      const scopes = session.scope?.split(",") || [];
      if (!scopes.includes("read_customers"))
        throw new Error(
          "read_customers permission is required before activation",
        );
      const needs: [string[], string, string][] = [
        [
          [
            "cart.abandoned",
            "checkout.abandoned",
            "order.placed",
            "customer.inactive",
            "product.viewed",
            "inventory.back_in_stock",
          ],
          "read_orders",
          "purchase checks and order webhooks",
        ],
        [["fulfillment.shipped"], "read_fulfillments", "shipping webhooks"],
        [["inventory.back_in_stock"], "read_inventory", "stock webhooks"],
      ];
      for (const [events, scope, purpose] of needs)
        if (
          bundle.workflows.some((w) => events.includes(w.trigger.event)) &&
          !scopes.includes(scope)
        )
          throw new Error(`${scope} permission is required for ${purpose}`);
      const scheduler = await readSchedulerReadiness(session.shop);
      const missing = [
        !credentials.resendApiKey && "Resend API key",
        !scheduler && "scheduler secret (Agents setup → Scheduler)",
        !(settings.fromAddress || process.env.EMAIL_AUTOMATION_FROM) && "sender address",
        !settings.storeName && "store name",
        !settings.storeUrl && "store URL",
      ].filter(Boolean);
      if (missing.length)
        throw new Error(
          `Complete Agents setup before activation: ${missing.join(", ")}`,
        );
      if (
        bundle.workflows.some((w) => w.legal_class === "commercial") &&
        (!settings.postalAddress || !/^https:\/\//.test(settings.preferencesUrl || ""))
      )
        throw new Error(
          "Commercial workflows require a postal address and HTTPS preferences URL",
        );
      const activated = await db.emailAutomationPackage.updateMany({
        where: { shop: session.shop, revision: installed.revision },
        data: { active: true },
      });
      if (activated.count !== 1)
        throw new Error(
          "The published package changed. Reload and review it before activation.",
        );
      const resumed = await resumePausedEmailAutomationJobs(session.shop);
      return data({
        message: `Email automation activated.${resumed ? ` ${resumed} paused steps resumed on their original versions.` : ""}`,
      });
    }
    if (intent === "deactivate") {
      await db.emailAutomationPackage.update({
        where: { shop: session.shop },
        data: { active: false },
      });
      return data({ message: "Email automation deactivated." });
    }
    if (intent === "requeue") {
      const ids = form.getAll("jobId").map(String).filter(Boolean);
      const count = await requeueEmailAutomationJobs(session.shop, ids);
      return data({ message: `${count} expired steps re-queued.` });
    }
    if (intent === "suppress" || intent === "unsuppress") {
      const customerId = String(form.get("customerId") || "");
      if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
        throw new Error("Enter a Shopify Customer GID");
      if (intent === "suppress") {
        await db.emailAutomationSuppression.upsert({
          where: { shop_customerId: { shop: session.shop, customerId } },
          create: { shop: session.shop, customerId, reason: "owner" },
          update: { reason: "owner" },
        });
        await db.emailAutomationJob.updateMany({
          where: { shop: session.shop, customerId, status: "pending" },
          data: { status: "cancelled" },
        });
      } else
        await db.emailAutomationSuppression.deleteMany({
          where: { shop: session.shop, customerId },
        });
      return data({
        message:
          intent === "suppress"
            ? "Customer suppressed; pending jobs cancelled."
            : "Local suppression removed; marketing opt-in is still required.",
      });
    }
    throw new Error("Unknown action");
  } catch (error) {
    return data({ message: (error as Error).message }, { status: 400 });
  }
}

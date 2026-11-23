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
import { requireCompleteEmailSenderSettings } from "./email-sender-and-delivery-settings";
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
  const editor = await new EmailMarketingWorkspaceRepository(
    session.shop,
  ).loadEmailEditorWorkspace();
  return data(
    {
      editorVersion: editor.version,
      publishedRevision: installed?.revision || "",
      jobs,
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
      parseEmailRecoveryInactivityInMilliseconds(
        bundle.delivery
          ? String(bundle.delivery.inactivitySeconds)
          : process.env.EMAIL_AUTOMATION_INACTIVITY_DELAY_SECONDS,
      );
      if (bundle.delivery) requireCompleteEmailSenderSettings(bundle.delivery);
      const scopes = session.scope?.split(",") || [];
      if (!scopes.includes("read_customers"))
        throw new Error(
          "read_customers permission is required before activation",
        );
      if (
        bundle.workflows.some((w) =>
          ["cart.abandoned", "checkout.abandoned"].includes(w.trigger.event),
        ) &&
        !scopes.includes("read_orders")
      )
        throw new Error(
          "read_orders permission is required for recovery purchase checks",
        );
      if (
        ![
          "EMAIL_AUTOMATION_SHOP",
          "EMAIL_AUTOMATION_BRIDGE_SECRET",
          "EMAIL_AUTOMATION_WORKER_SECRET",
          "RESEND_API_KEY",
          ...(bundle.delivery
            ? []
            : [
                "EMAIL_AUTOMATION_FROM",
                "EMAIL_AUTOMATION_STORE_NAME",
                "EMAIL_AUTOMATION_STORE_URL",
              ]),
        ].every((key) => process.env[key])
      )
        throw new Error(
          "Configure sender, bridge, worker and store environment first",
        );
      if (process.env.EMAIL_AUTOMATION_SHOP !== session.shop)
        throw new Error("Deployment shop does not match this installation");
      if (
        !bundle.delivery &&
        bundle.workflows.some((w) => w.legal_class === "commercial") &&
        (!process.env.EMAIL_AUTOMATION_POSTAL_ADDRESS ||
          !/^https:\/\//.test(
            process.env.EMAIL_AUTOMATION_PREFERENCES_URL || "",
          ))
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
      return data({ message: "Email automation activated." });
    }
    if (intent === "deactivate") {
      await db.emailAutomationPackage.update({
        where: { shop: session.shop },
        data: { active: false },
      });
      return data({ message: "Email automation deactivated." });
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

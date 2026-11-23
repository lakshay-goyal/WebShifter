/** Authenticate merchant/staff requests and dispatch named premium use cases. */
import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { authenticate } from "../../shopify.server";
import { requireSettingsOwner } from "../../lib/settings.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import { PremiumApplicationFactory } from "./premium-application-factory.server";
import { PremiumConnectionResolver } from "./premium-connection-and-api-client.server";
import { DEFAULT_PREMIUM_SETTINGS } from "./premium-workspace-repository.server";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  const owner = !!session.onlineAccessInfo?.associated_user.account_owner;
  const common = {
    owner,
    configured: false,
    settings: DEFAULT_PREMIUM_SETTINGS,
    remote: null as any,
    policies: null as any,
    audience: null as any,
    error: "",
    connection: { tenantId: "", sourceUrl: "" },
  };
  try {
    const connection = new PremiumConnectionResolver().resolve(session.shop);
    if (!connection)
      return data(common, {
        headers: { "Cache-Control": "private, no-store" },
      });
    const app = new PremiumApplicationFactory().create(session.shop),
      settings = await app.workspace.settings();
    const state = {
      ...common,
      configured: true,
      settings,
      connection: {
        tenantId: connection.tenantId,
        sourceUrl: `${new URL(request.url).origin}/api/email-agent-premium/snapshot?shop=${encodeURIComponent(session.shop)}`,
      },
    };
    if (!settings.enabled)
      return data(state, { headers: { "Cache-Control": "private, no-store" } });
    const view = new URL(request.url).searchParams.get("view");
    const [remote, policies, audience] = await Promise.all([
      app.api.read("dashboard"),
      owner ? app.api.read("settings") : Promise.resolve(null),
      view === "audience" ? app.api.read("audience") : Promise.resolve(null),
    ]);
    return data(
      { ...state, remote, policies, audience },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return data(
      {
        ...common,
        configured: true,
        error:
          "The premium connection is unavailable. Check server configuration and refresh.",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
function jsonField(form: FormData, name: string, max = 150000): any {
  const text = String(form.get(name) || "");
  if (!text || text.length > max) throw Error("Provide a bounded JSON value");
  try {
    return JSON.parse(text);
  } catch {
    throw Error("Invalid JSON input");
  }
}
function idField(form: FormData, name: string) {
  const value = String(form.get(name) || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,150}$/.test(value))
    throw Error("Choose an existing premium identifier");
  return value;
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireAuthorizedMarketingDashboardAccess(session);
  requireSameOriginMarketingFormPost(request);
  if (Number(request.headers.get("content-length") || 0) > 350000)
    throw new Response("Request too large", { status: 413 });
  const form = await request.formData(),
    intent = String(form.get("intent") || "");
  try {
    const app = new PremiumApplicationFactory().create(session.shop);
    if (intent === "activation") {
      requireSettingsOwner(session);
      const previous = await app.workspace.settings();
      const timezone = String(form.get("timezone") || "UTC");
      await app.workspace.saveSettings({
        enabled: form.get("enabled") === "yes",
        scheduleOwner:
          form.get("scheduleOwner") === "plugin" ? "plugin" : "python",
        daily: form.get("daily") === "yes",
        weekly: form.get("weekly") === "yes",
        monthly: form.get("monthly") === "yes",
        worker: form.get("worker") === "yes",
        timezone,
      });
      if (previous.enabled && form.get("enabled") !== "yes")
        await app.workspace.queueLifecycle("pause");
      return data({
        message:
          "Premium connection preferences saved. Reloaded values are used by the scheduler.",
        result: null as any,
        preview: null as any,
      });
    }
    if (!(await app.workspace.settings()).enabled)
      throw Error("Enable this premium connection first");
    const actor = `shopify:${session.onlineAccessInfo?.associated_user.id || "owner"}`;
    let result: any;
    switch (intent) {
      case "review": {
        const cadence = String(form.get("cadence"));
        if (!["daily", "weekly", "monthly"].includes(cadence))
          throw Error("Choose a cadence");
        result = await app.api.command("run", { cadence });
        break;
      }
      case "journeys":
        result = await app.api.command("journeys", {
          create_drafts: form.get("createDrafts") === "yes",
          limit: 25,
        });
        break;
      case "draft-simple": {
        const customer_ids = form.getAll("customerIds").map(String),
          product_ids = form.getAll("productIds").map(String),
          kind = String(form.get("kind") || "newsletter"),
          objective = String(form.get("objective") || "").trim();
        if (
          !customer_ids.length ||
          customer_ids.length > 1000 ||
          customer_ids.some(
            (id) => !/^gid:\/\/shopify\/Customer\/\d+$/.test(id),
          ) ||
          product_ids.some(
            (id) => !/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(id),
          ) ||
          !objective ||
          objective.length > 2000 ||
          ![
            "newsletter",
            "new_launch",
            "cross_sell",
            "seasonal_campaign",
          ].includes(kind)
        )
          throw Error(
            "Choose a valid audience, products and writing objective",
          );
        const scheduled = String(form.get("scheduledAt") || "");
        result = await app.api.command("draft", {
          brief: {
            kind,
            objective,
            segment: "operator_selection",
            product_ids,
            verified_facts: {},
          },
          customer_ids,
          ...(scheduled
            ? { scheduled_at: new Date(scheduled + "Z").toISOString() }
            : {}),
        });
        break;
      }
      case "draft": {
        const payload = jsonField(form, "draft");
        if (
          !Array.isArray(payload.customer_ids) ||
          payload.customer_ids.some(
            (id: unknown) =>
              typeof id !== "string" ||
              !/^gid:\/\/shopify\/Customer\/\d+$/.test(id),
          )
        )
          throw Error("Use this store’s customer GIDs");
        result = await app.api.command("draft", payload);
        break;
      }
      case "approve":
        result = await app.api.command(
          "approve",
          { actor },
          idField(form, "draftId"),
        );
        break;
      case "queue":
        result = await app.api.command("queue", {}, idField(form, "draftId"));
        break;
      case "cancel":
        result = await app.api.command("cancel", {}, idField(form, "draftId"));
        break;
      case "preview": {
        result = await app.api.command("preview", {}, idField(form, "draftId"));
        return data({
          message: "Preview only. No email was submitted.",
          preview: result,
          result: null as any,
        });
      }
      case "experiment-create":
        result = await app.api.command(
          "experiment-create",
          jsonField(form, "experiment"),
        );
        break;
      case "experiment-queue":
        result = await app.api.command(
          "experiment-queue",
          {},
          idField(form, "experimentId"),
        );
        break;
      case "experiment-evaluate":
        result = await app.api.command(
          "experiment-evaluate",
          {},
          idField(form, "experimentId"),
        );
        break;
      case "policies":
        requireSettingsOwner(session);
        result = await app.api.command("settings", {
          settings: jsonField(form, "policies"),
          expected_revision: String(form.get("revision") || ""),
        });
        break;
      case "sender-audit":
        requireSettingsOwner(session);
        result = await app.api.command("sender-audit", {
          domain_id: String(form.get("domainId") || ""),
          domain: String(form.get("domain") || ""),
        });
        break;
      case "report-send":
        requireSettingsOwner(session);
        result = await app.api.command(
          "report-send",
          {},
          idField(form, "reportId"),
        );
        break;
      case "sync":
        result = await app.feedback.synchronize();
        break;
      case "resume":
        requireSettingsOwner(session);
        result = await app.api.command("resume", {});
        break;
      case "pause":
        requireSettingsOwner(session);
        result = await app.api.command("pause", {
          reason: "Paused by verified Shopify owner",
        });
        break;
      case "privacy":
        requireSettingsOwner(session);
        {
          const customerId = String(form.get("customerId") || "");
          if (
            !/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId) ||
            form.get("confirmed") !== "yes"
          )
            throw Error("Confirm the customer privacy request");
          await app.workspace.queuePrivacy(customerId);
          result = { status: "queued" };
        }
        break;
      default:
        throw Error("Unknown premium action");
    }
    return data({
      message:
        "Premium operation completed. Review the result and current service state.",
      result,
      preview: null as any,
    });
  } catch (error) {
    if (error instanceof Response) throw error;
    return data(
      {
        message:
          error instanceof Error ? error.message : "Premium operation failed",
        result: null as any,
        preview: null as any,
      },
      { status: 400 },
    );
  }
}

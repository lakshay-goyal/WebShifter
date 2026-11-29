import { PinterestPortableHandoffArchive } from "./pinterest-portable-handoff-archive.server";
/** Verified online identity, owner-only mutations, same-origin forms and persistent opt-in. */
import { randomUUID } from "node:crypto";
import {
  normalizePinterestStorefrontBaseUrl,
  PinterestStoreCatalogFeed,
} from "./pinterest-store-catalog-feed.server";
import {
  data,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
} from "react-router";
import { authenticate } from "../../shopify.server";
import { requireSettingsOwner } from "../../lib/settings.server";
import {
  requireAuthorizedMarketingDashboardAccess,
  requireSameOriginMarketingFormPost,
} from "../marketing-history/marketing-dashboard-permissions.server";
import {
  PinterestConnectionFactory,
  PinterestAgentApiClient,
} from "./pinterest-agent-connection-and-api-client.server";
import { PinterestWorkspaceRepository } from "./pinterest-workspace-repository.server";
import {
  buildPinterestCommand,
  validatePinterestEvidenceInput,
  type PinterestOperationSpec,
  type PinterestProfile,
} from "./pinterest-plugin-contracts";
/** `operations` is the calling plugin's own catalog (the engine ships none); only those commands are offered and accepted. */
export function createPinterestDashboardHandlers(
  profile: PinterestProfile,
  operations: readonly PinterestOperationSpec[],
) {
  return {
    loader: async ({ request }: LoaderFunctionArgs) => {
      const { session } = await authenticate.admin(request);
      await requireAuthorizedMarketingDashboardAccess(session);
      const workspace = new PinterestWorkspaceRepository(session.shop);
      const settings = await workspace.settings(profile);
      const cached = await workspace.cached(profile);
      let configured = false,
        remote: any = null,
        message = "";
      try {
        const connection = await new PinterestConnectionFactory().resolveForShop(
          session.shop,
          profile,
        );
        configured = !!connection;
        if (connection && settings.enabled) {
          remote = await new PinterestAgentApiClient(connection).dashboard();
          await workspace.cache(profile, remote);
        }
      } catch {
        message =
          "Connection unavailable. Saved deliverables remain available; refresh before making another publishing decision.";
      }
      return data(
        {
          profile,
          configured,
          settings,
          owner: !!session.onlineAccessInfo?.associated_user.account_owner,
          remote: remote || cached?.value || null,
          cached: !remote && !!cached,
          savedAt: cached?.savedAt || "",
          evidence: await workspace.evidence(),
          catalog:
            (await workspace.records.findRecordById<any[]>(
              "pinterest:catalog-preview",
            )) || [],
          operations,
          operationKey: randomUUID(),
          message,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    },
    action: async ({ request }: ActionFunctionArgs) => {
      const { session, admin } = await authenticate.admin(request);
      await requireAuthorizedMarketingDashboardAccess(session);
      requireSettingsOwner(session);
      requireSameOriginMarketingFormPost(request);
      const chunks: Uint8Array[] = [];
      let size = 0;
      const reader = request.body?.getReader();
      if (reader)
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.length;
          if (size > 200000) {
            await reader.cancel();
            throw new Response("Request too large", { status: 413 });
          }
          chunks.push(part.value);
        }
      const text = Buffer.concat(chunks).toString("utf8");
      const fields = Object.fromEntries(new URLSearchParams(text));
      const workspace = new PinterestWorkspaceRepository(session.shop);
      try {
        if (fields.operation === "download-handoff") {
          const cached = await workspace.cached(profile);
          const archive = new PinterestPortableHandoffArchive().createArchive(
            cached?.value?.handoff_files || {},
          );
          return new Response(new Uint8Array(archive), {
            headers: {
              "Content-Type": "application/zip",
              "Content-Disposition": `attachment; filename="pinterest-${profile}-handoff.zip"`,
              "Cache-Control": "private, no-store",
            },
          });
        }
        if (fields.operation === "preview-catalog") {
          const preview = await new PinterestStoreCatalogFeed(
            admin,
            await workspace.evidence(),
            undefined,
            {
              storefrontBaseUrl: (await workspace.settings(profile))
                .storefrontBaseUrl,
            },
          ).collect("local-preview");
          await workspace.records.saveRecord(
            "pinterest:catalog-preview",
            "pinterest-catalog",
            "",
            preview.premium_snapshot.products,
          );
          return data({
            message:
              "Current store products loaded for rights, destination and board review.",
            result: null,
          });
        }
        if (fields.operation === "verify-product") {
          const catalog =
            (await workspace.records.findRecordById<any[]>(
              "pinterest:catalog-preview",
            )) || [];
          const product = catalog.find(
            (item) => item.product_id === fields.productId,
          );
          if (!product)
            throw Error("Load the current catalog and select a product");
          if (fields.boardId && !/^[0-9]{1,30}$/.test(fields.boardId))
            throw Error("Use the selected Pinterest board's numeric ID");
          const evidence = await workspace.evidence();
          const updated = {
            ...evidence,
            product_evidence: {
              ...evidence.product_evidence,
              [product.product_id]: {
                image_rights_verified: fields.imageRights === "yes",
                landing_page_verified_at:
                  fields.landingVerified === "yes"
                    ? new Date().toISOString()
                    : null,
              },
            },
            board_ids_by_category: {
              ...evidence.board_ids_by_category,
              ...(fields.boardId ? { [product.category]: fields.boardId } : {}),
            },
          };
          await workspace.saveEvidence(updated);
          return data({
            message:
              "Product verification and category board saved. Regenerate drafts after board changes.",
            result: null,
          });
        }
        if (fields.operation === "verify-setup") {
          const allowed = [
            "business_account",
            "website_claim",
            "native_catalog_sync",
            "shopping_eligibility",
            "boards",
            "tracking_tag",
            "conversions_api",
            "landing_page_test",
            "publishing_access",
            "image_export",
            "merchant_handoff",
            "tracking_purchase_test",
          ];
          if (
            !allowed.includes(fields.taskId) ||
            fields.confirm !== "yes" ||
            !fields.evidenceReference?.trim() ||
            fields.evidenceReference.length > 300
          )
            throw Error(
              "Select a setup task, supply its verification reference and confirm the actual check",
            );
          const evidence = await workspace.evidence();
          const entry = {
            task_id: fields.taskId,
            status: "verified",
            evidence_reference: fields.evidenceReference,
            verified_at: new Date().toISOString(),
          };
          const launch = evidence.launch_setup_evidence || [];
          await workspace.saveEvidence({
            ...evidence,
            setup_evidence: {
              ...evidence.setup_evidence,
              [fields.taskId]: fields.evidenceReference,
            },
            launch_setup_evidence:
              fields.taskId === "tracking_purchase_test"
                ? launch
                : [
                    ...launch.filter(
                      (item: any) => item.task_id !== fields.taskId,
                    ),
                    entry,
                  ],
          });
          return data({
            message:
              "Verification reference saved. This records your check; it does not install an integration.",
            result: null,
          });
        }
        if (fields.operation === "save-evidence") {
          const evidence = validatePinterestEvidenceInput(
            JSON.parse(fields.evidence || "{}"),
          );
          await workspace.saveEvidence(evidence);
          return data({
            message:
              "Evidence saved. Reviews and publishing read these persisted values.",
            result: null,
          });
        }
        const connection = await new PinterestConnectionFactory().requireForShop(
          session.shop,
          profile,
        );
        const api = new PinterestAgentApiClient(connection);
        if (fields.operation === "activation") {
          const storefrontBaseUrl = normalizePinterestStorefrontBaseUrl(
            fields.storefrontBaseUrl,
          );
          if (fields.enabled !== "yes")
            await api.command(
              "pause",
              {
                actor: `shopify:${session.onlineAccessInfo!.associated_user.id}`,
              },
              fields.operationKey,
            );
          // Launch edits the headless storefront URL here; premium keeps the one saved by the setup wizard.
          const current = await workspace.settings(profile);
          await workspace.saveSettings(profile, {
            enabled: fields.enabled === "yes",
            automaticReviews:
              profile === "premium" && fields.automaticReviews === "yes",
            ...(profile === "launch"
              ? { storefrontBaseUrl }
              : current.storefrontBaseUrl
                ? { storefrontBaseUrl: current.storefrontBaseUrl }
                : {}),
          });
          return data({
            message:
              "Pinterest connection preferences saved. Resume a paused service explicitly after enabling.",
            result: null,
          });
        }
        if (!(await workspace.settings(profile)).enabled)
          throw Error("Enable this Pinterest connection first");
        if (fields.operation === "view-report") {
          return data({
            message: "Saved review loaded.",
            result: await api.report(fields.identifier),
          });
        }
        const command = buildPinterestCommand(
          operations,
          fields.operation,
          fields,
          `shopify:${session.onlineAccessInfo!.associated_user.id}`,
        );
        const result = await api.command(
          fields.operation,
          command,
          fields.operationKey,
        );
        if (result.ok === false)
          throw Error(result.message || "Pinterest rejected this operation");
        const remote = await api.dashboard();
        await workspace.cache(profile, remote);
        return data({
          message:
            "Pinterest operation completed. Review its saved result and publication status.",
          result: result.result,
        });
      } catch (error) {
        if (error instanceof Response) throw error;
        return data(
          {
            message:
              error instanceof Error
                ? error.message
                : "Pinterest action failed",
            result: null,
          },
          { status: 400 },
        );
      }
    },
  };
}

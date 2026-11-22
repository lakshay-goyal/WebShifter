/** Reconcile premium feedback and execute explicit schedule ownership with durable claims. */
import type { MarketingHistoryRecordStorage } from "../marketing-history/marketing-history-record-repository.server";
import type { PremiumApiPort } from "./premium-connection-and-api-client.server";
import { PremiumBridgeError } from "./premium-connection-and-api-client.server";
import { PremiumWorkspaceRepository } from "./premium-workspace-repository.server";
import { createHash } from "node:crypto";
import type {
  RecordedEmailMessage,
  EmailEngagementProviderEvent,
} from "../marketing-history/email-message-and-engagement-types";
import { applyEngagementEventToEmailHistory } from "../marketing-history/email-engagement-event-processing";
export interface NativeSuppressionPort {
  suppress(customerId: string, reason: string): Promise<void>;
}
export class PremiumFeedbackSynchronizer {
  constructor(
    private readonly store: MarketingHistoryRecordStorage,
    private readonly api: PremiumApiPort,
    private readonly native: NativeSuppressionPort,
  ) {}
  async synchronize() {
    const state = await this.api.read("sync-state");
    if (
      !Array.isArray(state.suppressions) ||
      !Array.isArray(state.messages) ||
      !Array.isArray(state.events) ||
      state.suppressions.length + state.messages.length + state.events.length >
        10000
    )
      throw Error("Invalid or oversized premium feedback");
    let suppressions = 0;
    for (const item of state.suppressions) {
      if (
        !/^gid:\/\/shopify\/Customer\/\d+$/.test(item.customer_id) ||
        !["unsubscribed", "bounced", "complained", "suppressed"].includes(
          item.reason,
        )
      )
        throw Error("Invalid premium suppression");
      await this.native.suppress(item.customer_id, item.reason);
      suppressions++;
    }
    for (const item of state.messages) {
      if (
        !/^gid:\/\/shopify\/Customer\/\d+$/.test(item.customer_id) ||
        typeof item.id !== "string" ||
        item.id.length > 256
      )
        throw Error("Invalid premium message identity");
      const sentAt = Date.parse(item.sent_at);
      if (!Number.isFinite(sentAt) || typeof item.campaign_id !== "string")
        throw Error("Invalid premium submission metadata");
      const id = `premium:${item.id}`;
      await this.store.insertRecordIfMissing(
        `email:${id}`,
        "email",
        item.customer_id,
        {
          id,
          customerId: item.customer_id,
          workflowId: item.campaign_id,
          stepId: "premium-campaign",
          templateId: item.campaign_id,
          revision: item.template_version || "",
          to: "",
          subject: "Premium campaign (content retained in premium service)",
          html: "",
          text: "",
          createdAt: sentAt,
          sentAt,
          providerId: item.provider_id || null,
          tracking: "unknown",
          status: "accepted",
          deliveredAt: null,
          firstOpenedAt: null,
          lastOpenedAt: null,
          lastClickedAt: null,
          opens: 0,
          clicks: 0,
          bounced: false,
          complained: false,
          origin: "email_agent_premium",
        } satisfies RecordedEmailMessage,
      );
    }
    for (const item of state.events) {
      if (typeof item.id !== "string" || item.id.length > 256)
        throw Error("Invalid premium feedback identity");
      const messageId = `premium:${item.message_id}`;
      const eventId = `premium:event:${createHash("sha256").update(item.id).digest("hex")}`;
      const at = Date.parse(item.occurred_at);
      const kinds: Record<string, string> = {
        sent: "sent",
        delivered: "delivered",
        delayed: "delivery_delayed",
        failed: "failed",
        bounced: "bounced",
        complained: "complained",
        opened: "opened",
        clicked: "clicked",
        unsubscribed: "suppressed",
      };
      if (!Number.isFinite(at) || !kinds[item.kind])
        throw Error("Invalid premium feedback metadata");
      await this.store.runInDatabaseTransaction(async (tx) => {
        const current = await tx.findRecordById<RecordedEmailMessage>(
          `email:${messageId}`,
        );
        if (
          !current ||
          current.origin !== "email_agent_premium" ||
          current.customerId !== item.customer_id ||
          (await tx.findRecordById(eventId))
        )
          return;
        const event: EmailEngagementProviderEvent = {
          id: eventId,
          providerId: current.providerId || "",
          messageId,
          type: kinds[item.kind],
          at,
          receivedAt: Date.now(),
          link: "",
        };
        await tx.insertRecordIfMissing(eventId, "event", messageId, event);
        await tx.saveRecord(
          `email:${messageId}`,
          "email",
          current.customerId,
          applyEngagementEventToEmailHistory(current, event),
        );
      });
    }
    await this.store.saveRecord("premium:sync-status", "premium-status", "", {
      at: Date.now(),
      suppressions,
      messages: state.messages.length,
      events: state.events.length,
    });
    return {
      suppressions,
      messages: state.messages.length,
      events: state.events.length,
    };
  }
}
export class PremiumBackgroundJobs {
  constructor(
    private readonly workspace: PremiumWorkspaceRepository,
    private readonly api: PremiumApiPort,
    private readonly feedback: PremiumFeedbackSynchronizer,
  ) {}
  async tick(now = new Date()) {
    const outcomes: Record<string, unknown> = {};
    for (const row of await this.workspace.store.listRecords<any>(
      "premium-lifecycle",
      undefined,
      100,
    )) {
      if (row.value.status !== "pending") continue;
      try {
        await this.api.command(row.value.kind, {});
        await this.workspace.store.deleteRecordById(row.id);
        outcomes[row.value.kind] = "completed";
      } catch {
        outcomes[row.value.kind] = "pending";
      }
    }
    for (const row of await this.workspace.store.listRecords<any>(
      "premium-privacy",
      undefined,
      100,
    )) {
      if (row.value.status !== "pending") continue;
      try {
        await this.api.command("privacy-erase", {
          customer_id: row.value.customerId,
          confirm: row.value.customerId,
        });
        await this.workspace.store.deleteRecordById(row.id);
      } catch {
        outcomes.privacy = "pending";
      }
    }
    const settings = await this.workspace.settings();
    if (!settings.enabled) return { ...outcomes, status: "disabled" };
    outcomes.feedback = await this.feedback.synchronize();
    if (settings.scheduleOwner !== "plugin")
      return { ...outcomes, status: "python_schedule_owner" };
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: settings.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
      })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
    const day = `${parts.year}-${parts.month}-${parts.day}`;
    const commands = [
      ...(settings.daily
        ? [
            {
              key: `daily:${day}`,
              name: "run" as const,
              payload: { cadence: "daily" },
            },
          ]
        : []),
      ...(settings.weekly && parts.weekday === "Mon"
        ? [
            {
              key: `weekly:${day}`,
              name: "run" as const,
              payload: { cadence: "weekly" },
            },
          ]
        : []),
      ...(settings.monthly && parts.day === "01"
        ? [
            {
              key: `monthly:${day}`,
              name: "run" as const,
              payload: { cadence: "monthly" },
            },
          ]
        : []),
      ...(settings.worker
        ? [
            {
              key: `worker:${Math.floor(now.getTime() / 900000)}`,
              name: "worker" as const,
              payload: {},
            },
          ]
        : []),
    ];
    for (const command of commands) {
      const claim = await this.workspace.claimJob(command.key);
      if (!claim.claimed) continue;
      try {
        outcomes[command.key] = await this.api.command(
          command.name,
          command.payload,
        );
        await this.workspace.finishJob(claim.id, "completed");
      } catch (error) {
        await this.workspace.finishJob(
          claim.id,
          error instanceof PremiumBridgeError && error.ambiguous
            ? "unknown"
            : "failed",
        );
        outcomes[command.key] = "Review job status before retry";
      }
    }
    return outcomes;
  }
}

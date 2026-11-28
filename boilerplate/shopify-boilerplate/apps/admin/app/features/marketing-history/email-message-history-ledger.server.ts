/** Persist rendered email snapshots and idempotent engagement events, reconcile early callbacks and erase retained content. */
import type { PrismaClient } from "@prisma/client";
import db from "../../db.server";
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
import { hashMarketingRecordIdentifier } from "./marketing-record-identifier-hashing.server";
import { applyEngagementEventToEmailHistory } from "./email-engagement-event-processing";
import { getEmailDeliveryCredentials } from "../email-marketing/email-runtime-settings.server";
import type {
  RecordedEmailMessage,
  EmailEngagementProviderEvent,
} from "./email-message-and-engagement-types";
export class EmailMessageHistoryLedger {
  readonly store: MarketingHistoryRecordRepository;
  constructor(
    readonly shop: string,
    private database: PrismaClient = db,
  ) {
    this.store = new MarketingHistoryRecordRepository(shop, database);
  }
  async recordEmailSnapshotBeforeSending(
    input: Pick<
      RecordedEmailMessage,
      | "id"
      | "customerId"
      | "workflowId"
      | "stepId"
      | "templateId"
      | "revision"
      | "to"
      | "subject"
      | "html"
      | "text"
    >,
  ) {
    // Tracking declaration: the client's setup wizard value, else the env agency default.
    const { trackingEnabled } = await getEmailDeliveryCredentials(
      this.shop,
      this.database,
    );
    await this.store.insertRecordIfMissing(
      `email:${input.id}`,
      "email",
      input.customerId,
      {
        ...input,
        createdAt: Date.now(),
        sentAt: null,
        providerId: null,
        tracking:
          trackingEnabled === "true"
            ? "enabled"
            : trackingEnabled === "false"
              ? "disabled"
              : "unknown",
        status: "submitting",
        deliveredAt: null,
        firstOpenedAt: null,
        lastOpenedAt: null,
        lastClickedAt: null,
        opens: 0,
        clicks: 0,
        bounced: false,
        complained: false,
      },
    );
  }
  async recordProviderAcceptedEmail(id: string, providerId: string) {
    await this.store.runInDatabaseTransaction(async (tx) => {
      const m = await tx.findRecordById<RecordedEmailMessage>(`email:${id}`);
      if (!m) return; // An erased contact must never be resurrected by a late response.
      if (m.providerId && m.providerId !== providerId)
        throw Error("Message provider changed");
      m.providerId = providerId;
      m.sentAt ??= Date.now();
      if (
        ["submitting", "retry_pending", "submission_failed", "held"].includes(
          m.status,
        )
      )
        m.status = "accepted";
      await tx.saveRecord(`email:${id}`, "email", m.customerId, m);
      await tx.saveRecord(
        `provider:${hashMarketingRecordIdentifier(providerId)}`,
        "provider",
        m.customerId,
        {
          messageId: id,
        },
      );
    });
    await this.applyPendingEventsForProviderEmail(providerId);
    const message = await this.store.findRecordById<RecordedEmailMessage>(
      `email:${id}`,
    );
    if (message)
      await this.store.saveRecord(
        `native:${message.customerId}`,
        "native-sync",
        message.customerId,
        { status: "pending", nonce: crypto.randomUUID() },
      );
  }
  async recordEmailEngagementEvent(event: EmailEngagementProviderEvent) {
    await this.store.runInDatabaseTransaction(async (tx) => {
      // Event identity stays durable after application; no increments on replay.
      if (
        await tx.findRecordById(
          `receipt:${hashMarketingRecordIdentifier(event.id)}`,
        )
      )
        return;
      const tombstone = await tx.findRecordById<{ at: number }>(
        "erased-provider:" + hashMarketingRecordIdentifier(event.providerId),
      );
      if (tombstone) return;
      await tx.insertRecordIfMissing(
        `receipt:${hashMarketingRecordIdentifier(event.id)}`,
        "receipt",
        event.providerId,
        event,
      );
    });
    await this.applyPendingEventsForProviderEmail(event.providerId);
  }
  async applyPendingEventsForProviderEmail(providerId: string) {
    for (;;) {
      const receipts =
        await this.store.listRecords<EmailEngagementProviderEvent>(
          "receipt",
          providerId,
          100,
        );
      if (!receipts.length) return;
      let progress = 0;
      for (const row of receipts) {
        await this.store.runInDatabaseTransaction(async (tx) => {
          const pending = await tx.findRecordById<EmailEngagementProviderEvent>(
            row.id,
          );
          if (
            !pending ||
            !(
              await tx.listRecords<EmailEngagementProviderEvent>(
                "receipt",
                providerId,
                100,
              )
            ).some((r) => r.id === row.id)
          )
            return;
          const map = await tx.findRecordById<{ messageId: string }>(
            `provider:${hashMarketingRecordIdentifier(providerId)}`,
          );
          const id = map?.messageId || pending.messageId;
          const m = id
            ? await tx.findRecordById<RecordedEmailMessage>(`email:${id}`)
            : null;
          if (!m || (m.providerId && m.providerId !== providerId)) return;
          m.providerId = providerId;
          const next = applyEngagementEventToEmailHistory(m, pending);
          await tx.saveRecord(`email:${id}`, "email", m.customerId, next);
          await tx.saveRecord(
            `provider:${hashMarketingRecordIdentifier(providerId)}`,
            "provider",
            m.customerId,
            { messageId: id },
          );
          await tx.saveRecord(row.id, "event", id, pending);
          if (["bounced", "complained", "suppressed"].includes(pending.type)) {
            await (
              tx as MarketingHistoryRecordRepository
            ).database.emailAutomationSuppression.upsert({
              where: {
                shop_customerId: { shop: this.shop, customerId: m.customerId },
              },
              create: {
                shop: this.shop,
                customerId: m.customerId,
                reason: pending.type,
              },
              update: { reason: pending.type },
            });
          }
          await tx.saveRecord(
            `native:${m.customerId}`,
            "native-sync",
            m.customerId,
            {
              status: "pending",
              nonce: crypto.randomUUID(),
            },
          );
          progress++;
        });
      }
      if (!progress) return;
    }
  }
  async recordEmailSubmissionState(
    id: string,
    status: "retry_pending" | "submission_failed" | "held",
  ) {
    await this.store.runInDatabaseTransaction(async (tx) => {
      const m = await tx.findRecordById<RecordedEmailMessage>(`email:${id}`);
      if (m && !m.providerId)
        await tx.saveRecord(`email:${id}`, "email", m.customerId, {
          ...m,
          status,
        });
    });
  }
  async eraseEmailMessageAndEngagementHistory(m: RecordedEmailMessage) {
    await this.store.runInDatabaseTransaction(async (tx) => {
      if (m.providerId)
        await tx.saveRecord(
          "erased-provider:" + hashMarketingRecordIdentifier(m.providerId),
          "tombstone",
          "",
          { at: Date.now() },
        );
      await tx.deleteRecordsByParentId(m.id);
      await tx.deleteRecordById(`email:${m.id}`);
      await tx.saveRecord(
        `native:${m.customerId}`,
        "native-sync",
        m.customerId,
        {
          status: "pending",
          nonce: crypto.randomUUID(),
        },
      );
    });
  }
  async eraseCustomerEmailHistory(customerId: string) {
    for (;;) {
      const rows = await this.store.listRecords<RecordedEmailMessage>(
        "email",
        customerId,
        100,
      );
      if (!rows.length) break;
      for (const r of rows)
        await this.store.runInDatabaseTransaction(async (tx) => {
          if (r.value.providerId)
            await tx.saveRecord(
              "erased-provider:" +
                hashMarketingRecordIdentifier(r.value.providerId),
              "tombstone",
              "",
              { at: Date.now() },
            );
          await tx.deleteRecordsByParentId(r.value.id);
          await tx.deleteRecordById(r.id);
        });
    }
    for (let offset = 0; ; offset += 1000) {
      const rows = await this.store.listRecords<any>(
        "incoming",
        customerId,
        1000,
        offset,
      );
      for (const row of rows)
        await this.store.saveRecord(
          `erased-incoming:${hashMarketingRecordIdentifier(row.value.id)}`,
          "tombstone",
          "",
          { at: Date.now() },
        );
      if (rows.length < 1000) break;
    }
    const links = [];
    for (let offset = 0; ; offset += 1000) {
      const rows = await this.store.listRecords<any>(
        "link",
        customerId,
        1000,
        offset,
      );
      links.push(...rows);
      if (rows.length < 1000) break;
    }
    await this.store.deleteRecordsByParentId(customerId);
    for (const row of links)
      await this.store.saveRecord(row.id, "link", customerId, row.value);
    await this.store.saveRecord(
      `native:${customerId}`,
      "native-sync",
      customerId,
      {
        status: "pending",
        nonce: crypto.randomUUID(),
      },
    );
  }
}

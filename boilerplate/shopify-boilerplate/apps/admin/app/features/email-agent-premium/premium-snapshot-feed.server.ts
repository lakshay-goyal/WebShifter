/** Project native retained data into the canonical Python Snapshot contract. */
import { createHash } from "node:crypto";
import type { MarketingHistoryRecordStorage } from "../marketing-history/marketing-history-record-repository.server";
import type {
  RecordedEmailMessage,
  EmailEngagementProviderEvent,
} from "../marketing-history/email-message-and-engagement-types";
import type { PremiumConnection } from "./premium-connection-and-api-client.server";
export interface PremiumNativeSnapshotPort {
  suppressions(): Promise<{ customerId: string; reason: string }[]>;
  workflows(): Promise<
    {
      workflow_id: string;
      queued: number;
      failed: number;
      completed: number;
      oldest_due_at: string | null;
    }[]
  >;
}
export class PremiumSnapshotFeed {
  constructor(
    readonly store: MarketingHistoryRecordStorage,
    private readonly native: PremiumNativeSnapshotPort,
    private readonly connection: PremiumConnection,
    private readonly now: () => number = Date.now,
    private readonly maxRecords = 10000,
    private readonly tracking = "unknown",
  ) {}
  private async records<T>(kind: string) {
    const result: { id: string; parent: string; value: T }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const rows = await this.store.listRecords<T>(
        kind,
        undefined,
        1000,
        offset,
      );
      result.push(...rows);
      if (result.length > this.maxRecords)
        throw new Error(
          "Premium snapshot exceeds record limit; use a larger integration/export service.",
        );
      if (rows.length < 1000) return result;
    }
  }
  async collect() {
    const collectedAt = new Date(this.now()).toISOString();
    const [emailRows, eventRows, interactions, suppressions, workflows] =
      await Promise.all([
        this.records<RecordedEmailMessage>("email"),
        this.records<EmailEngagementProviderEvent>("event"),
        this.records<any>("premium-interaction"),
        this.native.suppressions(),
        this.native.workflows(),
      ]);
    const gid = (value: string) =>
      /^gid:\/\/shopify\/Customer\/\d+$/.test(value);
    const prefix = (id: string) => `shopify:email:${id}`;
    const messages = emailRows
      .filter(
        (row) =>
          row.value.origin !== "email_agent_premium" &&
          row.value.sentAt !== null &&
          [
            "accepted",
            "sent",
            "delivery_delayed",
            "delivered",
            "opened",
            "clicked",
            "bounced",
            "complained",
          ].includes(row.value.status) &&
          gid(row.value.customerId),
      )
      .map(({ value: m }) => ({
        id: prefix(m.id),
        customer_id: m.customerId,
        campaign_id: m.workflowId,
        sent_at: new Date(m.sentAt!).toISOString(),
        category: "marketing",
        workflow_id: m.workflowId,
        template_version: m.revision,
        provider_id: m.providerId,
      }));
    const sentIds = new Set(messages.map((m) => m.id));
    const customerByMessage = new Map(
      emailRows.map((row) => [row.value.id, row.value.customerId]),
    );
    const supported: Record<string, string> = {
      sent: "sent",
      delivered: "delivered",
      delivery_delayed: "delayed",
      failed: "failed",
      bounced: "bounced",
      complained: "complained",
      opened: "opened",
      clicked: "clicked",
      suppressed: "failed",
    };
    const events: Record<string, unknown>[] = messages.map((m) => ({
      id: `${m.id}:accepted`,
      kind: "accepted",
      occurred_at: m.sent_at,
      customer_id: m.customer_id,
      message_id: m.id,
      campaign_id: m.campaign_id,
      source: "shopify_email_plugin",
      properties: {},
    }));
    for (const row of eventRows) {
      const e = row.value,
        customer = customerByMessage.get(row.parent),
        kind = supported[e.type];
      if (
        !kind ||
        !customer ||
        !gid(customer) ||
        !Number.isFinite(e.at) ||
        !sentIds.has(prefix(row.parent))
      )
        continue;
      events.push({
        id: `shopify:event:${e.id}`,
        kind,
        occurred_at: new Date(e.at).toISOString(),
        customer_id: customer,
        message_id: prefix(row.parent),
        source: "shopify_email_plugin",
        properties: { received_at: new Date(e.receivedAt).toISOString() },
      });
    }
    const raw = interactions
      .map((row) => row.value)
      .filter(
        (e) => gid(e.customer_id) && Number.isFinite(Date.parse(e.occurred_at)),
      );
    const latest = new Map<string, any>();
    for (const e of raw) {
      if (["cart.updated", "checkout.started"].includes(e.kind)) {
        const key = `${e.customer_id}:${e.kind}`;
        if (!latest.has(key) || e.occurred_at > latest.get(key).occurred_at)
          latest.set(key, e);
      } else events.push(e);
    }
    const delay = 3600_000;
    for (const e of latest.values())
      if (this.now() - Date.parse(e.occurred_at) >= delay) {
        events.push({
          ...e,
          id: e.id + ":abandoned",
          kind:
            e.kind === "cart.updated" ? "cart.abandoned" : "checkout.abandoned",
        });
      }
    const snapshot = {
      tenant_id: this.connection.tenantId,
      collected_at: collectedAt,
      customers: suppressions
        .filter((s) => gid(s.customerId))
        .map((s) => ({
          id: s.customerId,
          marketing_consent: null,
          suppressed: true,
          traits: {},
        })),
      products: [],
      orders: [],
      messages,
      events,
      workflows,
      coverage: {
        customers: false,
        products: false,
        orders: false,
        messages: this.connection.ledgerComplete,
        events:
          this.tracking === "enabled" &&
          emailRows
            .filter((row) => sentIds.has(prefix(row.value.id)))
            .every((row) => row.value.tracking === "enabled"),
        workflows: true,
      },
      warnings: [
        "Connect the native Shopify source for authoritative customers, consent, product variants and orders.",
        "This feed includes retained agency runtime records only. Complete messages coverage requires operator confirmation that all marketing senders are represented.",
        "Runtime email messages are conservatively classified as marketing for frequency caps.",
        ...(this.tracking !== "enabled"
          ? ["Provider engagement tracking is disabled or unverified."]
          : []),
      ],
      source: "shopify_email_agent_premium",
    };
    if (Buffer.byteLength(JSON.stringify(snapshot)) > 20 * 1024 * 1024)
      throw Error("Premium snapshot exceeds byte limit");
    return snapshot;
  }
}
export class PremiumInteractionCapture {
  constructor(
    private readonly store: MarketingHistoryRecordStorage,
    private readonly now: () => number = Date.now,
  ) {}
  async recordVerifiedAutomationEvent(input: {
    customerId: string;
    event: string;
    subject: string;
    timestamp: number;
    values?: Record<string, string>;
  }) {
    const mapped: Record<string, string> = {
      "customer.subscribed": "subscribed",
      "order.placed": "order.placed",
      "cart.updated": "cart.updated",
      "checkout.started": "checkout.started",
    };
    const kind = mapped[input.event];
    if (!kind || !/^gid:\/\/shopify\/Customer\/\d+$/.test(input.customerId))
      return;
    const id =
      "shopify:interaction:" +
      createHash("sha256")
        .update(
          JSON.stringify([
            input.customerId,
            input.event,
            input.subject,
            input.timestamp,
          ]),
        )
        .digest("hex");
    await this.store.insertRecordIfMissing(
      id,
      "premium-interaction",
      input.customerId,
      {
        id,
        kind,
        occurred_at: new Date(input.timestamp).toISOString(),
        customer_id: input.customerId,
        source: "shopify_verified_application",
        properties: {
          subject_id: input.subject,
          received_at: new Date(this.now()).toISOString(),
        },
      },
    );
  }
  async recordVerifiedCustomEvent(input: any) {
    const supported = [
      "viewed",
      "birthday",
      "anniversary",
      "reward.earned",
      "referral.completed",
      "price.dropped",
      "back_in_stock",
      "quote.requested",
      "account.approved",
    ];
    if (
      !input ||
      !supported.includes(input.kind) ||
      !/^gid:\/\/shopify\/Customer\/\d+$/.test(input.customer_id) ||
      !/^[A-Za-z0-9:_-]{1,150}$/.test(input.id) ||
      !Number.isFinite(Date.parse(input.occurred_at)) ||
      Math.abs(this.now() - Date.parse(input.occurred_at)) > 300000 ||
      !input.properties ||
      typeof input.properties !== "object" ||
      Array.isArray(input.properties)
    )
      throw Error("Invalid verified premium event");
    const allowed = [
      "product_id",
      "requested_notification",
      "previous_price",
      "current_price",
    ];
    if (Object.keys(input.properties).some((key) => !allowed.includes(key)))
      throw Error("Unsupported event properties");
    const properties = Object.fromEntries(
      Object.entries(input.properties).filter(([, value]) =>
        ["string", "boolean", "number"].includes(typeof value),
      ),
    );
    if (
      properties.product_id &&
      !/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(
        String(properties.product_id),
      )
    )
      throw Error("Expected a Shopify variant GID");
    const id = `shopify:custom:${input.id}`;
    await this.store.insertRecordIfMissing(
      id,
      "premium-interaction",
      input.customer_id,
      {
        id,
        kind: input.kind,
        occurred_at: new Date(input.occurred_at).toISOString(),
        customer_id: input.customer_id,
        source: "shopify_verified_adapter",
        properties,
      },
    );
  }
}

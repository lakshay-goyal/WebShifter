import { describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import type { MarketingHistoryRecordStorage } from "../../apps/admin/app/features/marketing-history/marketing-history-record-repository.server";
import {
  PremiumConnectionResolver,
  PremiumApiClient,
  PremiumBridgeError,
  verifyPremiumBearerToken,
  type PremiumApiPort,
} from "../../apps/admin/app/features/email-agent-premium/premium-connection-and-api-client.server";
import {
  PremiumWorkspaceRepository,
  DEFAULT_PREMIUM_SETTINGS,
} from "../../apps/admin/app/features/email-agent-premium/premium-workspace-repository.server";
import {
  PremiumSnapshotFeed,
  PremiumInteractionCapture,
} from "../../apps/admin/app/features/email-agent-premium/premium-snapshot-feed.server";
import {
  PremiumBackgroundJobs,
  PremiumFeedbackSynchronizer,
} from "../../apps/admin/app/features/email-agent-premium/premium-feedback-and-jobs.server";
export class MemoryStore implements MarketingHistoryRecordStorage {
  rows = new Map<string, any>();
  async findRecordById<T>(id: string): Promise<T | null> {
    return this.rows.get(id)?.value ?? null;
  }
  async saveRecord<T>(id: string, kind: string, parent: string, value: T) {
    this.rows.set(id, {
      id,
      kind,
      parent,
      value,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }
  async insertRecordIfMissing<T>(
    id: string,
    kind: string,
    parent: string,
    value: T,
  ) {
    if (this.rows.has(id)) return false;
    await this.saveRecord(id, kind, parent, value);
    return true;
  }
  async listRecords<T>(kind: string, parent?: string, limit = 50, offset = 0) {
    return [...this.rows.values()]
      .filter(
        (r) => r.kind === kind && (parent === undefined || r.parent === parent),
      )
      .slice(offset, offset + limit) as any;
  }
  async deleteRecordById(id: string) {
    this.rows.delete(id);
  }
  async deleteRecordsByParentId(parent: string) {
    for (const [key, row] of this.rows)
      if (row.parent === parent) this.rows.delete(key);
  }
  async runInDatabaseTransaction<T>(
    fn: (store: MarketingHistoryRecordStorage) => Promise<T>,
  ) {
    return fn(this);
  }
}
const env = {
  EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON: JSON.stringify({
    "one.myshopify.com": {
      tenant_id: "one",
      base_url: "https://premium.example.test",
      api_token_env: "OPERATOR",
      read_token_env: "READER",
      snapshot_token_env: "SOURCE",
      worker_token_env: "WORKER",
      ledger_complete: true,
    },
  }),
  OPERATOR: "operator-secret",
  READER: "reader-secret",
  SOURCE: "source-secret",
  WORKER: "worker-secret",
};
const connection = new PremiumConnectionResolver(env).require(
  "one.myshopify.com",
);
const customer = "gid://shopify/Customer/123";
const now = Date.parse("2026-11-20T12:00:00Z");
const native = {
  suppressions: async () => [{ customerId: customer, reason: "unsubscribed" }],
  workflows: async () => [
    {
      workflow_id: "welcome",
      queued: 1,
      failed: 0,
      completed: 2,
      oldest_due_at: null,
    },
  ],
};
function fakeApi() {
  const commands: any[] = [];
  const value: PremiumApiPort = {
    read: async () => ({ suppressions: [], messages: [], events: [] }),
    campaign: async () => null,
    command: async (name, payload, id) => {
      commands.push({ name, payload, id });
      return { status: "completed" };
    },
  };
  return { value, commands };
}
describe("premium connection and transport boundaries", () => {
  test("mapping binds shop/tenant/secret references and rejects invalid destinations", () => {
    expect(connection.tenantId).toBe("one");
    expect(
      new PremiumConnectionResolver(env).resolve("other.myshopify.com"),
    ).toBeNull();
    expect(
      new PremiumConnectionResolver(env).resolve("one.myshopify.com.evil.test"),
    ).toBeNull();
    for (const url of [
      "http://premium.example.test",
      "https://user:pass@premium.example.test/",
      "https://premium.example.test/path",
      "https://premium.example.test/?token=x",
    ]) {
      expect(() =>
        new PremiumConnectionResolver({
          ...env,
          EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON:
            env.EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON.replace(
              "https://premium.example.test",
              url,
            ),
        }).require("one.myshopify.com"),
      ).toThrow();
    }
  });
  test("feed and worker require exact Bearer prefix", () => {
    expect(
      verifyPremiumBearerToken(
        new Request("https://app.test", {
          headers: { authorization: "source-secret" },
        }),
        "source-secret",
      ),
    ).toBeFalse();
    expect(
      verifyPremiumBearerToken(
        new Request("https://app.test", {
          headers: { authorization: "Bearer source-secret" },
        }),
        "source-secret",
      ),
    ).toBeTrue();
  });
  test("different shops cannot share a remote tenant or source/worker secret", () => {
    const map = JSON.parse(env.EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON);
    map["two.myshopify.com"] = { ...map["one.myshopify.com"] };
    expect(() =>
      new PremiumConnectionResolver({
        ...env,
        EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON: JSON.stringify(map),
      }).require("one.myshopify.com"),
    ).toThrow();
    map["two.myshopify.com"].tenant_id = "two";
    expect(() =>
      new PremiumConnectionResolver({
        ...env,
        EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON: JSON.stringify(map),
      }).require("one.myshopify.com"),
    ).toThrow();
  });
  test("HTTP methods have bounded destinations/no redirects and never retry ambiguous commands", async () => {
    let count = 0;
    const client = new PremiumApiClient(connection, (async (
      url: any,
      init: any,
    ) => {
      count++;
      expect(String(url)).toBe(
        "https://premium.example.test/v1/tenants/one/campaigns/draft-1/queue",
      );
      expect(init.redirect).toBe("error");
      expect(init.headers.Authorization).toBe("Bearer operator-secret");
      throw Error("socket timeout");
    }) as typeof fetch);
    try {
      await client.command("queue", {}, "draft-1");
      throw Error("expected failure");
    } catch (error) {
      expect(error).toBeInstanceOf(PremiumBridgeError);
      expect((error as PremiumBridgeError).ambiguous).toBeTrue();
    }
    expect(count).toBe(1);
  });
  test("viewer client uses reader token and does not include raw service body in errors", async () => {
    const client = new PremiumApiClient(
      connection,
      (async (_u: any, init: any) => {
        expect(init.headers.Authorization).toBe("Bearer reader-secret");
        return new Response("operator-secret", { status: 401 });
      }) as typeof fetch,
      false,
    );
    await expect(client.read("dashboard")).rejects.toThrow(
      "Premium service is unavailable",
    );
  });
});
describe("normalized source and interaction evidence", () => {
  test("actual feed exports exact sent identities and no content; canonical fixture is generated", async () => {
    const store = new MemoryStore();
    const message = {
      id: "message1",
      customerId: customer,
      workflowId: "welcome",
      revision: "published-v1",
      sentAt: now - 10000,
      providerId: "provider1",
      status: "accepted",
      to: "private@example.test",
      html: "secret body",
      subject: "Private",
      text: "Private",
      createdAt: now - 20000,
    };
    await store.saveRecord("email:message1", "email", customer, message);
    await store.saveRecord("email:failed", "email", customer, {
      ...message,
      id: "failed",
      sentAt: null,
      providerId: null,
      status: "submission_failed",
    });
    await store.saveRecord("receipt1", "event", "message1", {
      id: "receipt1",
      type: "clicked",
      at: now - 5000,
      receivedAt: now - 1000,
      providerId: "provider1",
      messageId: "message1",
      link: "https://example.test/private?customer=123",
    });
    const snapshot = await new PremiumSnapshotFeed(
      store,
      native,
      connection,
      () => now,
      10000,
      "enabled",
    ).collect();
    expect(snapshot.messages).toHaveLength(1);
    expect(snapshot.messages[0].id).toBe("shopify:email:message1");
    expect(snapshot.events[1].message_id).toBe(snapshot.messages[0].id);
    expect(snapshot.customers[0].id).toBe(customer);
    expect(snapshot.coverage.customers).toBeFalse();
    expect(snapshot.coverage.messages).toBeTrue();
    expect(JSON.stringify(snapshot)).not.toContain("private@example.test");
    expect(JSON.stringify(snapshot)).not.toContain("secret body");
    expect(JSON.stringify(snapshot)).not.toContain("?customer=");
    mkdirSync(new URL("./fixtures", import.meta.url), { recursive: true });
    writeFileSync(
      new URL("./fixtures/shopify-snapshot.json", import.meta.url),
      JSON.stringify(snapshot, null, 2) + "\n",
    );
  });
  test("missing tracking/ledger completeness are explicit unknown coverage", async () => {
    const snapshot = await new PremiumSnapshotFeed(
      new MemoryStore(),
      native,
      { ...connection, ledgerComplete: false },
      () => now,
    ).collect();
    expect(snapshot.coverage.messages).toBeFalse();
    expect(snapshot.coverage.events).toBeFalse();
  });
  test("record bounds fail rather than reporting a truncated complete ledger", async () => {
    const store = new MemoryStore();
    await store.saveRecord("1", "email", "", {});
    await store.saveRecord("2", "email", "", {});
    await expect(
      new PremiumSnapshotFeed(
        store,
        native,
        connection,
        () => now,
        1,
      ).collect(),
    ).rejects.toThrow("record limit");
  });
  test("signed source interactions deduplicate and latest activity delays abandonment", async () => {
    const store = new MemoryStore(),
      capture = new PremiumInteractionCapture(store, () => now);
    const event = {
      customerId: customer,
      event: "cart.updated",
      subject: "cart:1",
      timestamp: now - 7200000,
    };
    await capture.recordVerifiedAutomationEvent(event);
    await capture.recordVerifiedAutomationEvent(event);
    expect(await store.listRecords("premium-interaction")).toHaveLength(1);
    let snapshot = await new PremiumSnapshotFeed(
      store,
      native,
      connection,
      () => now,
    ).collect();
    expect(snapshot.events.some((e) => e.kind === "cart.abandoned")).toBeTrue();
    await capture.recordVerifiedAutomationEvent({
      ...event,
      timestamp: now - 1000,
    });
    snapshot = await new PremiumSnapshotFeed(
      store,
      native,
      connection,
      () => now,
    ).collect();
    expect(
      snapshot.events.some((e) => e.kind === "cart.abandoned"),
    ).toBeFalse();
  });
  test("custom trusted events reject arbitrary customer identity/properties", async () => {
    const capture = new PremiumInteractionCapture(new MemoryStore(), () => now);
    await expect(
      capture.recordVerifiedCustomEvent({
        id: "view1",
        kind: "viewed",
        customer_id: "123",
        occurred_at: new Date(now).toISOString(),
        properties: {},
      }),
    ).rejects.toThrow();
    await expect(
      capture.recordVerifiedCustomEvent({
        id: "view1",
        kind: "viewed",
        customer_id: customer,
        occurred_at: new Date(now).toISOString(),
        properties: { raw_email: "private@example.test" },
      }),
    ).rejects.toThrow();
  });
});
describe("activation, feedback and schedule persistence", () => {
  test("activation defaults disabled and persisted readback enforces fields", async () => {
    const store = new MemoryStore(),
      workspace = new PremiumWorkspaceRepository(store);
    expect((await workspace.settings()).enabled).toBeFalse();
    await workspace.saveSettings({
      ...DEFAULT_PREMIUM_SETTINGS,
      enabled: true,
      timezone: "Asia/Kolkata",
    });
    expect(
      (await new PremiumWorkspaceRepository(store).settings()).timezone,
    ).toBe("Asia/Kolkata");
    await expect(
      workspace.saveSettings({
        ...DEFAULT_PREMIUM_SETTINGS,
        timezone: "invalid",
      }),
    ).rejects.toThrow();
  });
  test("feedback imports namespaced history and suppresses native customer", async () => {
    const store = new MemoryStore(),
      api = fakeApi().value;
    api.read = async () => ({
      suppressions: [{ customer_id: customer, reason: "complained" }],
      messages: [
        {
          id: "premium1",
          customer_id: customer,
          campaign_id: "campaign-1",
          sent_at: new Date(now).toISOString(),
          provider_id: "provider-premium-1",
        },
      ],
      events: [
        {
          id: "event1",
          message_id: "premium1",
          kind: "clicked",
          occurred_at: new Date(now + 1000).toISOString(),
          customer_id: customer,
        },
      ],
    });
    const calls: any[] = [];
    const synchronizer = new PremiumFeedbackSynchronizer(store, api, {
      suppress: async (...args) => {
        calls.push(args);
      },
    });
    await synchronizer.synchronize();
    await synchronizer.synchronize();
    expect(calls).toEqual([
      [customer, "complained"],
      [customer, "complained"],
    ]);
    const message: any = await store.findRecordById("email:premium:premium1");
    expect(message.origin).toBe("email_agent_premium");
    expect(message.clicks).toBe(1);
    expect(message.status).toBe("clicked");
    expect(await store.listRecords("email")).toHaveLength(1);
    const feed = await new PremiumSnapshotFeed(
      store,
      native,
      connection,
      () => now + 2000,
    ).collect();
    expect(feed.messages).toHaveLength(0);
  });
  test("daily/weekly review jobs dedupe, never call worker unless explicitly enabled", async () => {
    const store = new MemoryStore(),
      workspace = new PremiumWorkspaceRepository(store),
      api = fakeApi();
    await workspace.saveSettings({
      ...DEFAULT_PREMIUM_SETTINGS,
      enabled: true,
      scheduleOwner: "plugin",
    });
    const feedback = new PremiumFeedbackSynchronizer(store, api.value, {
      suppress: async () => {},
    });
    const jobs = new PremiumBackgroundJobs(workspace, api.value, feedback);
    await jobs.tick(new Date("2026-11-23T04:00:00Z"));
    await jobs.tick(new Date("2026-11-23T04:10:00Z"));
    expect(api.commands.map((c) => c.name)).toEqual(["run", "run"]);
    expect(api.commands.map((c) => c.payload.cadence)).toEqual([
      "daily",
      "weekly",
    ]);
  });
  test("Python schedule owner never duplicates report or send jobs", async () => {
    const store = new MemoryStore(),
      workspace = new PremiumWorkspaceRepository(store),
      api = fakeApi();
    await workspace.saveSettings({
      ...DEFAULT_PREMIUM_SETTINGS,
      enabled: true,
      worker: true,
    });
    await new PremiumBackgroundJobs(
      workspace,
      api.value,
      new PremiumFeedbackSynchronizer(store, api.value, {
        suppress: async () => {},
      }),
    ).tick();
    expect(api.commands).toHaveLength(0);
  });
  test("disabled plugin only retries idempotent queued privacy lifecycle", async () => {
    const store = new MemoryStore(),
      workspace = new PremiumWorkspaceRepository(store),
      api = fakeApi();
    await workspace.queuePrivacy(customer);
    await workspace.queueLifecycle("pause");
    await new PremiumBackgroundJobs(
      workspace,
      api.value,
      new PremiumFeedbackSynchronizer(store, api.value, {
        suppress: async () => {},
      }),
    ).tick();
    expect(api.commands.map((c) => c.name)).toEqual(["pause", "privacy-erase"]);
    expect(await store.listRecords("premium-privacy")).toHaveLength(0);
  });
});

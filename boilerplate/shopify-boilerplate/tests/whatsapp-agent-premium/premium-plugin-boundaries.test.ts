import { test, expect } from "bun:test";
import {
  PremiumOperationRequestFactory,
  requireConfiguredPremiumShop,
  validatePremiumApiBaseUrl,
  readPremiumFeedCursor,
  selectPremiumFeedRecordFields,
} from "../../apps/admin/app/features/whatsapp-agent-premium/premium-plugin-contracts";

test("platform bridge never accepts arbitrary paths, tenant or reviewer from forms", () => {
  const factory = new PremiumOperationRequestFactory("merchant", "staff:7");
  expect(() => factory.createRequest("https://attacker.example", {})).toThrow();
  expect(() =>
    factory.createRequest("approve_campaign", {
      campaign_id: "../other",
      digest: "a".repeat(64),
    }),
  ).toThrow();
  const approval = factory.createRequest("approve_campaign", {
    campaign_id: "safe",
    digest: "a".repeat(64),
    reviewer: "fake",
    tenant_id: "other",
  });
  expect(approval.body.reviewer).toBe("staff:7");
  expect(approval.path).toBe("campaigns/safe/approve");
  const draft = factory.createRequest("draft_campaign", {
    id: "draft",
    objective: "winback",
    template_name: "hello",
    language: "en",
    contact_ids: "a\nb",
    product_ids: "",
    parameters: "{}",
    scheduled_at: "2026-11-23T10:00:00Z",
    expires_at: "2026-11-24T10:00:00Z",
    max_cost_per_message: "1",
    currency: "INR",
    tenant_id: "other",
  });
  expect(draft.body.tenant_id).toBe("merchant");
  expect(draft.body.contact_ids).toEqual(["a", "b"]);
});
test("installation binding and URL validation fail closed", () => {
  expect(() =>
    requireConfiguredPremiumShop("other.myshopify.com", "client.myshopify.com"),
  ).toThrow();
  for (const url of [
    "http://service.example",
    "https://user:pass@service.example",
    "https://localhost",
    "https://127.0.0.1",
    "https://service.example/?redirect=1",
  ])
    expect(() => validatePremiumApiBaseUrl(url)).toThrow();
  expect(validatePremiumApiBaseUrl("https://premium.example/v1/")).toBe(
    "https://premium.example/v1",
  );
});
test("feed cursors and record fields exclude provider credentials and message text", () => {
  expect(readPremiumFeedCursor(null)).toEqual([0, 0]);
  expect(() => readPremiumFeedCursor("0:-1")).toThrow();
  expect(() => readPremiumFeedCursor("99:0")).toThrow();
  expect(
    selectPremiumFeedRecordFields("message", {
      id: "m",
      body: "private",
      payload: { token: "secret" },
      actor: "bot",
    }),
  ).toEqual({ id: "m", actor: "bot" });
});

import { TenantBoundPremiumApiClient } from "../../apps/admin/app/features/whatsapp-agent-premium/premium-api-connection.server";
import { PremiumConversationEvidencePageBuilder } from "../../apps/admin/app/features/whatsapp-agent-premium/premium-evidence-page-builder";

test("API client uses fixed tenant, role-specific tokens and refuses redirect or automatic replay", async () => {
  const requests: { url: string; init: RequestInit }[] = [];
  const connection = {
    baseUrl: "https://premium.example",
    tenantId: "merchant",
    shop: "client.myshopify.com",
    viewerToken: "v".repeat(40),
    operatorToken: "o".repeat(40),
    feedToken: "f".repeat(40),
  };
  const fetcher = (async (url: any, init: any) => {
    requests.push({ url: String(url), init });
    return Response.json({ status: "ok" });
  }) as typeof fetch;
  const client = new TenantBoundPremiumApiClient(connection, fetcher);
  await client.executeAllowedOperation(
    "reports",
    { tenant_id: "other" },
    "owner",
  );
  await client.executeAllowedOperation("pause", {}, "owner");
  expect(requests[0].url).toBe(
    "https://premium.example/tenants/merchant/reports",
  );
  expect(
    (requests[0].init.headers as Record<string, string>).Authorization,
  ).toBe("Bearer " + connection.viewerToken);
  expect(
    (requests[1].init.headers as Record<string, string>).Authorization,
  ).toBe("Bearer " + connection.operatorToken);
  expect(requests[0].init.redirect).toBe("error");
  let calls = 0;
  const failure = new TenantBoundPremiumApiClient(connection, (async () => {
    calls++;
    return new Response("secret-provider-detail", { status: 500 });
  }) as unknown as typeof fetch);
  await expect(
    failure.executeAllowedOperation("dispatch", {}, "owner"),
  ).rejects.toThrow("HTTP 500");
  expect(calls).toBe(1);
});

test("actual paginated feed mapper exports explicit identity but excludes message bodies", async () => {
  const rows: Record<string, unknown[]> = {
    conversation: [
      {
        id: "conversation:abc",
        parent: "",
        value: {
          id: "conversation:abc",
          account: "123:456",
          status: "human_active",
          phone: "919876543210",
          lastCustomerAt: 1769900000000,
          credentials: "MUST_NOT_EXPORT",
        },
      },
    ],
    consent: [
      {
        id: "consent:abc",
        parent: "conversation:abc",
        value: {
          account: "123:456",
          optedIn: true,
          evidence: "signed form",
          at: 1769900000000,
        },
      },
    ],
    message: [
      {
        id: "m1",
        parent: "conversation:abc",
        value: {
          id: "m1",
          actor: "customer",
          occurredAt: 1769900000000,
          status: "received",
          body: "MUST_NOT_EXPORT",
        },
      },
    ],
  };
  const conversations = {
    listRecords: async (kind: string) => rows[kind] ?? [],
  } as any;
  const links = {
    findRecordById: async () => ({ method: "account_code", customerId: "17" }),
  } as any;
  const builder = new PremiumConversationEvidencePageBuilder(
    conversations,
    links,
  );
  const pages = [];
  let cursor: string | null = null;
  do {
    const page = await builder.collectEvidencePage("client", "123:456", cursor);
    pages.push(page);
    cursor = page.next_cursor;
  } while (cursor !== null);
  expect(pages.length).toBe(7);
  expect(JSON.stringify(pages)).not.toContain("MUST_NOT_EXPORT");
  expect(pages[0].records[0].value.verified_customer_id).toBe("17");
  if (process.env.PREMIUM_TEST_FEED_OUTPUT)
    await Bun.write(
      process.env.PREMIUM_TEST_FEED_OUTPUT,
      JSON.stringify(pages),
    );
});

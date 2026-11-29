import { afterAll, expect, mock, test } from "bun:test";
import { Database } from "bun:sqlite";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const directory = mkdtempSync(join(tmpdir(), "agent-packages-"));
const file = join(directory, "test.sqlite");
process.env.DATABASE_URL = `file:${file}`;
const database = new Database(file);
const migrations = new URL("../../apps/admin/prisma/migrations/", import.meta.url);
for (const migration of readdirSync(migrations).sort()) {
  if (!migration.startsWith("20")) continue;
  const sql = readFileSync(new URL(`${migration}/migration.sql`, migrations), "utf8");
  for (const statement of sql.split(";")) if (statement.trim()) database.exec(statement);
}
database.close();

const shop = "packages.myshopify.com";
mock.module("../../apps/admin/app/shopify.server", () => ({
  default: {},
  authenticate: {
    admin: async () => ({
      session: {
        shop,
        isOnline: true,
        onlineAccessInfo: { associated_user: { account_owner: true, id: 1 } },
      },
      admin: { graphql: async () => new Response("{}") },
    }),
    webhook: async () => ({}),
    public: {},
    flow: {},
  },
  unauthenticated: { admin: async () => ({ admin: {} }) },
  apiVersion: "2026-10",
  login: async () => null,
  registerWebhooks: async () => null,
  sessionStorage: {},
  addDocumentResponseHeaders: () => {},
}));

// Starter + sample folders laid out like a client repo.
const contracts = new URL("../../contracts/agency/", import.meta.url);
const emailFixture = new URL("email/fixtures/northwind-b1-runtime.bundle.json", contracts).pathname;
const whatsappFixture = new URL("whatsapp/fixtures/northstar-demo.bundle.json", contracts).pathname;
const starterDir = join(directory, "agent-packages");
const samplesDir = join(directory, "contracts");
mkdirSync(join(starterDir, "email"), { recursive: true });
mkdirSync(join(starterDir, "whatsapp"), { recursive: true });
mkdirSync(join(samplesDir, "email/fixtures"), { recursive: true });
// Known gap: the vendored fixture's item image uses `| url | default: "..."` (agent rule RT-14), but the
// editor only accepts a bare `{{ x | url }}` as a URL attribute, so the client starter copy drops the default.
writeFileSync(
  join(starterDir, "email/client.bundle.json"),
  readFileSync(emailFixture, "utf8").replace(/\{\{ item\.image_url \| url \| default: \\"[^\\]*\\" \}\}/g, "{{ item.image_url | url }}"),
);
copyFileSync(whatsappFixture, join(starterDir, "whatsapp/client.bundle.json"));
copyFileSync(emailFixture, join(samplesDir, "email/fixtures/sample.bundle.json"));
writeFileSync(join(starterDir, "email/broken.bundle.json"), "{ not json");
writeFileSync(join(starterDir, "email/notes.txt"), "ignored");
symlinkSync(emailFixture, join(starterDir, "email/linked.bundle.json"));
process.env.AGENCY_AGENT_PACKAGES_DIR = starterDir;
process.env.AGENCY_CONTRACTS_DIR = samplesDir;

const { listStarterAgentPackages } = await import(
  "../../apps/admin/app/features/agency-setup/agent-starter-packages.server"
);
const { loader, action } = await import("../../apps/admin/app/routes/app.agent-packages");
const { default: db } = await import("../../apps/admin/app/db.server");
// /app/agent-packages is shared; its package kinds come from the one-time plugins (Vite discovers them in the app).
const { registerOptionalPluginLifecycleHooks } = await import("../../apps/admin/app/lib/optional-plugin-hooks.server");
const unregisterEmailKind = registerOptionalPluginLifecycleHooks({
  agentPackageKind: (await import("../../apps/admin/app/features/email-marketing/email-agent-package-kind.server")).emailAgentPackageKind,
});
const unregisterWhatsAppKind = registerOptionalPluginLifecycleHooks({
  agentPackageKind: (await import("../../apps/admin/app/features/whatsapp-support/whatsapp-agent-package-kind.server")).whatsAppAgentPackageKind,
});
const { EmailMarketingWorkspaceRepository } = await import(
  "../../apps/admin/app/features/email-marketing/email-editor-workspace-repository.server"
);
const { WhatsAppConversationRecordRepository } = await import(
  "../../apps/admin/app/features/whatsapp-engine/whatsapp-conversation-record-repository.server"
);

afterAll(async () => {
  unregisterEmailKind();
  unregisterWhatsAppKind();
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

const origin = "https://admin.example.test";
const post = (fields: Record<string, string>) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return new Request(`${origin}/app/agent-packages`, { method: "POST", headers: { origin }, body });
};
type Result = { ok: boolean; message: string; errors?: { path: string; message: string }[]; text?: string };
const run = async (fields: Record<string, string>) => {
  const response = (await action({ request: post(fields), params: {}, context: {} } as never)) as unknown as {
    data: Result;
    init?: { status?: number };
  };
  return response.data;
};
const load = async (query = "") =>
  (await loader({ request: new Request(`${origin}/app/agent-packages${query}`), params: {}, context: {} } as never)) as unknown;
const loaderData = async () => ((await load()) as { data: Record<string, any> }).data;

test("discovery lists starter and sample bundles and skips symlinks and unparseable files", () => {
  const packages = listStarterAgentPackages();
  expect(packages.map((p) => `${p.kind}:${p.source}:${p.file}`).sort()).toEqual([
    "email:sample:email/fixtures/sample.bundle.json",
    "email:starter:email/client.bundle.json",
    "whatsapp:starter:whatsapp/client.bundle.json",
  ]);
  const email = packages.find((p) => p.source === "starter" && p.kind === "email")!;
  expect(email.meta.tenant).toBe("northwind-b1-runtime");
  expect(email.meta.package_revision).toStartWith("sha256:");
  expect(email.id).toMatch(/^[a-f0-9]{24}$/);
  expect(listStarterAgentPackages().find((p) => p.file === email.file)!.id).toBe(email.id);
  expect(listStarterAgentPackages({ starterDir: null, samplesDir: null })).toEqual([]);
});

test("unknown starter ids and client paths are refused", async () => {
  const unknown = await run({ intent: "import-starter", id: "0".repeat(24) });
  expect(unknown.ok).toBe(false);
  const path = await run({ intent: "import-starter", id: "email/client.bundle.json" });
  expect(path.ok).toBe(false);
});

test("email starter import lands as a draft and never publishes", async () => {
  const before = await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace();
  const id = listStarterAgentPackages().find((p) => p.kind === "email" && p.source === "starter")!.id;
  const result = await run({ intent: "import-starter", id, replace: "yes" });
  expect(result).toMatchObject({ ok: true });
  const after = await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace();
  expect(after.version).toBe(before.version + 1);
  expect(after.document.flows.length).toBeGreaterThan(0);
  expect(await db.emailAutomationPackage.findUnique({ where: { shop } })).toBeNull();
  // A second import without the replace confirmation preserves the draft.
  const refused = await run({ intent: "import-starter", id });
  expect(refused.ok).toBe(false);
  expect((await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace()).version).toBe(after.version);
});

test("WhatsApp starter import lands as the draft only", async () => {
  const id = listStarterAgentPackages().find((p) => p.kind === "whatsapp")!.id;
  expect(await run({ intent: "import-starter", id })).toMatchObject({ ok: true });
  const store = new WhatsAppConversationRecordRepository(shop);
  expect(await store.findRecordById("draft")).not.toBeNull();
  expect(await store.findRecordById("published")).toBeNull();
});

test("raw email JSON save creates a new draft version and refuses stale versions", async () => {
  const state = await loaderData();
  const document = JSON.parse(state.email.text);
  document.flows[0].name = "Edited as JSON";
  const saved = await run({ intent: "save-raw-email", version: String(state.email.version), json: JSON.stringify(document) });
  expect(saved).toMatchObject({ ok: true });
  const workspace = await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace();
  expect(workspace.version).toBe(state.email.version + 1);
  expect(workspace.document.flows[0].name).toBe("Edited as JSON");
  const stale = await run({ intent: "save-raw-email", version: String(state.email.version), json: JSON.stringify(document) });
  expect(stale.ok).toBe(false);
  expect(stale.message).toContain("changed in another tab");
});

test("invalid JSON reports line and column and keeps the text", async () => {
  const state = await loaderData();
  const text = '{\n  "schema": "agency-email-editor/v1",\n  "flows": [,]\n}';
  const result = await run({ intent: "save-raw-email", version: String(state.email.version), json: text });
  expect(result.ok).toBe(false);
  expect(result.errors?.[0].path).toBe("line 3:column 13");
  expect(result.text).toBe(text);
  const whatsapp = await run({ intent: "save-raw-whatsapp", etag: "", json: "[1 2]" });
  expect(whatsapp.errors?.[0].path).toBe("line 1:column 4");
});

test("an invalid email draft reports a document path", async () => {
  const state = await loaderData();
  const document = JSON.parse(state.email.text);
  document.flows[0].steps[0] = { id: document.flows[0].steps[0].id, type: "wait", seconds: 0 };
  const result = await run({ intent: "save-raw-email", version: String(state.email.version), json: JSON.stringify(document) });
  expect(result.ok).toBe(false);
  expect(result.errors?.[0].path).toBe("flows[0]");
  const templateId = Object.keys(document.templates)[0];
  const badTemplate = JSON.parse(state.email.text);
  badTemplate.templates[templateId].mode = "bogus";
  badTemplate.templates[templateId].html = 42;
  const templateResult = await run({ intent: "save-raw-email", version: String(state.email.version), json: JSON.stringify(badTemplate) });
  expect(templateResult.ok).toBe(false);
  expect(templateResult.errors?.map((e) => e.path)).toContain(`templates.${templateId}`);
  expect((await new EmailMarketingWorkspaceRepository(shop).loadEmailEditorWorkspace()).version).toBe(state.email.version);
});

test("an invalid WhatsApp draft points at the node", async () => {
  const state = await loaderData();
  const bundle = JSON.parse(state.whatsapp.text);
  bundle.graph.nodes[1].type = "teleport";
  const result = await run({ intent: "save-raw-whatsapp", etag: state.whatsapp.etag, json: JSON.stringify(bundle) });
  expect(result.ok).toBe(false);
  expect(result.errors?.[0].path).toBe("graph.nodes[1]");
});

test("downloads return private JSON attachments", async () => {
  for (const kind of ["email-draft", "email-bundle", "whatsapp-draft"]) {
    const response = (await load(`?download=${kind}`)) as Response;
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Content-Disposition")).toContain("attachment");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(typeof (await response.json())).toBe("object");
  }
  const bundle = (await (await load("?download=email-bundle") as Response).json()) as { schema: string };
  expect(bundle.schema).toBe("agency-email-bundle/v1");
});

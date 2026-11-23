/** Loopback-only development console with isolated storage and real plugin controllers. */
import { mock } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const repository = fileURLToPath(new URL("../../", import.meta.url));
const localDirectory = join(repository, ".local/dashboard-preview");
if (process.env.NODE_ENV === "production")
  throw Error("The local plugin console cannot run in production");
mkdirSync(localDirectory, { recursive: true });
const port = Number(process.env.PLUGIN_LAB_PORT || 5295);
const origin = `http://127.0.0.1:${port}`;
const shop = "dashboard-preview.myshopify.com";
// This separate process never loads or uses a client's provider credentials.
Object.assign(process.env, {
  DATABASE_URL: `file:${join(localDirectory, "preview.sqlite")}`,
  SHOPIFY_APP_URL: origin,
  EMAIL_AUTOMATION_SHOP: shop,
  WHATSAPP_SHOP: shop,
  EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON: "{}",
  PINTEREST_AGENT_CONNECTIONS_JSON: "{}",
  WHATSAPP_PREMIUM_API_URL: "",
  RESEND_API_KEY: "",
  EMAIL_AUTOMATION_WEBHOOK_SECRET: "",
});
new Database(join(localDirectory, "preview.sqlite"), { create: true }).close();
const migration = Bun.spawnSync(
  [
    "node",
    join(repository, "apps/admin/node_modules/prisma/build/index.js"),
    "migrate",
    "deploy",
    "--schema",
    join(repository, "apps/admin/prisma/schema.prisma"),
  ],
  { cwd: repository, env: process.env },
);
if (migration.exitCode !== 0)
  throw Error(migration.stderr.toString() + migration.stdout.toString());
const admin = {
  graphql: async () =>
    Response.json({
      data: {
        shop: { currencyCode: "INR" },
        products: {
          nodes: [
            {
              id: "gid://shopify/Product/1",
              title: "Local sample chair (fictional)",
              productType: "Furniture",
              onlineStoreUrl: "https://example.invalid/products/sample-chair",
              featuredImage: {
                url: `${origin}/local-sample-chair.svg`,
                width: 600,
                height: 900,
              },
              variants: {
                nodes: [
                  {
                    id: "gid://shopify/ProductVariant/1",
                    title: "Sample",
                    price: "1000.00",
                    inventoryQuantity: null,
                    image: null,
                  },
                ],
                pageInfo: { hasNextPage: false },
              },
            },
          ],
          pageInfo: { hasNextPage: false },
        },
      },
    }),
};
mock.module("../../apps/admin/app/shopify.server", () => ({
  authenticate: {
    admin: async () => ({
      admin,
      session: {
        shop,
        isOnline: true,
        scope: "read_products,read_customers,read_orders",
        onlineAccessInfo: { associated_user: { account_owner: true, id: 1 } },
      },
    }),
  },
  unauthenticated: { admin: async () => ({ admin }) },
}));
// Prevent accidental provider calls from all real server controllers in this preview process.
globalThis.fetch = (async () => {
  throw Error(
    "External services are unavailable in the local plugin console. Configure the real app separately.",
  );
}) as typeof fetch;
const { default: db } = await import("../../apps/admin/app/db.server");
const { EmailMarketingWorkspaceRepository } =
  await import("../../apps/admin/app/features/email-marketing/email-editor-workspace-repository.server");
const workspace = new EmailMarketingWorkspaceRepository(shop);
const initial = await workspace.loadEmailEditorWorkspace();
if (initial.version === 0 && !initial.document.flows.length) {
  const { createEmailEditorDraftFromAgentPackage } =
    await import("../../apps/admin/app/features/email-marketing/email-template-and-sequence-draft-model");
  const { loadPreviewEmailPackage } = await import("./synthetic-email-package");
  const preview = createEmailEditorDraftFromAgentPackage(
    loadPreviewEmailPackage(),
  );
  preview.delivery.storeName = "Northstar Demo";
  await workspace.saveEmailEditorDraft(0, preview);
}
const { WhatsAppConversationRecordRepository } =
  await import("../../apps/admin/app/features/whatsapp-support/whatsapp-conversation-record-repository.server");
const whatsAppStore = new WhatsAppConversationRecordRepository(shop);
if (!(await whatsAppStore.findRecordById("draft"))) {
  const { saveWhatsAppWorkflowDraft } =
    await import("../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server");
  await saveWhatsAppWorkflowDraft(
    whatsAppStore,
    JSON.parse(
      readFileSync(
        join(repository, "tests/whatsapp-automation/fixture.json"),
        "utf8",
      ),
    ),
    "",
  );
}
const paths = [
  "plugins",
  "email-editor",
  "email-automation",
  "whatsapp",
  "marketing",
  "pinterest-agent",
  "pinterest-agent-premium",
  "email-agent-premium",
  "whatsapp-premium",
];
const routes = new Map();
for (const path of paths)
  routes.set(
    `/app/${path}`,
    await import(`../../apps/admin/app/routes/app.${path}.tsx`),
  );
routes.set("/app", await import("../../apps/admin/app/routes/app._index.tsx"));
routes.set("/workspace", await import("../../apps/admin/app/routes/app.tsx"));
const built = await Bun.build({
  entrypoints: [join(repository, "scripts/dashboard-preview/client.tsx")],
  target: "browser",
  format: "esm",
  minify: true,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [
    {
      name: "admin-react",
      setup(build) {
        build.onResolve(
          { filter: /^(react|react-dom|react-router)(\/.*)?$/ },
          ({ path }) => ({
            path: Bun.resolveSync(path, join(repository, "apps/admin")),
          }),
        );
      },
    },
  ],
});
if (!built.success)
  throw new AggregateError(built.logs, "Local console browser build failed");
const js = await built.outputs[0].text();
const styles =
  `.preview-notice{background:#e5eddf;padding:5px 14px;text-align:center;font:10px system-ui;color:#42613d}body{margin:0}` +
  (
    await Promise.all(
      built.outputs
        .filter((output) => output.path.endsWith(".css"))
        .map((output) => output.text()),
    )
  ).join("\n");
function responseFor(value: any) {
  if (value instanceof Response) return value;
  return Response.json(value?.data ?? value, {
    status: value?.init?.status || 200,
    headers: { "Cache-Control": "no-store" },
  });
}
const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.origin !== origin)
      return new Response("Loopback host required", { status: 403 });
    if (request.method !== "GET" && request.headers.get("origin") !== origin)
      return new Response("Same-origin request required", { status: 403 });
    if (url.pathname === "/local-sample-chair.svg")
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#e7ebe5"/><text x="300" y="440" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#344c3d">Fictional catalog sample</text><text x="300" y="480" text-anchor="middle" font-family="sans-serif" font-size="18">No client product photo</text></svg>',
        { headers: { "content-type": "image/svg+xml" } },
      );
    if (url.pathname === "/health")
      return Response.json({
        mode: "local-preview",
        database: "isolated",
        externalDelivery: false,
        pages: paths,
      });
    if (url.pathname === "/plugin-app.js")
      return new Response(js, {
        headers: { "content-type": "text/javascript" },
      });
    if (url.pathname === "/plugin-styles.css")
      return new Response(styles, { headers: { "content-type": "text/css" } });
    if (url.pathname === "/")
      return Response.redirect(new URL("/app/email-editor", origin), 302);
    const path =
      url.pathname === "/_data"
        ? url.searchParams.get("path") || ""
        : url.pathname + url.search;
    const target = new URL(path, origin);
    const route = target.origin === origin && routes.get(target.pathname);
    if (!route) return new Response("Not found", { status: 404 });
    if (url.pathname === "/_data" || request.method === "POST") {
      try {
        const forwarded = new Request(target, {
          method: request.method,
          headers: request.headers,
          ...(request.method === "POST"
            ? { body: await request.arrayBuffer() }
            : {}),
        });
        return responseFor(
          await route[request.method === "POST" ? "action" : "loader"]({
            request: forwarded,
            params: {},
            context: {},
          }),
        );
      } catch (error) {
        if (error instanceof Response)
          return Response.json(
            { error: await error.text() },
            { status: error.status },
          );
        console.error(error);
        return Response.json(
          { error: "Local plugin request failed; inspect the console" },
          { status: 500 },
        );
      }
    }
    return new Response(
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Starter Shifter · Dashboard preview</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap"><link rel="stylesheet" href="/plugin-styles.css"></head><body><div class="preview-notice">Boilerplate preview · fictional data · external delivery disabled</div><main id="plugin-root"></main><script type="module" src="/plugin-app.js"></script></body></html>`,
      {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
        },
      },
    );
  },
});
console.log(
  `Shopify boilerplate local plugin console: ${server.url}\nSaved previews: .local/dashboard-preview/preview.sqlite\nExternal sending and posting: disabled`,
);

import { shopifyServerMock } from "../support/shopify-server-mock";
/** Loopback-only synthetic UI fixture. Real route handlers, Prisma storage and Python APIs. */
import { mock } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import React from "../../apps/admin/node_modules/react";
import { renderToString } from "../../apps/admin/node_modules/react-dom/server";
import {
  createStaticHandler,
  createStaticRouter,
  StaticRouterProvider,
} from "../../apps/admin/node_modules/react-router";
const folder = mkdtempSync(join(tmpdir(), "pinterest-plugin-ui-"));
process.env.DATABASE_URL = `file:${join(folder, "fixture.sqlite")}`;
Object.assign(process.env, {
  NODE_ENV: "test",
  PINTEREST_AGENT_ALLOW_LOCAL_HTTP: "true",
  FIXTURE_L_VIEW: "launch-view-" + "v".repeat(40),
  FIXTURE_L_OPER: "launch-oper-" + "o".repeat(40),
  FIXTURE_L_FEED: "launch-feed-" + "f".repeat(40),
  FIXTURE_L_WORK: "launch-work-" + "w".repeat(40),
  FIXTURE_P_VIEW: "premium-view-" + "a".repeat(40),
  FIXTURE_P_OPER: "premium-oper-" + "b".repeat(40),
  FIXTURE_P_FEED: "premium-feed-" + "c".repeat(40),
  FIXTURE_P_WORK: "premium-work-" + "d".repeat(40),
  PINTEREST_AGENT_CONNECTIONS_JSON: JSON.stringify({
    "fixture.myshopify.com": {
      launch: {
        tenant_id: "fixture-store",
        base_url: "http://127.0.0.1:8953",
        viewer_token_env: "FIXTURE_L_VIEW",
        operator_token_env: "FIXTURE_L_OPER",
        feed_token_env: "FIXTURE_L_FEED",
        worker_token_env: "FIXTURE_L_WORK",
      },
      premium: {
        tenant_id: "fixture-store",
        base_url: "http://127.0.0.1:8954",
        viewer_token_env: "FIXTURE_P_VIEW",
        operator_token_env: "FIXTURE_P_OPER",
        feed_token_env: "FIXTURE_P_FEED",
        worker_token_env: "FIXTURE_P_WORK",
      },
    },
  }),
});
const product = {
  id: "gid://shopify/Product/10",
  title: "Oak table",
  productType: "Furniture",
  onlineStoreUrl: "https://store.example/products/table",
  featuredImage: {
    url: "https://cdn.example/table.jpg",
    width: 1000,
    height: 1500,
  },
  variants: {
    nodes: [
      {
        id: "gid://shopify/ProductVariant/11",
        title: "Default Title",
        price: "20.00",
        inventoryQuantity: 12,
        image: null,
      },
    ],
    pageInfo: { hasNextPage: false },
  },
};
const admin = {
  graphql: async () =>
    Response.json({
      data: {
        shop: { currencyCode: "USD" },
        products: { nodes: [product], pageInfo: { hasNextPage: false } },
      },
    }),
};
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  authenticate: {
    admin: async () => ({
      admin,
      session: {
        shop: "fixture.myshopify.com",
        isOnline: true,
        onlineAccessInfo: { associated_user: { account_owner: true, id: 123 } },
      },
    }),
  },
  unauthenticated: { admin: async () => ({ admin }) },
}));
const { default: db } = await import("../../apps/admin/app/db.server");
for (const migration of [
  "20261121000000_email_automation",
  "20261121010000_email_automation_runtime",
  "20261122000000_email_editor",
  "20261122020000_marketing_analytics",
]) {
  for (const sql of readFileSync(
    new URL(
      `../../apps/admin/prisma/migrations/${migration}/migration.sql`,
      import.meta.url,
    ),
    "utf8",
  )
    .split(";")
    .filter((value) => value.trim()))
    await db.$executeRawUnsafe(sql);
}
const { PinterestWorkspaceRepository } = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-workspace-repository.server"
);
const workspace = new PinterestWorkspaceRepository("fixture.myshopify.com");
await workspace.saveSettings("launch", {
  enabled: true,
  automaticReviews: false,
});
await workspace.saveSettings("premium", {
  enabled: true,
  automaticReviews: false,
});
await workspace.saveEvidence({
  product_evidence: {
    shopify_11: {
      image_rights_verified: true,
      landing_page_verified_at: new Date().toISOString(),
    },
  },
  board_ids_by_category: { Furniture: "1001" },
  keywords: [
    {
      keyword: "small room ideas",
      category: "Furniture",
      source: "synthetic fixture research",
      relative_interest: 60,
    },
  ],
  setup_evidence: {},
});
const { createPinterestDashboardHandlers } = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-dashboard-request-handlers.server"
);
const { loadPinterestSnapshotFeed } = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-store-catalog-feed.server"
);
const { default: Dashboard } = await import(
  "../../apps/admin/app/features/pinterest-engine/PinterestAgentDashboardPage"
);
// Discover each installed plugin's own catalog (features/*/pinterest-<profile>-operations.json) instead of
// importing tier folders: a client scaffolded for one tier lacks the other plugin.
const { pinterestWorkspaceHref } = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-client-profile"
);
const featuresRoot = new URL("../../apps/admin/app/features/", import.meta.url).pathname;
const profiles: { id: "launch" | "premium"; path: string; operations: any[] }[] = [];
for (const file of new Bun.Glob("*/pinterest-*-operations.json").scanSync(featuresRoot)) {
  const id = file.match(/pinterest-(launch|premium)-operations\.json$/)?.[1] as "launch" | "premium" | undefined;
  if (!id) continue;
  profiles.push({ id, path: pinterestWorkspaceHref(id), operations: JSON.parse(readFileSync(join(featuresRoot, file), "utf8")) });
}
const routes = profiles.map((profile) => ({
    id: profile.id,
    path: profile.path,
    ...createPinterestDashboardHandlers(profile.id, profile.operations),
    Component: Dashboard,
  }));
const handler = createStaticHandler(routes);
Bun.serve({
  hostname: "127.0.0.1",
  port: 8952,
  fetch: async (request) => {
    if (new URL(request.url).pathname === "/api/pinterest-agent/snapshot")
      return loadPinterestSnapshotFeed({ request });
    const context = await handler.query(request);
    if (context instanceof Response) return context;
    const router = createStaticRouter(handler.dataRoutes, context);
    const body = renderToString(
      React.createElement(StaticRouterProvider, {
        router,
        context,
        hydrate: false,
      }),
    );
    return new Response(
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pinterest plugin · synthetic integration</title><style>body{margin:0;background:#f7f7f5;color:#252827;font:15px system-ui}header{background:#193e33;color:white;padding:18px 28px}main{max-width:1050px;margin:24px auto;padding:0 20px}s-page,s-section{display:block}s-page:before{content:attr(heading);font-size:30px;font-weight:700}s-section{background:white;border:1px solid #dce2df;border-radius:10px;padding:24px;margin:20px 0}s-section:before{content:attr(heading);font-size:20px;font-weight:650;display:block}button{padding:9px 14px;background:#086e51;color:white;border:0;border-radius:6px;cursor:pointer}input,select,textarea{padding:8px;border:1px solid #a8b6ae;border-radius:5px;max-width:100%;box-sizing:border-box}label{line-height:2}dt{text-transform:capitalize}dd{margin-bottom:10px}details{padding:8px}img{max-width:100%}</style></head><body><header>Shopify Pinterest integrations · Synthetic store · Real Python agents · Dry run only</header><main>${body}</main></body></html>`,
      {
        status: context.statusCode,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  },
});
console.log(
  `Synthetic Pinterest UI fixture listening at ${routes.map((route) => `http://127.0.0.1:8952${route.path}`).join(", ")}`,
);

import { shopifyServerMock } from "../support/shopify-server-mock";
/** Local-only synthetic browser proof using the real route/controller and Python API. */
import { mock } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import React from "../../apps/admin/node_modules/react";
import { renderToString } from "../../apps/admin/node_modules/react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "../../apps/admin/node_modules/react-router";

const folder = mkdtempSync(join(tmpdir(), "premium-ui-sql-"));
process.env.DATABASE_URL = `file:${join(folder, "fixture.sqlite")}`;
Object.assign(process.env, {
  NODE_ENV: "test", EMAIL_AGENT_PREMIUM_ALLOW_LOCAL_HTTP: "true",
  FIXTURE_PREMIUM_OPERATOR: "fixture-one-operator-token", FIXTURE_PREMIUM_VIEWER: "fixture-one-viewer-token",
  FIXTURE_PREMIUM_SOURCE: "fixture-one-source-token-32-bytes-min", FIXTURE_PREMIUM_WORKER: "fixture-one-worker-token-32-bytes-min",
  EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON: JSON.stringify({"one.myshopify.com":{
    tenant_id:"one",base_url:process.env.PREMIUM_FIXTURE_API || "http://127.0.0.1:8940",
    api_token_env:"FIXTURE_PREMIUM_OPERATOR",read_token_env:"FIXTURE_PREMIUM_VIEWER",
    snapshot_token_env:"FIXTURE_PREMIUM_SOURCE",worker_token_env:"FIXTURE_PREMIUM_WORKER",
    ledger_complete:true,tracking_state:"enabled"}}),
});
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({authenticate:{admin:async()=>({session:{
  shop:"one.myshopify.com",isOnline:true,onlineAccessInfo:{associated_user:{account_owner:true,id:123}}
}})}}));
const {default:db} = await import("../../apps/admin/app/db.server");
for (const migration of ["20261121000000_email_automation","20261121010000_email_automation_runtime","20261122000000_email_editor","20261122020000_marketing_analytics"]) {
  for (const sql of readFileSync(new URL(`../../apps/admin/prisma/migrations/${migration}/migration.sql`,import.meta.url),"utf8").split(";").filter(value=>value.trim())) await db.$executeRawUnsafe(sql);
}
const handlers = await import("../../apps/admin/app/features/email-agent-premium/premium-dashboard-request-handlers.server");
const {default:Dashboard} = await import("../../apps/admin/app/features/email-agent-premium/EmailAgentPremiumDashboardPage");
const routes = [{id:"premium",path:"/app/email-agent-premium",loader:handlers.loader,action:handlers.action,Component:Dashboard}];
const handler = createStaticHandler(routes);
Bun.serve({hostname:"127.0.0.1",port:Number(process.env.PREMIUM_FIXTURE_PORT || 8932),fetch:async(request)=>{
  if (new URL(request.url).pathname === "/") return Response.redirect(new URL("/app/email-agent-premium",request.url),302);
  try {
    const context = await handler.query(request);
    if (context instanceof Response) return context;
    const router = createStaticRouter(handler.dataRoutes,context);
    const body = renderToString(React.createElement(StaticRouterProvider,{router,context,hydrate:false}));
    return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shopify Premium · synthetic integration</title><style>body{margin:0;background:#f7f8fa;color:#202223;font:15px system-ui}header{background:#172b25;color:white;padding:18px 28px}main{max-width:1120px;margin:24px auto;padding:0 20px}s-page,s-section{display:block}s-section{background:white;border:1px solid #dce2df;border-radius:12px;padding:22px;margin:18px 0}s-section:before{content:attr(heading);font-size:20px;font-weight:650;display:block;margin-bottom:16px}button,input,select,textarea{font:inherit}button{padding:9px 14px;background:#086e51;color:white;border:0;border-radius:6px;cursor:pointer}input,select,textarea{padding:8px;border:1px solid #a8b6ae;border-radius:5px;max-width:100%;box-sizing:border-box}label{line-height:2}table{width:100%;border-collapse:collapse}th,td{padding:10px;text-align:left;border-bottom:1px solid #dde3e0}pre{overflow:auto}a{color:#086e51}details{margin:16px 0}iframe{max-width:100%}</style></head><body><header>Shopify admin integration · Synthetic data · Real premium API · Dry-run only</header><main>${body}</main></body></html>`,{status:context.statusCode,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
  } catch {return new Response("Synthetic fixture error",{status:500});}
}});
console.log("Synthetic Shopify premium fixture listening on loopback");

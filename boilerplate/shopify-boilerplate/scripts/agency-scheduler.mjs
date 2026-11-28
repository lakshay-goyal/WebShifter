#!/usr/bin/env node
/**
 * Agency scheduler: calls the admin app's bearer-protected worker endpoints for one shop.
 *
 * Env:
 *   AGENCY_APP_URL            https origin of the admin app (http allowed only for localhost
 *                             when AGENCY_SCHEDULER_ALLOW_HTTP=true)
 *   AGENCY_SHOP               the shop domain, e.g. client.myshopify.com
 *   AGENCY_SCHEDULER_SECRET   the scheduler bearer secret shown once in /app/setup (32+ chars)
 *
 * Usage:
 *   node scripts/agency-scheduler.mjs <job...>   run jobs once (exit 1 if any call is not 2xx)
 *   node scripts/agency-scheduler.mjs --loop     run the built-in schedule forever
 *   add --dry-run to print the requests (secret masked) without sending
 *
 * Jobs: email (every minute), whatsapp (every minute), pinterest (every 15 minutes),
 *       derive (daily 03:10 UTC), rollup (daily 02:30 UTC).
 */
import { fileURLToPath } from "node:url";

export const SCHEDULER_JOBS = {
  email: { path: "/api/email-automation/worker", mode: "" },
  whatsapp: { path: "/api/whatsapp-worker", mode: "" },
  derive: { path: "/api/email-automation/worker", mode: "derive" },
  pinterest: { path: "/api/agents/worker", mode: "pinterest-events" },
  rollup: { path: "/api/agents/worker", mode: "rollup" },
};

/** Loop schedule: interval jobs (minutes) and daily jobs (UTC HH:MM). */
export const SCHEDULER_LOOP = {
  every: { email: 1, whatsapp: 1, pinterest: 15 },
  daily: { rollup: "02:30", derive: "03:10" },
};

const SHOP = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Validate the environment and build the POST requests for `jobs`. Pure: no I/O. */
export function buildSchedulerRequests(env, jobs) {
  const raw = String(env.AGENCY_APP_URL || "").trim();
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("AGENCY_APP_URL must be an absolute URL");
  }
  const allowHttp =
    env.AGENCY_SCHEDULER_ALLOW_HTTP === "true" && LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && allowHttp))
    throw new Error(
      "AGENCY_APP_URL must use https (http only for localhost with AGENCY_SCHEDULER_ALLOW_HTTP=true)",
    );
  if (url.username || url.password || url.search || url.hash)
    throw new Error("AGENCY_APP_URL must be a plain origin without credentials or query");
  const shop = String(env.AGENCY_SHOP || "").trim();
  if (!SHOP.test(shop)) throw new Error("AGENCY_SHOP must look like client.myshopify.com");
  const secret = String(env.AGENCY_SCHEDULER_SECRET || "");
  if (secret.length < 32 || /[\s]/.test(secret))
    throw new Error("AGENCY_SCHEDULER_SECRET must be at least 32 characters without spaces");
  if (!Array.isArray(jobs) || !jobs.length) throw new Error("Choose at least one job");
  const base = url.origin + url.pathname.replace(/\/+$/, "");
  return jobs.map((job) => {
    const spec = SCHEDULER_JOBS[job];
    if (!spec)
      throw new Error(`Unknown job "${job}". Jobs: ${Object.keys(SCHEDULER_JOBS).join(", ")}`);
    const query = new URLSearchParams({ shop });
    if (spec.mode) query.set("mode", spec.mode);
    return {
      job,
      method: "POST",
      url: `${base}${spec.path}?${query}`,
      headers: { Authorization: `Bearer ${secret}` },
    };
  });
}

/** Printable copy of a request with the bearer secret masked. */
export function maskSchedulerRequest(request) {
  const token = request.headers.Authorization.replace(/^Bearer /, "");
  return {
    ...request,
    headers: { Authorization: `Bearer ${"*".repeat(8)}${token.slice(-4)}` },
  };
}

async function send(request, fetchImpl = fetch) {
  const started = Date.now();
  try {
    const response = await fetchImpl(request.url, {
      method: request.method,
      headers: request.headers,
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await response.text().catch(() => "")).slice(0, 500);
    const line = { job: request.job, status: response.status, ms: Date.now() - started, body };
    console.log(JSON.stringify(line));
    return response.ok;
  } catch (error) {
    console.log(
      JSON.stringify({ job: request.job, status: 0, ms: Date.now() - started, error: String(error?.message || error) }),
    );
    return false;
  }
}

async function runOnce(env, jobs, dryRun) {
  const requests = buildSchedulerRequests(env, jobs);
  if (dryRun) {
    for (const request of requests) console.log(JSON.stringify({ dryRun: true, ...maskSchedulerRequest(request) }));
    return true;
  }
  let ok = true;
  for (const request of requests) ok = (await send(request)) && ok;
  return ok;
}

async function loop(env, dryRun) {
  // Validate everything once before starting.
  buildSchedulerRequests(env, Object.keys(SCHEDULER_JOBS));
  const running = new Set();
  const lastDaily = {};
  const fire = (job) => {
    if (running.has(job)) return; // never overlap the same job
    running.add(job);
    runOnce(env, [job], dryRun)
      .catch((error) => console.log(JSON.stringify({ job, status: 0, error: String(error?.message || error) })))
      .finally(() => running.delete(job));
  };
  const tick = () => {
    const now = new Date();
    const minute = Math.floor(now.getTime() / 60_000);
    for (const [job, every] of Object.entries(SCHEDULER_LOOP.every)) if (minute % every === 0) fire(job);
    const hhmm = now.toISOString().slice(11, 16);
    const day = now.toISOString().slice(0, 10);
    for (const [job, at] of Object.entries(SCHEDULER_LOOP.daily))
      if (hhmm >= at && lastDaily[job] !== day) {
        lastDaily[job] = day;
        fire(job);
      }
  };
  // Daily jobs whose time already passed today run on the next day, not at start-up.
  const today = new Date().toISOString().slice(0, 10);
  const nowHhmm = new Date().toISOString().slice(11, 16);
  for (const [job, at] of Object.entries(SCHEDULER_LOOP.daily)) if (nowHhmm >= at) lastDaily[job] = today;
  tick();
  setTimeout(function next() {
    tick();
    setTimeout(next, 60_000 - (Date.now() % 60_000));
  }, 60_000 - (Date.now() % 60_000));
  await new Promise(() => {});
}

async function main(argv) {
  const dryRun = argv.includes("--dry-run");
  const args = argv.filter((a) => a !== "--dry-run");
  if (!args.length || args.includes("--help") || args.includes("-h")) {
    console.log(
      "Usage: node scripts/agency-scheduler.mjs <email|whatsapp|derive|pinterest|rollup...> [--dry-run]\n" +
        "       node scripts/agency-scheduler.mjs --loop [--dry-run]",
    );
    return args.length ? 0 : 2;
  }
  if (args.includes("--loop")) {
    await loop(process.env, dryRun);
    return 0;
  }
  return (await runOnce(process.env, args, dryRun)) ? 0 : 1;
}

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(`agency-scheduler: ${error.message}`);
      process.exit(2);
    },
  );
}

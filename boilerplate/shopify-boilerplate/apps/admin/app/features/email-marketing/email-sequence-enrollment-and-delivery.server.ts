/** Enroll verified customer events and process durable email delivery jobs with consent and retry checks. */
import { EmailMessageHistoryLedger } from "../marketing-history/email-message-history-ledger.server";
import { requireCompleteEmailSenderSettings } from "./email-sender-and-delivery-settings";
import { createHash } from "node:crypto";
import db from "../../db.server";
import { unauthenticated } from "../../shopify.server";
import {
  parseEmailSequenceDelayInMilliseconds,
  parseEmailRecoveryInactivityInMilliseconds,
  isSafeEmailTemplateVariablePath,
  validateEmailAutomationRuntimePackage,
  renderEmailTemplateWithCustomerValues,
  type EmailAutomationRuntimePackage,
} from "./email-workflow-package-validation";
import {
  EMAIL_LOOP_ITEM_FIELDS,
  tagStoreLinks,
  type EmailRuntimeValues,
} from "./email-runtime-template-renderer";
import {
  EMAIL_MAX_LATENESS_MS,
  EMAIL_PROCESSING_LEASE_MS,
  EMAIL_TRIGGER_PROFILES,
} from "./email-runtime-profile";
import {
  nextEmailSendTimeOutsideQuietHours,
  nextEmailSendTimeUnderGlobalCap,
  getEmailDeliveryCredentials,
  loadStoredEmailRuntimeSettings,
  resolveEmailRuntimeSettings,
} from "./email-runtime-settings.server";
import {
  recordAgentEvent,
  recordAgentEvents,
  type AgentEventInput,
} from "../agent-telemetry/agent-telemetry.server";

export const READ_MARKETING_CUSTOMER_ELIGIBILITY_QUERY = `#graphql
query AutomationCustomer($id: ID!, $recovery: Boolean!) {
  customer(id: $id) {
    id firstName
    defaultEmailAddress { emailAddress marketingState marketingUnsubscribeUrl }
    lastOrder @include(if: $recovery) { createdAt }
  }
}`;
type Customer = {
  id: string;
  firstName?: string;
  defaultEmailAddress?: {
    emailAddress: string;
    marketingState: string;
    marketingUnsubscribeUrl: string;
  };
  lastOrder?: { createdAt: string } | null;
};
export type EmailEventLineItem = Record<string, string>;
export type AuthenticatedEmailAutomationEvent = {
  shop: string;
  customerId: string;
  event: string;
  subject: string;
  timestamp: number;
  values?: Record<string, string | EmailEventLineItem[]>;
};
/** Events a signed storefront bridge may send. Server sources (webhooks, daily scans) use the trusted entry point. */
export const STOREFRONT_EMAIL_EVENTS = [
  "customer.login",
  "customer.created",
  "customer.subscribed",
  "cart.updated",
  "checkout.started",
  "order.placed",
  "product.viewed",
];
/** Events accepted from trusted server sources (webhooks and derivation scans). */
export const SERVER_EMAIL_EVENTS = [
  ...STOREFRONT_EMAIL_EVENTS,
  "fulfillment.shipped",
  "customer.inactive",
  "customer.unengaged",
  "customer.birthday",
  "inventory.back_in_stock",
];
/** Source activity events whose workflows start after the inactivity interval. */
const DERIVED_FROM: Record<string, string> = {
  "cart.updated": "cart.abandoned",
  "checkout.started": "checkout.abandoned",
  "product.viewed": "product.viewed",
};
const ACTIVITY_EVENTS = ["cart.updated", "checkout.started", "order.placed"];
const CUSTOMER_GID = /^gid:\/\/shopify\/Customer\/\d+$/;
const MAX_LINE_ITEMS = 50;

function isEmailEventLineItemList(value: unknown): value is EmailEventLineItem[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_LINE_ITEMS &&
    value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        Object.entries(item).every(
          ([key, v]) =>
            EMAIL_LOOP_ITEM_FIELDS.includes(key) &&
            typeof v === "string" &&
            v.length <= 2000,
        ),
    )
  );
}
function hasValidEmailEventValues(
  values: unknown,
  scope: string,
  maxKeys: number,
): boolean {
  return (
    !!values &&
    typeof values === "object" &&
    !Array.isArray(values) &&
    Object.keys(values).length <= maxKeys &&
    Object.entries(values).every(
      ([key, value]) =>
        isSafeEmailTemplateVariablePath(key) &&
        key.startsWith(`${scope}.`) &&
        (key === `${scope}.line_items`
          ? isEmailEventLineItemList(value)
          : typeof value === "string" && value.length <= 2000),
    )
  );
}
/** Shape check for any event; `fresh` additionally requires a recent timestamp (signed storefront events). */
function isWellFormedEmailEvent(
  input: unknown,
  allowed: string[],
): input is AuthenticatedEmailAutomationEvent {
  if (!input || typeof input !== "object") return false;
  const p = input as AuthenticatedEmailAutomationEvent;
  if (
    typeof p.shop !== "string" ||
    !CUSTOMER_GID.test(p.customerId) ||
    !Number.isSafeInteger(p.timestamp) ||
    !allowed.includes(p.event) ||
    typeof p.subject !== "string" ||
    !/^[a-zA-Z0-9:_-]{1,200}$/.test(p.subject)
  )
    return false;
  const customerNumber = p.customerId.split("/").pop();
  if (
    ["customer.login", "customer.created", "customer.subscribed"].includes(
      p.event,
    ) &&
    p.subject !== `customer:${customerNumber}`
  )
    return false;
  if (
    ["customer.inactive", "customer.unengaged", "customer.birthday"].includes(
      p.event,
    ) &&
    !p.subject.startsWith(`customer:${customerNumber}:`)
  )
    return false;
  if (!p.values) return true;
  const scope = p.event.split(".")[0];
  return hasValidEmailEventValues(p.values, scope, 40);
}
export function isAuthenticatedEmailAutomationEvent(
  input: unknown,
  shop: string,
  now = Date.now(),
): input is AuthenticatedEmailAutomationEvent {
  return (
    isWellFormedEmailEvent(input, STOREFRONT_EMAIL_EVENTS) &&
    input.shop === shop &&
    Math.abs(now - input.timestamp) <= 300_000
  );
}
export function hashEmailAutomationDedupeKey(parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
/**
 * Signed storefront entry point: rejects events not bound to the shop whose secret verified the request
 * (defaulting to the env-bound deployment shop) or older than five minutes.
 */
export async function enrollCustomerInMatchingEmailSequences(
  event: AuthenticatedEmailAutomationEvent,
  verifiedShop: string = process.env.EMAIL_AUTOMATION_SHOP || "",
): Promise<number> {
  if (!isAuthenticatedEmailAutomationEvent(event, verifiedShop)) return 0;
  return enrollVerifiedEmailEvent(event);
}
const productIdsOf = (values: AuthenticatedEmailAutomationEvent["values"], scope: string) =>
  String(values?.[`${scope}.product_ids`] || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
/**
 * Trusted entry point for webhooks, daily derivation scans and back-in-stock fan-out. The caller has verified
 * the shop and customer identity (Shopify webhook HMAC, Admin API results). Idempotent per workflow and subject.
 */
export async function enrollVerifiedEmailEvent(
  event: AuthenticatedEmailAutomationEvent,
  database: typeof db = db,
): Promise<number> {
  if (!isWellFormedEmailEvent(event, SERVER_EMAIL_EVENTS)) return 0;
  const { shop, customerId, subject } = event;
  const stored = await loadStoredEmailRuntimeSettings(shop, database);
  const enrolled: AgentEventInput[] = [];
  const count = await database.$transaction(async (tx) => {
    const installed = await tx.emailAutomationPackage.findUnique({
      where: { shop },
    });
    if (!installed?.active) return 0;
    const bundle = validateEmailAutomationRuntimePackage(
      JSON.parse(installed.payload),
    );
    const scope = event.event.split(".")[0];
    if (ACTIVITY_EVENTS.includes(event.event)) {
      const latest = await tx.emailAutomationActivity.findUnique({
        where: { shop_customerId: { shop, customerId } },
      });
      if (latest && latest.occurredAt.getTime() >= event.timestamp) return 0;
      await tx.emailAutomationActivity.upsert({
        where: { shop_customerId: { shop, customerId } },
        create: { shop, customerId, occurredAt: new Date(event.timestamp) },
        update: { occurredAt: new Date(event.timestamp) },
      });
      // New activity invalidates an older inactivity timer. Replays never enqueue a second run.
      await tx.emailAutomationJob.updateMany({
        where: {
          shop,
          customerId,
          status: "pending",
          recovery: true,
          triggeredAt: { lt: new Date(event.timestamp) },
        },
        data: { status: "cancelled" },
      });
    }
    // Browse abandonment: a newer view replaces older ones; carting or ordering the product cancels it.
    const viewedProducts =
      event.event === "product.viewed" ? null : productIdsOf(event.values, scope);
    if (event.event === "product.viewed" || viewedProducts?.length) {
      const browsing = await tx.emailAutomationJob.findMany({
        where: {
          shop,
          customerId,
          status: "pending",
          subject: { startsWith: "product:" },
          triggeredAt: { lt: new Date(event.timestamp) },
        },
        select: { id: true, eventData: true },
      });
      const cancel = browsing
        .filter((job) => {
          if (!viewedProducts) return true;
          const data = JSON.parse(job.eventData) as Record<string, unknown>;
          return viewedProducts.includes(String(data["product.product_id"] || ""));
        })
        .map((job) => job.id);
      if (cancel.length)
        await tx.emailAutomationJob.updateMany({
          where: { id: { in: cancel } },
          data: { status: "cancelled" },
        });
    }
    const settings = resolveEmailRuntimeSettings(bundle.delivery, process.env, stored);
    let count = 0;
    for (const workflow of bundle.workflows) {
      if (workflow.enabled === false) continue;
      const derivedTrigger = DERIVED_FROM[event.event];
      const derived = derivedTrigger === workflow.trigger.event;
      if (!derived && workflow.trigger.event !== event.event) continue;
      const profile = EMAIL_TRIGGER_PROFILES[workflow.trigger.event];
      // Empty carts cancel a prior timer and cannot start a recovery sequence.
      if (
        profile.entryFilter === "line_items_count_gt_0" &&
        Number(event.values?.[`${scope}.line_items_count`] || 0) <= 0
      )
        continue;
      const runId = hashEmailAutomationDedupeKey([
        shop,
        workflow.workflow_id,
        customerId,
        subject,
      ]);
      try {
        await tx.emailAutomationJob.create({
          data: {
            id: hashEmailAutomationDedupeKey([runId, workflow.start_at]),
            runId,
            shop,
            customerId,
            subject,
            workflowId: workflow.workflow_id,
            stepId: workflow.start_at,
            packageRevision: installed.revision,
            eventData: JSON.stringify(event.values || {}),
            triggeredAt: new Date(event.timestamp),
            recovery:
              workflow.trigger.event === "cart.abandoned" ||
              workflow.trigger.event === "checkout.abandoned",
            commercial: workflow.legal_class === "commercial",
            dueAt: new Date(
              event.timestamp +
                (derived
                  ? parseEmailRecoveryInactivityInMilliseconds(
                      String(settings.inactivitySeconds),
                    )
                  : 0),
            ),
          },
        });
        count++;
        enrolled.push({
          tenant: shop,
          agent: "email",
          type: "node_entered",
          id: `email:enrolled:${runId}`,
          workflow_id: workflow.workflow_id,
          step_id: workflow.start_at,
          package_rev: installed.revision,
          customer: customerId,
          attrs: { kind: "enrollment", trigger: workflow.trigger.event },
          occurred_at: event.timestamp,
        });
      } catch (error) {
        if ((error as { code?: string }).code !== "P2002") throw error;
      }
    }
    return count;
  });
  // Recorded after commit: a second SQLite writer inside the transaction would wait on its lock.
  await recordAgentEvents(enrolled);
  return count;
}
/** Provider HTTP failure; 429 and 5xx are retried with backoff honouring Retry-After. */
export class EmailProviderHttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs: number | null,
  ) {
    super(`Email provider returned ${status}`);
  }
}
/** Parse Retry-After (delta seconds or HTTP-date) into milliseconds from `now`. */
export function parseEmailProviderRetryAfter(
  header: string | null,
  now = Date.now(),
): number | null {
  if (!header) return null;
  if (/^\d+$/.test(header.trim())) return Number(header.trim()) * 1000;
  const at = Date.parse(header);
  return Number.isNaN(at) ? null : Math.max(0, at - now);
}
type PackageLoader = (
  shop: string,
  revision: string,
) => Promise<EmailAutomationRuntimePackage | null>;
// Dependencies are explicit so queue, consent, conversion and retries can be tested without sending mail.
export function createEmailSequenceDeliveryWorker(deps: {
  database: typeof db;
  lookup: (
    shop: string,
    customerId: string,
    recovery: boolean,
  ) => Promise<Customer | null>;
  send: (
    payload: {
      from: string;
      to: string[];
      subject: string;
      html: string;
      text: string;
    },
    id: string,
    shop: string,
  ) => Promise<string>;
  now?: () => number;
}) {
  const database = deps.database;
  const now = deps.now || Date.now;
  /** Load the payload a job is pinned to: the live package, or a retained earlier live revision. */
  const loadPinnedPackage: PackageLoader = async (shop, revision) => {
    const installed = await database.emailAutomationPackage.findUnique({
      where: { shop },
    });
    if (!installed?.active) return null;
    if (installed.revision === revision)
      return validateEmailAutomationRuntimePackage(JSON.parse(installed.payload));
    const retained = await database.emailAutomationPackageRevision.findUnique({
      where: { shop_revision: { shop, revision } },
    });
    return retained
      ? validateEmailAutomationRuntimePackage(JSON.parse(retained.payload))
      : null;
  };
  /** Reclaim jobs whose worker died: unsent work returns to pending, an ambiguous submission is held. */
  async function reclaimStaleProcessingJobs() {
    const stale = await database.emailAutomationJob.findMany({
      where: {
        status: "processing",
        OR: [
          { claimedAt: { lt: new Date(now() - EMAIL_PROCESSING_LEASE_MS) } },
          { claimedAt: null, updatedAt: { lt: new Date(Date.now() - EMAIL_PROCESSING_LEASE_MS) } },
        ],
      },
      take: 50,
    });
    for (const job of stale) {
      const ambiguous = job.sendStartedAt && !job.providerId;
      const moved = await database.emailAutomationJob.updateMany({
        where: { id: job.id, status: "processing", claimedAt: job.claimedAt },
        data: ambiguous
          ? { status: "held", claimedAt: null, error: "Worker stopped during provider submission; review before resending" }
          : { status: "pending", claimedAt: null, error: "Reclaimed after processing lease expired" },
      });
      if (moved.count && ambiguous) {
        await new EmailMessageHistoryLedger(job.shop, database).recordEmailSubmissionState(job.id, "held");
        await recordAgentEvent(jobEvent(job, "held", { reason: "lease_expired_during_submission" }));
      }
    }
    return stale.length;
  }
  const settingsCache = new Map<string, Promise<Record<string, unknown>>>();
  const storedSettingsFor = (shop: string) => {
    if (!settingsCache.has(shop))
      settingsCache.set(shop, loadStoredEmailRuntimeSettings(shop, database));
    return settingsCache.get(shop)!;
  };
  /** `shop` scopes a run to one store (per-shop scheduler secret); omitted, every store's due jobs run. */
  return async function work(
    limit = 20,
    shop?: string,
  ): Promise<{ processed: number; failed: number; deferred: number; expired: number; reclaimed: number }> {
    settingsCache.clear();
    const reclaimed = await reclaimStaleProcessingJobs();
    const due = await database.emailAutomationJob.findMany({
      where: { status: "pending", dueAt: { lte: new Date(now()) }, ...(shop ? { shop } : {}) },
      orderBy: { dueAt: "asc" },
      take: Math.max(1, Math.min(limit, 50)),
    });
    let processed = 0;
    let failed = 0;
    let deferred = 0;
    let expired = 0;
    for (const job of due) {
      const claim = await database.emailAutomationJob.updateMany({
        where: { id: job.id, status: "pending" },
        data: { status: "processing", claimedAt: new Date(now()) },
      });
      if (!claim.count) continue;
      const finish = async (status: string, error: string | null = null) =>
        database.emailAutomationJob.update({
          where: { id: job.id },
          data: { status, error, claimedAt: null },
        });
      const skip = async () => finish("skipped");
      try {
        const installed = await database.emailAutomationPackage.findUnique({
          where: { shop: job.shop },
        });
        if (!installed?.active) {
          // Paused sending keeps work; activation returns paused jobs to pending.
          await finish("paused");
          continue;
        }
        if (now() - job.dueAt.getTime() > EMAIL_MAX_LATENESS_MS) {
          // Never silently dropped: recorded, visible in admin and re-queueable.
          const lateMinutes = Math.round((now() - job.dueAt.getTime()) / 60_000);
          await finish("expired", `Late by ${lateMinutes} minutes`);
          await recordAgentEvent(jobEvent(job, "expired", { late_minutes: lateMinutes }, now()));
          expired++;
          continue;
        }
        const bundle = await loadPinnedPackage(job.shop, job.packageRevision);
        if (!bundle) {
          await skip();
          continue;
        }
        const workflow = bundle.workflows.find(
          (item) => item.workflow_id === job.workflowId,
        );
        const step = workflow?.steps.find((item) => item.id === job.stepId);
        if (!workflow || !step)
          throw new Error("Workflow changed while jobs were pending");
        if (
          workflow.max_duration &&
          now() - job.triggeredAt.getTime() >
            parseEmailSequenceDelayInMilliseconds(workflow.max_duration)
        ) {
          await skip();
          continue;
        }
        if (step.type === "send_email") {
          const settings = resolveEmailRuntimeSettings(
            bundle.delivery,
            process.env,
            await storedSettingsFor(job.shop),
          );
          if (workflow.legal_class === "commercial" && !job.providerId && !job.sendStartedAt) {
            let at = nextEmailSendTimeOutsideQuietHours(now(), settings);
            let reason = at > now() ? "quiet hours" : "";
            if (workflow.frequency?.respect_global_cap && settings.globalCapCount) {
              const recent = await database.emailAutomationJob.findMany({
                where: {
                  shop: job.shop,
                  customerId: job.customerId,
                  commercial: true,
                  id: { not: job.id },
                  sendStartedAt: {
                    gt: new Date(at - settings.globalCapDays * 86_400_000),
                  },
                },
                select: { sendStartedAt: true },
              });
              const capped = nextEmailSendTimeUnderGlobalCap(
                at,
                recent.map((r) => r.sendStartedAt!.getTime()),
                settings,
              );
              if (capped > at) {
                at = nextEmailSendTimeOutsideQuietHours(capped, settings);
                reason = "global frequency cap";
              }
            }
            if (at > now()) {
              await database.emailAutomationJob.update({
                where: { id: job.id },
                data: {
                  status: "pending",
                  claimedAt: null,
                  dueAt: new Date(at),
                  error: `Deferred: ${reason}`,
                },
              });
              await recordAgentEvent(
                jobEvent(job, "held", { deferred: true, reason, until: new Date(at).toISOString() }, now()),
              );
              deferred++;
              continue;
            }
          }
          const exitOnOrder =
            job.recovery ||
            (EMAIL_TRIGGER_PROFILES[workflow.trigger.event]?.orderExit &&
              !!workflow.exit_conditions?.length);
          if (job.recovery) {
            const activity = await database.emailAutomationActivity.findUnique({
              where: {
                shop_customerId: { shop: job.shop, customerId: job.customerId },
              },
            });
            if (
              activity &&
              activity.occurredAt.getTime() > job.triggeredAt.getTime()
            ) {
              await skip();
              continue;
            }
          }
          const customer = await deps.lookup(
            job.shop,
            job.customerId,
            exitOnOrder,
          );
          const address = customer?.defaultEmailAddress;
          const suppression =
            await database.emailAutomationSuppression.findUnique({
              where: {
                shop_customerId: { shop: job.shop, customerId: job.customerId },
              },
            });
          if (
            !customer ||
            customer.id !== job.customerId ||
            !address?.emailAddress ||
            suppression ||
            (workflow.legal_class === "commercial" &&
              address.marketingState !== "SUBSCRIBED") ||
            (exitOnOrder &&
              customer.lastOrder &&
              Date.parse(customer.lastOrder.createdAt) >
                job.triggeredAt.getTime() -
                  (job.recovery ? 1 : 0))
          ) {
            await skip();
            continue;
          }
          // Sender identity: wizard values over package delivery; env EMAIL_AUTOMATION_FROM only as a last default.
          const delivery =
            settings.fromAddress && settings.fromName
              ? settings
              : bundle.delivery
                ? requireCompleteEmailSenderSettings(bundle.delivery)
                : null;
          const values: EmailRuntimeValues = {
            ...JSON.parse(job.eventData),
            "customer.id": customer.id,
            "customer.email": address.emailAddress,
            "customer.first_name": customer.firstName || "",
            "store.name": settings.storeName,
            "store.url": settings.storeUrl,
            "store.postal_address": settings.postalAddress,
            "store.timezone": settings.timezone,
            unsubscribe_url: address.marketingUnsubscribeUrl || "",
            preferences_url: settings.preferencesUrl,
          };
          if (!values["store.currency"]) {
            const currency = String((await storedSettingsFor(job.shop)).storeCurrency || process.env.EMAIL_AUTOMATION_STORE_CURRENCY || "");
            if (currency) values["store.currency"] = currency;
          }
          for (const variable of workflow.variables || [])
            if (!values[variable.path] && variable.fallback)
              values[variable.path] = variable.fallback;
          if (
            workflow.variables?.some(
              (item) => item.required && !values[item.path],
            )
          ) {
            await finish("skipped", "Missing required variable");
            continue;
          }
          if (
            workflow.legal_class === "commercial" &&
            (!values["store.postal_address"] ||
              !/^https:\/\//.test(String(values.unsubscribe_url)) ||
              !/^https:\/\//.test(String(values.preferences_url)))
          ) {
            await skip();
            continue;
          }
          const email = bundle.emails[step.email_id!];
          const tag = (body: string, html: boolean) =>
            tagStoreLinks(body, {
              storeUrl: String(values["store.url"] || ""),
              workflowId: job.workflowId,
              stepId: job.stepId,
              messageId: job.id,
              html,
            });
          const payload = {
            from: delivery
              ? `${delivery.fromName} <${delivery.fromAddress}>`
              : process.env.EMAIL_AUTOMATION_FROM || "",
            ...(delivery?.replyTo ? { reply_to: delivery.replyTo } : {}),
            to: [address.emailAddress],
            subject: renderEmailTemplateWithCustomerValues(
              email.subject,
              values,
              false,
            ),
            html: tag(
              renderEmailTemplateWithCustomerValues(email.html, values, true),
              true,
            ),
            text: tag(
              renderEmailTemplateWithCustomerValues(email.text, values, false),
              false,
            ),
          };
          if (/[\r\n]/.test(payload.subject))
            throw new Error("Subject contains a newline");
          // An unresolved request may already have reached the provider: only retry inside its 24h dedupe window.
          if (
            job.sendStartedAt &&
            now() - job.sendStartedAt.getTime() >= 23 * 3600_000
          ) {
            await database.emailAutomationJob.update({
              where: { id: job.id },
              data: { status: "held", claimedAt: null, error: "Provider dedupe window elapsed" },
            });
            await recordAgentEvent(jobEvent(job, "held", { reason: "dedupe_window_elapsed" }, now()));
            continue;
          }
          const active = await database.emailAutomationPackage.findUnique({
            where: { shop: job.shop },
          });
          const current = await database.emailAutomationJob.findUnique({
            where: { id: job.id },
          });
          if (!active?.active || current?.status !== "processing") {
            if (current?.status === "processing") await finish("paused");
            continue;
          }
          if (!job.providerId) {
            await database.emailAutomationJob.update({
              where: { id: job.id },
              data: { sendStartedAt: job.sendStartedAt || new Date(now()) },
            });
            const ledger = new EmailMessageHistoryLedger(job.shop, database);
            await ledger.recordEmailSnapshotBeforeSending({
              id: job.id,
              customerId: job.customerId,
              workflowId: job.workflowId,
              stepId: job.stepId,
              templateId: step.email_id!,
              revision: job.packageRevision,
              to: address.emailAddress,
              subject: payload.subject,
              html: payload.html,
              text: payload.text,
            });
            const providerId = await deps.send(
              {
                ...payload,
                tags: [{ name: "agency_message", value: job.id }],
              } as typeof payload,
              job.id,
              job.shop,
            );
            await ledger.recordProviderAcceptedEmail(job.id, providerId);
            await recordAgentEvent(
              jobEvent(job, "sent", { message_id: job.id, template: step.email_id, commercial: job.commercial }, now()),
            );
            await database.emailAutomationJob.update({
              where: { id: job.id },
              data: { providerId },
            });
          }
        }
        // Advancing a graph is idempotent. A provider success recorded before a DB failure is never resent.
        if (step.next) {
          const {
            id: _id,
            createdAt: _created,
            updatedAt: _updated,
            ...copy
          } = job;
          await database.emailAutomationJob.upsert({
            where: { id: hashEmailAutomationDedupeKey([job.runId, step.next]) },
            create: {
              ...copy,
              id: hashEmailAutomationDedupeKey([job.runId, step.next]),
              stepId: step.next,
              status: "pending",
              attempts: 0,
              providerId: null,
              sendStartedAt: null,
              claimedAt: null,
              error: null,
              dueAt: new Date(
                now() +
                  (step.type === "wait"
                    ? parseEmailSequenceDelayInMilliseconds(step.duration!)
                    : 0),
              ),
            },
            update: {},
          });
        }
        await finish("done");
        processed++;
      } catch (error) {
        const attempts = job.attempts + 1;
        const provider = error instanceof EmailProviderHttpError ? error : null;
        const transient =
          provider && (provider.status === 429 || provider.status >= 500);
        const exhausted = attempts >= 3;
        const status = exhausted ? (transient ? "held" : "failed") : "pending";
        await new EmailMessageHistoryLedger(
          job.shop,
          database,
        ).recordEmailSubmissionState(
          job.id,
          !exhausted ? "retry_pending" : transient ? "held" : "submission_failed",
        );
        await database.emailAutomationJob.update({
          where: { id: job.id },
          data: {
            attempts,
            status,
            claimedAt: null,
            dueAt: new Date(
              now() +
                Math.max(
                  60_000 * 2 ** (attempts - 1),
                  provider?.retryAfterMs ?? 0,
                ),
            ),
            error: (error as Error).message.slice(0, 200),
          },
        });
        if (exhausted)
          await recordAgentEvent(
            jobEvent(job, transient ? "held" : "error", {
              reason: transient ? "provider_retries_exhausted" : "send_failed",
              status: provider?.status ?? null,
            }, now()),
          );
        failed++;
      }
    }
    return { processed, failed, deferred, expired, reclaimed };
  };
}
/** Telemetry row for a queue job; the job id doubles as the message id carried by amid links. */
function jobEvent(
  job: { id: string; shop: string; workflowId: string; stepId: string; customerId: string; packageRevision: string },
  type: AgentEventInput["type"],
  attrs: Record<string, unknown> = {},
  at: number = Date.now(),
): AgentEventInput {
  return {
    tenant: job.shop,
    agent: "email",
    type,
    id: `email:${type}:${job.id}${type === "held" && attrs.deferred ? `:${at}` : ""}`,
    workflow_id: job.workflowId,
    step_id: job.stepId,
    package_rev: job.packageRevision,
    customer: job.customerId,
    attrs,
    occurred_at: at,
  };
}
/** Client action: return expired (or held) jobs to the queue now. Returns the number re-queued. */
export async function requeueEmailAutomationJobs(
  shop: string,
  ids: string[],
  database: typeof db = db,
  now = Date.now(),
): Promise<number> {
  const result = await database.emailAutomationJob.updateMany({
    where: { shop, id: { in: ids.slice(0, 200) }, status: { in: ["expired", "held"] } },
    data: { status: "pending", dueAt: new Date(now), claimedAt: null, error: "Re-queued by the store" },
  });
  return result.count;
}
/** Activation resumes work paused while sending was off; jobs that became late then expire visibly. */
export async function resumePausedEmailAutomationJobs(
  shop: string,
  database: typeof db = db,
): Promise<number> {
  const result = await database.emailAutomationJob.updateMany({
    where: { shop, status: "paused" },
    data: { status: "pending" },
  });
  return result.count;
}
export const processPendingEmailSequenceDeliveries =
  createEmailSequenceDeliveryWorker({
    database: db,
    async lookup(shop, customerId, recovery) {
      const { admin } = await unauthenticated.admin(shop);
      const response = await admin.graphql(
        READ_MARKETING_CUSTOMER_ELIGIBILITY_QUERY,
        { variables: { id: customerId, recovery } },
      );
      const result = (await response.json()) as {
        data?: { customer?: Customer };
        errors?: unknown[];
      };
      if (!response.ok || result.errors?.length)
        throw new Error("Customer lookup failed");
      return result.data?.customer || null;
    },
    async send(payload, id, shop) {
      const { resendApiKey } = await getEmailDeliveryCredentials(shop);
      if (!resendApiKey || !payload.from)
        throw new Error("Resend is not configured");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => ({}))) as { id?: string };
      if (response.status === 429 || response.status >= 500)
        throw new EmailProviderHttpError(
          response.status,
          parseEmailProviderRetryAfter(response.headers.get("retry-after")),
        );
      if (!response.ok || !body.id)
        throw new Error(`Resend returned ${response.status}`);
      return body.id;
    },
  });

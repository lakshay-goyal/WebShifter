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
} from "./email-workflow-package-validation";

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
export type AuthenticatedEmailAutomationEvent = {
  shop: string;
  customerId: string;
  event: string;
  subject: string;
  timestamp: number;
  values?: Record<string, string>;
};
export function isAuthenticatedEmailAutomationEvent(
  input: unknown,
  shop: string,
  now = Date.now(),
): input is AuthenticatedEmailAutomationEvent {
  if (!input || typeof input !== "object") return false;
  const p = input as AuthenticatedEmailAutomationEvent;
  if (
    p.shop !== shop ||
    !/^gid:\/\/shopify\/Customer\/\d+$/.test(p.customerId) ||
    !Number.isSafeInteger(p.timestamp) ||
    Math.abs(now - p.timestamp) > 300_000 ||
    ![
      "customer.login",
      "customer.created",
      "customer.subscribed",
      "cart.updated",
      "checkout.started",
      "order.placed",
    ].includes(p.event) ||
    typeof p.subject !== "string" ||
    !/^[a-zA-Z0-9:_-]{1,200}$/.test(p.subject)
  )
    return false;
  if (
    p.event.startsWith("customer.") &&
    p.subject !== `customer:${p.customerId.split("/").pop()}`
  )
    return false;
  if (!p.values) return true;
  const scope = p.event.split(".")[0];
  return (
    typeof p.values === "object" &&
    !Array.isArray(p.values) &&
    Object.keys(p.values).length <= 30 &&
    Object.entries(p.values).every(
      ([key, value]) =>
        isSafeEmailTemplateVariablePath(key) &&
        key.startsWith(`${scope}.`) &&
        typeof value === "string" &&
        value.length <= 2000,
    )
  );
}
function hashEmailAutomationDedupeKey(parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
export async function enrollCustomerInMatchingEmailSequences(
  event: AuthenticatedEmailAutomationEvent,
): Promise<number> {
  if (
    !isAuthenticatedEmailAutomationEvent(
      event,
      process.env.EMAIL_AUTOMATION_SHOP || "",
    )
  )
    return 0;
  const { shop, customerId, subject } = event;
  return db.$transaction(async (tx) => {
    const installed = await tx.emailAutomationPackage.findUnique({
      where: { shop },
    });
    if (!installed?.active) return 0;
    const bundle = validateEmailAutomationRuntimePackage(
      JSON.parse(installed.payload),
    );
    if (
      ["cart.updated", "checkout.started", "order.placed"].includes(event.event)
    ) {
      const latest = await tx.emailAutomationActivity.findUnique({
        where: { shop_customerId: { shop, customerId } },
      });
      if (latest && latest.occurredAt.getTime() >= event.timestamp) return 0;
      await tx.emailAutomationActivity.upsert({
        where: { shop_customerId: { shop, customerId } },
        create: { shop, customerId, occurredAt: new Date(event.timestamp) },
        update: { occurredAt: new Date(event.timestamp) },
      });
    }
    // New activity invalidates an older inactivity timer. Replays never enqueue a second run.
    if (
      ["cart.updated", "checkout.started", "order.placed"].includes(event.event)
    ) {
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
    let count = 0;
    for (const workflow of bundle.workflows) {
      if (workflow.enabled === false) continue;
      const derived =
        (event.event === "cart.updated" &&
          workflow.trigger.event === "cart.abandoned") ||
        (event.event === "checkout.started" &&
          workflow.trigger.event === "checkout.abandoned");
      if (!derived && workflow.trigger.event !== event.event) continue;
      // Empty carts cancel a prior timer and cannot start a recovery sequence.
      if (
        derived &&
        Number(
          event.values?.[`${event.event.split(".")[0]}.line_items_count`] || 0,
        ) <= 0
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
            recovery: derived,
            dueAt: new Date(
              event.timestamp +
                (derived
                  ? parseEmailRecoveryInactivityInMilliseconds(
                      bundle.delivery
                        ? String(bundle.delivery.inactivitySeconds)
                        : process.env.EMAIL_AUTOMATION_INACTIVITY_DELAY_SECONDS,
                    )
                  : 0),
            ),
          },
        });
        count++;
      } catch (error) {
        if ((error as { code?: string }).code !== "P2002") throw error;
      }
    }
    return count;
  });
}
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
  ) => Promise<string>;
  now?: () => number;
}) {
  const database = deps.database;
  const now = deps.now || Date.now;
  return async function work(
    limit = 20,
  ): Promise<{ processed: number; failed: number }> {
    const due = await database.emailAutomationJob.findMany({
      where: { status: "pending", dueAt: { lte: new Date(now()) } },
      orderBy: { dueAt: "asc" },
      take: Math.max(1, Math.min(limit, 50)),
    });
    let processed = 0;
    let failed = 0;
    for (const job of due) {
      const claim = await database.emailAutomationJob.updateMany({
        where: { id: job.id, status: "pending" },
        data: { status: "processing" },
      });
      if (!claim.count) continue;
      const skip = async () =>
        database.emailAutomationJob.update({
          where: { id: job.id },
          data: { status: "skipped" },
        });
      try {
        const installed = await database.emailAutomationPackage.findUnique({
          where: { shop: job.shop },
        });
        if (
          !installed?.active ||
          installed.revision !== job.packageRevision ||
          now() - job.dueAt.getTime() > 6 * 3600_000
        ) {
          await skip();
          continue;
        }
        const bundle = validateEmailAutomationRuntimePackage(
          JSON.parse(installed.payload),
        );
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
            job.recovery,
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
            (job.recovery &&
              customer.lastOrder &&
              Date.parse(customer.lastOrder.createdAt) >=
                job.triggeredAt.getTime())
          ) {
            await skip();
            continue;
          }
          const delivery = bundle.delivery
            ? requireCompleteEmailSenderSettings(bundle.delivery)
            : null;
          const values: Record<string, string> = {
            ...JSON.parse(job.eventData),
            "customer.id": customer.id,
            "customer.email": address.emailAddress,
            "customer.first_name": customer.firstName || "",
            "store.name":
              (delivery
                ? delivery.storeName
                : process.env.EMAIL_AUTOMATION_STORE_NAME) || "",
            "store.url":
              (delivery
                ? delivery.storeUrl
                : process.env.EMAIL_AUTOMATION_STORE_URL) || "",
            "store.postal_address":
              (delivery
                ? delivery.postalAddress
                : process.env.EMAIL_AUTOMATION_POSTAL_ADDRESS) || "",
            unsubscribe_url: address.marketingUnsubscribeUrl || "",
            preferences_url:
              (delivery
                ? delivery.preferencesUrl
                : process.env.EMAIL_AUTOMATION_PREFERENCES_URL) || "",
          };
          for (const variable of workflow.variables || [])
            if (!values[variable.path] && variable.fallback)
              values[variable.path] = variable.fallback;
          if (
            workflow.variables?.some(
              (item) => item.required && !values[item.path],
            )
          ) {
            await skip();
            continue;
          }
          if (
            workflow.legal_class === "commercial" &&
            (!values["store.postal_address"] ||
              !/^https:\/\//.test(values.unsubscribe_url) ||
              !/^https:\/\//.test(values.preferences_url))
          ) {
            await skip();
            continue;
          }
          const email = bundle.emails[step.email_id!];
          const payload = {
            from: delivery
              ? `${delivery.fromName} <${delivery.fromAddress}>`
              : process.env.EMAIL_AUTOMATION_FROM || "",
            ...(delivery ? { reply_to: delivery.replyTo } : {}),
            to: [address.emailAddress],
            subject: renderEmailTemplateWithCustomerValues(
              email.subject,
              values,
              false,
            ),
            html: renderEmailTemplateWithCustomerValues(
              email.html,
              values,
              true,
            ),
            text: renderEmailTemplateWithCustomerValues(
              email.text,
              values,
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
              data: { status: "held", error: "Provider dedupe window elapsed" },
            });
            continue;
          }
          const active = await database.emailAutomationPackage.findUnique({
            where: { shop: job.shop },
          });
          const current = await database.emailAutomationJob.findUnique({
            where: { id: job.id },
          });
          if (
            !active?.active ||
            active.revision !== job.packageRevision ||
            current?.status !== "processing"
          ) {
            await skip();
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
            );
            await ledger.recordProviderAcceptedEmail(job.id, providerId);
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
        await database.emailAutomationJob.update({
          where: { id: job.id },
          data: { status: "done", error: null },
        });
        processed++;
      } catch (error) {
        const attempts = job.attempts + 1;
        await new EmailMessageHistoryLedger(
          job.shop,
          database,
        ).recordEmailSubmissionState(
          job.id,
          attempts < 3 ? "retry_pending" : "submission_failed",
        );
        await database.emailAutomationJob.update({
          where: { id: job.id },
          data: {
            attempts,
            status: attempts < 3 ? "pending" : "failed",
            dueAt: new Date(now() + 60_000 * 2 ** (attempts - 1)),
            error: (error as Error).message.slice(0, 200),
          },
        });
        failed++;
      }
    }
    return { processed, failed };
  };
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
    async send(payload, id) {
      if (!process.env.RESEND_API_KEY || !payload.from)
        throw new Error("Resend is not configured");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json()) as { id?: string };
      if (!response.ok || !body.id)
        throw new Error(`Resend returned ${response.status}`);
      return body.id;
    },
  });

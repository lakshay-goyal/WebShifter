/** Save versioned client email drafts, imports, published revisions and restores without overwriting concurrent edits. */
import { randomUUID } from "node:crypto";
import type { PrismaClient, Prisma } from "@prisma/client";
import db from "../../db.server";
import {
  compileEmailEditorDraftForDelivery,
  createEmailEditorDraftFromAgentPackage,
  createEmptyEmailMarketingDraft,
  type EmailMarketingEditorDraft,
} from "./email-template-and-sequence-draft-model";
import { recordAgentEvent } from "../agent-telemetry/agent-telemetry.server";
type DB = PrismaClient | Prisma.TransactionClient;
type Row = { shop: string; version: number; draft: string };
export class EmailMarketingWorkspaceRepository {
  constructor(
    readonly shop: string,
    private database: DB = db,
  ) {}
  async loadEmailEditorWorkspace() {
    const rows = await this.database.$queryRaw<
      Row[]
    >`SELECT shop,version,draft FROM EmailAutomationWorkspace WHERE shop=${this.shop}`;
    let row = rows[0];
    if (!row) {
      const installed = await this.database.emailAutomationPackage.findUnique({
        where: { shop: this.shop },
      });
      const draft = installed
        ? createEmailEditorDraftFromAgentPackage(JSON.parse(installed.payload))
        : createEmptyEmailMarketingDraft();
      await this.database
        .$executeRaw`INSERT INTO EmailAutomationWorkspace(shop,version,draft) VALUES(${this.shop},0,${JSON.stringify(draft)}) ON CONFLICT(shop) DO NOTHING`;
      row = (
        await this.database.$queryRaw<
          Row[]
        >`SELECT shop,version,draft FROM EmailAutomationWorkspace WHERE shop=${this.shop}`
      )[0];
    }
    const history = await this.database.$queryRaw<
      { id: string; createdAt: bigint }[]
    >`SELECT id,createdAt FROM EmailAutomationRevision WHERE shop=${this.shop} ORDER BY createdAt DESC LIMIT 20`;
    const live = await this.database.emailAutomationPackage.findUnique({
      where: { shop: this.shop },
    });
    return {
      version: row.version,
      document: JSON.parse(row.draft) as EmailMarketingEditorDraft,
      history: history.map((r) => ({
        id: r.id,
        createdAt: Number(r.createdAt),
      })),
      publishedRevision: live?.revision || null,
      active: live?.active || false,
    };
  }
  private async runInEmailWorkspaceTransaction<T>(
    fn: (store: EmailMarketingWorkspaceRepository) => Promise<T>,
  ) {
    if ("$transaction" in this.database)
      return this.database.$transaction((tx) =>
        fn(new EmailMarketingWorkspaceRepository(this.shop, tx)),
      );
    return fn(this);
  }
  private async saveDraftIfVersionMatches(
    version: number,
    draft: EmailMarketingEditorDraft,
  ) {
    const count = await this.database
      .$executeRaw`UPDATE EmailAutomationWorkspace SET version=version+1,draft=${JSON.stringify(draft)} WHERE shop=${this.shop} AND version=${version}`;
    if (count !== 1)
      throw Error("This draft changed in another tab. Reload before saving.");
  }
  async saveEmailEditorDraft(version: number, input: unknown) {
    compileEmailEditorDraftForDelivery(input);
    await this.runInEmailWorkspaceTransaction((s) =>
      s.saveDraftIfVersionMatches(version, input as EmailMarketingEditorDraft),
    );
    return this.loadEmailEditorWorkspace();
  }
  async importAgentPackageIntoEmailDraft(
    version: number,
    bundle: unknown,
    replace: boolean,
  ) {
    const current = await this.loadEmailEditorWorkspace();
    if (current.document.flows.length && !replace)
      throw Error(
        "Your draft is preserved. Confirm replacement before importing another agent package.",
      );
    const d = createEmailEditorDraftFromAgentPackage(bundle);
    const saved = await this.saveEmailEditorDraft(version, d);
    await recordAgentEvent({
      tenant: this.shop,
      agent: "email",
      type: "package_imported",
      id: `email:imported:${this.shop}:${saved.version}`,
      package_rev: d.base.meta?.package_revision ?? null,
      attrs: { workflows: d.base.workflows.length, status: "draft" },
    });
    return saved;
  }
  async publishSavedEmailWorkflowDraft(version: number) {
    const published = await this.runInEmailWorkspaceTransaction(async (s) => {
      const current = await s.loadEmailEditorWorkspace();
      if (current.version !== version)
        throw Error("This draft changed. Reload before publishing.");
      const bundle = compileEmailEditorDraftForDelivery(current.document);
      await s.saveDraftIfVersionMatches(version, current.document);
      const id = randomUUID();
      // Running enrollments stay pinned to the revision they started on: retain the outgoing live payload.
      const outgoing = await s.database.emailAutomationPackage.findUnique({
        where: { shop: s.shop },
      });
      if (outgoing)
        await s.database.emailAutomationPackageRevision.upsert({
          where: {
            shop_revision: { shop: s.shop, revision: outgoing.revision },
          },
          create: {
            shop: s.shop,
            revision: outgoing.revision,
            payload: outgoing.payload,
          },
          update: {},
        });
      await s.database
        .$executeRaw`INSERT INTO EmailAutomationRevision(id,shop,document,payload,createdAt) VALUES(${id},${s.shop},${JSON.stringify(current.document)},${JSON.stringify(bundle)},${Date.now()})`;
      await s.database.emailAutomationPackage.upsert({
        where: { shop: s.shop },
        create: {
          shop: s.shop,
          payload: JSON.stringify(bundle),
          revision: id,
          active: false,
        },
        update: {
          payload: JSON.stringify(bundle),
          revision: id,
          active: false,
        },
      });
      // Publishing pauses new sending until activation; queued work is kept (status paused by the worker) and
      // resumes on its pinned revision when the client activates again.
      return { id, packageRevision: bundle.meta?.package_revision ?? null, workflows: bundle.workflows.length };
    });
    await recordAgentEvent({
      tenant: this.shop,
      agent: "email",
      type: "package_published",
      id: `email:published:${published.id}`,
      workflow_id: null,
      package_rev: published.packageRevision ?? published.id,
      attrs: { revision: published.id, workflows: published.workflows },
    });
    return this.loadEmailEditorWorkspace();
  }
  async restorePublishedEmailRevisionIntoDraft(version: number, id: string) {
    const rows = await this.database.$queryRaw<
      { document: string }[]
    >`SELECT document FROM EmailAutomationRevision WHERE id=${id} AND shop=${this.shop}`;
    if (!rows[0]) throw Error("Published version not found for this store");
    return this.saveEmailEditorDraft(version, JSON.parse(rows[0].document));
  }
}

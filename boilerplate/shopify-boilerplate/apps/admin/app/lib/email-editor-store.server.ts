import { randomUUID } from "node:crypto";
import type { PrismaClient, Prisma } from "@prisma/client";
import db from "../db.server";
import {
  compileDraft,
  createDraft,
  emptyDraft,
  type EmailDraft,
} from "./email-editor-model";
type DB = PrismaClient | Prisma.TransactionClient;
type Row = { shop: string; version: number; draft: string };
export class EmailEditorStore {
  constructor(
    readonly shop: string,
    private database: DB = db,
  ) {}
  async state() {
    const rows = await this.database.$queryRaw<
      Row[]
    >`SELECT shop,version,draft FROM EmailAutomationWorkspace WHERE shop=${this.shop}`;
    let row = rows[0];
    if (!row) {
      const installed = await this.database.emailAutomationPackage.findUnique({
        where: { shop: this.shop },
      });
      const draft = installed
        ? createDraft(JSON.parse(installed.payload))
        : emptyDraft();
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
      document: JSON.parse(row.draft) as EmailDraft,
      history: history.map((r) => ({
        id: r.id,
        createdAt: Number(r.createdAt),
      })),
      publishedRevision: live?.revision || null,
      active: live?.active || false,
    };
  }
  private async transaction<T>(fn: (store: EmailEditorStore) => Promise<T>) {
    if ("$transaction" in this.database)
      return this.database.$transaction((tx) =>
        fn(new EmailEditorStore(this.shop, tx)),
      );
    return fn(this);
  }
  private async cas(version: number, draft: EmailDraft) {
    const count = await this.database
      .$executeRaw`UPDATE EmailAutomationWorkspace SET version=version+1,draft=${JSON.stringify(draft)} WHERE shop=${this.shop} AND version=${version}`;
    if (count !== 1)
      throw Error("This draft changed in another tab. Reload before saving.");
  }
  async save(version: number, input: unknown) {
    compileDraft(input);
    await this.transaction((s) => s.cas(version, input as EmailDraft));
    return this.state();
  }
  async import(version: number, bundle: unknown, replace: boolean) {
    const current = await this.state();
    if (current.document.flows.length && !replace)
      throw Error(
        "Your draft is preserved. Confirm replacement before importing another agent package.",
      );
    const d = createDraft(bundle);
    return this.save(version, d);
  }
  async publish(version: number) {
    await this.transaction(async (s) => {
      const current = await s.state();
      if (current.version !== version)
        throw Error("This draft changed. Reload before publishing.");
      const bundle = compileDraft(current.document);
      await s.cas(version, current.document);
      const id = randomUUID();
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
      await s.database.emailAutomationJob.updateMany({
        where: { shop: s.shop, status: { in: ["pending", "processing"] } },
        data: { status: "cancelled" },
      });
    });
    return this.state();
  }
  async restore(version: number, id: string) {
    const rows = await this.database.$queryRaw<
      { document: string }[]
    >`SELECT document FROM EmailAutomationRevision WHERE id=${id} AND shop=${this.shop}`;
    if (!rows[0]) throw Error("Published version not found for this store");
    return this.save(version, JSON.parse(rows[0].document));
  }
}

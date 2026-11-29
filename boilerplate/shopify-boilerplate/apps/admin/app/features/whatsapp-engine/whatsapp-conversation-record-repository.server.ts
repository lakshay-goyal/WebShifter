/** Persist WhatsApp conversations, queued messages, workflow revisions and interaction records transactionally. */
import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import db from "../../db.server";

export interface WhatsAppConversationRecord<T> {
  id: string;
  kind: string;
  parent: string;
  value: T;
  createdAt: number;
  updatedAt: number;
}
type StoredWhatsAppDatabaseRow = {
  id: string;
  kind: string;
  parent: string;
  payload: string;
  createdAt: bigint;
  updatedAt: bigint;
};
export interface WhatsAppConversationRecordStorage {
  findRecordById<T>(id: string): Promise<T | null>;
  saveRecord<T>(
    id: string,
    kind: string,
    parent: string,
    value: T,
  ): Promise<void>;
  insertRecordIfMissing<T>(
    id: string,
    kind: string,
    parent: string,
    value: T,
  ): Promise<boolean>;
  listRecords<T>(
    kind: string,
    parent?: string,
    limit?: number,
    offset?: number,
    oldest?: boolean,
  ): Promise<WhatsAppConversationRecord<T>[]>;
  deleteRecordById(id: string, expected?: unknown): Promise<void>;
  deleteRecordsByParentId(parent: string): Promise<void>;
  runInDatabaseTransaction<T>(
    fn: (store: WhatsAppConversationRecordStorage) => Promise<T>,
  ): Promise<T>;
}
export class WhatsAppConversationRecordRepository implements WhatsAppConversationRecordStorage {
  constructor(
    readonly shop: string,
    readonly database: PrismaClient | Prisma.TransactionClient = db,
    private transactional = false,
  ) {}
  async findRecordById<T>(id: string): Promise<T | null> {
    const rows = await this.database.$queryRaw<
      StoredWhatsAppDatabaseRow[]
    >`SELECT * FROM WhatsAppRecord WHERE shop=${this.shop} AND id=${id} LIMIT 1`;
    return rows[0] ? (JSON.parse(rows[0].payload) as T) : null;
  }
  async saveRecord<T>(id: string, kind: string, parent: string, value: T) {
    const now = Date.now(),
      payload = JSON.stringify(value);
    await this.database
      .$executeRaw`INSERT INTO WhatsAppRecord(shop,id,kind,parent,payload,createdAt,updatedAt) VALUES(${this.shop},${id},${kind},${parent},${payload},${now},${now}) ON CONFLICT(shop,id) DO UPDATE SET kind=excluded.kind,parent=excluded.parent,payload=excluded.payload,updatedAt=excluded.updatedAt`;
  }
  async insertRecordIfMissing<T>(
    id: string,
    kind: string,
    parent: string,
    value: T,
  ) {
    const now = Date.now(),
      payload = JSON.stringify(value);
    const count = await this.database
      .$executeRaw`INSERT INTO WhatsAppRecord(shop,id,kind,parent,payload,createdAt,updatedAt) VALUES(${this.shop},${id},${kind},${parent},${payload},${now},${now}) ON CONFLICT(shop,id) DO NOTHING`;
    return count === 1;
  }
  async listRecords<T>(
    kind: string,
    parent?: string,
    limit = 50,
    offset = 0,
    oldest = false,
  ) {
    limit = Math.max(1, Math.min(limit, 1000));
    offset = Math.max(0, Math.floor(offset));
    let rows: StoredWhatsAppDatabaseRow[];
    if (oldest)
      rows =
        parent === undefined
          ? await this.database.$queryRaw<
              StoredWhatsAppDatabaseRow[]
            >`SELECT * FROM WhatsAppRecord WHERE shop=${this.shop} AND kind=${kind} ORDER BY createdAt ASC,id ASC LIMIT ${limit} OFFSET ${offset}`
          : await this.database.$queryRaw<
              StoredWhatsAppDatabaseRow[]
            >`SELECT * FROM WhatsAppRecord WHERE shop=${this.shop} AND kind=${kind} AND parent=${parent} ORDER BY createdAt ASC,id ASC LIMIT ${limit} OFFSET ${offset}`;
    else
      rows =
        parent === undefined
          ? await this.database.$queryRaw<
              StoredWhatsAppDatabaseRow[]
            >`SELECT * FROM WhatsAppRecord WHERE shop=${this.shop} AND kind=${kind} ORDER BY createdAt DESC,id DESC LIMIT ${limit} OFFSET ${offset}`
          : await this.database.$queryRaw<
              StoredWhatsAppDatabaseRow[]
            >`SELECT * FROM WhatsAppRecord WHERE shop=${this.shop} AND kind=${kind} AND parent=${parent} ORDER BY createdAt DESC,id DESC LIMIT ${limit} OFFSET ${offset}`;
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      parent: r.parent,
      value: JSON.parse(r.payload) as T,
      createdAt: Number(r.createdAt),
      updatedAt: Number(r.updatedAt),
    }));
  }
  async deleteRecordById(id: string, expected?: unknown) {
    if (expected === undefined)
      await this.database
        .$executeRaw`DELETE FROM WhatsAppRecord WHERE shop=${this.shop} AND id=${id}`;
    else
      await this.database
        .$executeRaw`DELETE FROM WhatsAppRecord WHERE shop=${this.shop} AND id=${id} AND payload=${JSON.stringify(expected)}`;
  }
  async deleteRecordsByParentId(parent: string) {
    await this.database
      .$executeRaw`DELETE FROM WhatsAppRecord WHERE shop=${this.shop} AND parent=${parent}`;
  }
  async deleteAllShopRecords() {
    await this.database
      .$executeRaw`DELETE FROM WhatsAppRecord WHERE shop=${this.shop} AND id<>'lock'`;
  }
  async runInDatabaseTransaction<T>(
    fn: (store: WhatsAppConversationRecordStorage) => Promise<T>,
  ): Promise<T> {
    if (this.transactional) return fn(this);
    // Order-status lookups (Admin API) can run inside an inbound turn; allow more than Prisma's 5 s default.
    return (this.database as PrismaClient).$transaction(
      (tx) => fn(new WhatsAppConversationRecordRepository(this.shop, tx, true)),
      { maxWait: 5_000, timeout: 20_000 },
    );
  }
}
/** A worker lease older than this is treated as abandoned (crashed process or killed request). */
export const WHATSAPP_WORKER_LEASE_MS = 120_000;
type WhatsAppWorkerLease = { token: string; acquiredAt: number; expiresAt?: number };
const pauseBeforeLockRetry = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));
/**
 * Hold uncertain sends from an abandoned lease, then release it. Never retried automatically:
 * a send that was in flight may have reached Meta.
 */
export async function releaseAbandonedWhatsAppWorkerLease(
  store: WhatsAppConversationRecordStorage,
  stale: WhatsAppWorkerLease,
) {
  await store.runInDatabaseTransaction(async (tx) => {
    const current = await tx.findRecordById<WhatsAppWorkerLease>("lock");
    if (!current || current.token !== stale.token) return;
    for (const row of await tx.listRecords<{
      state: string;
      messageId: string;
    }>("outbox", "sending", 1000)) {
      await tx.saveRecord(row.id, "outbox", "held", {
        ...row.value,
        state: "held",
      });
      const message = await tx.findRecordById<{
        id: string;
        conversationId: string;
        status: string;
        error?: string;
      }>(row.value.messageId);
      if (message)
        await tx.saveRecord(message.id, "message", message.conversationId, {
          ...message,
          status: "held",
          error:
            "Held after an abandoned worker lease; check Meta before any manual retry.",
        });
    }
    await tx.deleteRecordById("lock", current);
    await tx.saveRecord(`audit:lease-${stale.token}`, "audit", "", {
      action: "worker.lease_expired",
      actor: "system",
      details: { acquiredAt: stale.acquiredAt },
      at: Date.now(),
    });
  });
}
export async function runWithExclusiveWhatsAppWorkerLock<T>(
  store: WhatsAppConversationRecordStorage,
  fn: () => Promise<T>,
  { attempts = 5, retryMs = 100, now = () => Date.now() } = {},
): Promise<T> {
  let lease: WhatsAppWorkerLease | null = null;
  for (let attempt = 0; attempt < attempts && !lease; attempt++) {
    const candidate = {
      token: randomUUID(),
      acquiredAt: now(),
      expiresAt: now() + WHATSAPP_WORKER_LEASE_MS,
    };
    if (await store.insertRecordIfMissing("lock", "lock", "", candidate)) {
      lease = candidate;
      break;
    }
    const existing = await store.findRecordById<WhatsAppWorkerLease>("lock");
    const expiresAt =
      existing?.expiresAt ??
      (existing?.acquiredAt ?? 0) + WHATSAPP_WORKER_LEASE_MS;
    if (existing && expiresAt <= now()) {
      await releaseAbandonedWhatsAppWorkerLease(store, existing);
      continue;
    }
    if (attempt < attempts - 1) await pauseBeforeLockRetry(retryMs);
  }
  if (!lease)
    throw new Error(
      "WhatsApp is busy or a previous worker stopped. Check the worker before recovering its lock.",
    );
  try {
    return await fn();
  } finally {
    await store.deleteRecordById("lock", lease);
  }
}

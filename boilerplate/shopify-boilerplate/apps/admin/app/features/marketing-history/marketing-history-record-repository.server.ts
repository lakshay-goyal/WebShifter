/** Read and write indexed marketing records with database transactions and tenant/site isolation. */
import type { Prisma, PrismaClient } from "@prisma/client";
import db from "../../db.server";

export interface MarketingHistoryRecord<T> {
  id: string;
  kind: string;
  parent: string;
  value: T;
  createdAt: number;
  updatedAt: number;
}
type StoredMarketingHistoryDatabaseRow = {
  id: string;
  kind: string;
  parent: string;
  payload: string;
  createdAt: bigint;
  updatedAt: bigint;
};
export interface MarketingHistoryRecordStorage {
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
  ): Promise<MarketingHistoryRecord<T>[]>;
  deleteRecordById(id: string, expected?: unknown): Promise<void>;
  deleteRecordsByParentId(parent: string): Promise<void>;
  runInDatabaseTransaction<T>(
    fn: (store: MarketingHistoryRecordStorage) => Promise<T>,
  ): Promise<T>;
}
export class MarketingHistoryRecordRepository implements MarketingHistoryRecordStorage {
  constructor(
    readonly shop: string,
    readonly database: PrismaClient | Prisma.TransactionClient = db,
    private transactional = false,
  ) {}
  async findRecordById<T>(id: string): Promise<T | null> {
    const rows = await this.database.$queryRaw<
      StoredMarketingHistoryDatabaseRow[]
    >`SELECT * FROM MarketingRecord WHERE shop=${this.shop} AND id=${id} LIMIT 1`;
    return rows[0] ? (JSON.parse(rows[0].payload) as T) : null;
  }
  async saveRecord<T>(id: string, kind: string, parent: string, value: T) {
    const now = Date.now(),
      payload = JSON.stringify(value);
    await this.database
      .$executeRaw`INSERT INTO MarketingRecord(shop,id,kind,parent,payload,createdAt,updatedAt) VALUES(${this.shop},${id},${kind},${parent},${payload},${now},${now}) ON CONFLICT(shop,id) DO UPDATE SET kind=excluded.kind,parent=excluded.parent,payload=excluded.payload,updatedAt=excluded.updatedAt`;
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
      .$executeRaw`INSERT INTO MarketingRecord(shop,id,kind,parent,payload,createdAt,updatedAt) VALUES(${this.shop},${id},${kind},${parent},${payload},${now},${now}) ON CONFLICT(shop,id) DO NOTHING`;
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
    let rows: StoredMarketingHistoryDatabaseRow[];
    if (oldest)
      rows =
        parent === undefined
          ? await this.database.$queryRaw<
              StoredMarketingHistoryDatabaseRow[]
            >`SELECT * FROM MarketingRecord WHERE shop=${this.shop} AND kind=${kind} ORDER BY createdAt ASC,id ASC LIMIT ${limit} OFFSET ${offset}`
          : await this.database.$queryRaw<
              StoredMarketingHistoryDatabaseRow[]
            >`SELECT * FROM MarketingRecord WHERE shop=${this.shop} AND kind=${kind} AND parent=${parent} ORDER BY createdAt ASC,id ASC LIMIT ${limit} OFFSET ${offset}`;
    else
      rows =
        parent === undefined
          ? await this.database.$queryRaw<
              StoredMarketingHistoryDatabaseRow[]
            >`SELECT * FROM MarketingRecord WHERE shop=${this.shop} AND kind=${kind} ORDER BY createdAt DESC,id DESC LIMIT ${limit} OFFSET ${offset}`
          : await this.database.$queryRaw<
              StoredMarketingHistoryDatabaseRow[]
            >`SELECT * FROM MarketingRecord WHERE shop=${this.shop} AND kind=${kind} AND parent=${parent} ORDER BY createdAt DESC,id DESC LIMIT ${limit} OFFSET ${offset}`;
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
        .$executeRaw`DELETE FROM MarketingRecord WHERE shop=${this.shop} AND id=${id}`;
    else
      await this.database
        .$executeRaw`DELETE FROM MarketingRecord WHERE shop=${this.shop} AND id=${id} AND payload=${JSON.stringify(expected)}`;
  }
  async deleteRecordsByParentId(parent: string) {
    await this.database
      .$executeRaw`DELETE FROM MarketingRecord WHERE shop=${this.shop} AND parent=${parent}`;
  }
  async deleteAllShopRecords() {
    await this.database
      .$executeRaw`DELETE FROM MarketingRecord WHERE shop=${this.shop} AND id<>'lock'`;
  }
  async runInDatabaseTransaction<T>(
    fn: (store: MarketingHistoryRecordStorage) => Promise<T>,
  ): Promise<T> {
    if (this.transactional) return fn(this);
    return (this.database as PrismaClient).$transaction((tx) =>
      fn(new MarketingHistoryRecordRepository(this.shop, tx, true)),
    );
  }
}

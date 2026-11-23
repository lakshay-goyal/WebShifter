/** Read-only ports make store feed mapping testable without Shopify sessions or writes. */
import {
  premiumFeedKinds,
  readPremiumFeedCursor,
  selectPremiumFeedRecordFields,
} from "./premium-plugin-contracts";
export interface PremiumConversationEvidenceReader {
  listRecords<T>(
    kind: string,
    parent?: string,
    limit?: number,
    offset?: number,
    oldest?: boolean,
  ): Promise<{ id: string; parent: string; value: T }[]>;
}
export interface PremiumVerifiedCustomerLinkReader {
  findRecordById<T>(id: string): Promise<T | null>;
}
export class PremiumConversationEvidencePageBuilder {
  constructor(
    private conversations: PremiumConversationEvidenceReader,
    private links: PremiumVerifiedCustomerLinkReader,
  ) {}
  async collectEvidencePage(
    tenantId: string,
    accountKey: string,
    cursor: string | null,
  ) {
    const [phase, offset] = readPremiumFeedCursor(cursor),
      kind = premiumFeedKinds[phase];
    const rows = await this.conversations.listRecords<Record<string, unknown>>(
      kind,
      undefined,
      100,
      offset,
      true,
    );
    const records = await Promise.all(
      rows.map(async (row) => {
        const value = selectPremiumFeedRecordFields(kind, row.value);
        if (kind === "conversation") {
          const link = await this.links.findRecordById<{
            method: string;
            customerId: string;
          }>(row.id);
          if (link?.method === "account_code")
            value.verified_customer_id = link.customerId;
        }
        return { id: row.id, kind, parent: row.parent, value };
      }),
    );
    const next_cursor =
      rows.length === 100
        ? `${phase}:${offset + 100}`
        : phase + 1 < premiumFeedKinds.length
          ? `${phase + 1}:0`
          : null;
    return {
      version: 1,
      tenant_id: tenantId,
      account_key: accountKey,
      collected_at: new Date().toISOString(),
      records,
      products: [],
      orders: [],
      next_cursor,
    };
  }
}

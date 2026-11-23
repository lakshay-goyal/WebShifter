/** Create content-free hashes for durable marketing record identifiers. */
import { createHash } from "node:crypto";
export const hashMarketingRecordIdentifier = (s: string) =>
  createHash("sha256").update(s).digest("hex");

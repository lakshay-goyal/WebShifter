import db from "../../db.server";
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import { WhatsAppConversationRecordRepository } from "../whatsapp-support/whatsapp-conversation-record-repository.server";
import {
  pluginCatalog,
  type PluginId,
  type PluginWorkspaceSummary,
} from "./plugin-catalog";

/** Read metadata only. Provider credentials and remote services are never loaded by navigation. */
export async function readPluginWorkspaceSummaries(
  shop: string,
): Promise<PluginWorkspaceSummary[]> {
  const marketing = new MarketingHistoryRecordRepository(shop);
  const whatsapp = new WhatsAppConversationRecordRepository(shop);
  const [
    added,
    email,
    emailDraft,
    connection,
    whatsappDraft,
    pinterest,
    pinterestPremium,
    emailPremium,
    whatsappPremium,
  ] = await Promise.all([
    marketing.listRecords<{ pluginId: PluginId }>(
      "dashboard-plugin",
      undefined,
      20,
    ),
    db.emailAutomationPackage.findUnique({
      where: { shop },
      select: { active: true },
    }),
    db.$queryRaw<
      Array<{ version: number }>
    >`SELECT version FROM EmailAutomationWorkspace WHERE shop=${shop} LIMIT 1`,
    whatsapp.findRecordById<{ active: boolean }>("connection"),
    whatsapp.findRecordById("draft"),
    marketing.findRecordById<{ enabled: boolean }>("pinterest:launch:settings"),
    marketing.findRecordById<{ enabled: boolean }>(
      "pinterest:premium:settings",
    ),
    marketing.findRecordById<{ enabled: boolean }>("premium:settings"),
    whatsapp.findRecordById<{ enabled: boolean }>("premium:settings"),
  ]);
  const known: Record<PluginId, { present: boolean; active: boolean }> = {
    email: { present: !!(email || emailDraft.length), active: !!email?.active },
    whatsapp: {
      present: !!(connection || whatsappDraft),
      active: !!connection?.active,
    },
    pinterest: { present: !!pinterest, active: !!pinterest?.enabled },
    "pinterest-premium": {
      present: !!pinterestPremium,
      active: !!pinterestPremium?.enabled,
    },
    "email-premium": {
      present: !!emailPremium,
      active: !!emailPremium?.enabled,
    },
    "whatsapp-premium": {
      present: !!whatsappPremium,
      active: !!whatsappPremium?.enabled,
    },
  };
  return pluginCatalog.map(({ id }) => ({
    id,
    added: known[id].present || added.some((row) => row.value.pluginId === id),
    active: known[id].active,
  }));
}
export async function addPluginWorkspace(shop: string, id: string) {
  if (!pluginCatalog.some((plugin) => plugin.id === id))
    throw new Response("Unknown plugin", { status: 400 });
  await new MarketingHistoryRecordRepository(shop).insertRecordIfMissing(
    `dashboard:plugin:${id}`,
    "dashboard-plugin",
    "",
    { pluginId: id },
  );
}

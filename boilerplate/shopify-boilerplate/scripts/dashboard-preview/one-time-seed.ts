/**
 * Seeds the one-time plugins' drafts for the local dashboard preview (server side). A premium client has no
 * one-time plugin code: .agents/harness/scaffold.py --tier premium replaces this file with a no-op.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export async function seedOneTimePreviewData(shop: string, repository: string) {
  const { EmailMarketingWorkspaceRepository } =
    await import("../../apps/admin/app/features/email-marketing/email-editor-workspace-repository.server");
  const workspace = new EmailMarketingWorkspaceRepository(shop);
  const initial = await workspace.loadEmailEditorWorkspace();
  if (initial.version === 0 && !initial.document.flows.length) {
    const { createEmailEditorDraftFromAgentPackage } =
      await import("../../apps/admin/app/features/email-marketing/email-template-and-sequence-draft-model");
    const { loadPreviewEmailPackage } = await import("./synthetic-email-package");
    const preview = createEmailEditorDraftFromAgentPackage(loadPreviewEmailPackage());
    preview.delivery.storeName = "Northstar Demo";
    await workspace.saveEmailEditorDraft(0, preview);
  }
  const { WhatsAppConversationRecordRepository } =
    await import("../../apps/admin/app/features/whatsapp-engine/whatsapp-conversation-record-repository.server");
  const whatsAppStore = new WhatsAppConversationRecordRepository(shop);
  if (!(await whatsAppStore.findRecordById("draft"))) {
    const { saveWhatsAppWorkflowDraft } =
      await import("../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-and-message-orchestration.server");
    await saveWhatsAppWorkflowDraft(
      whatsAppStore,
      JSON.parse(readFileSync(join(repository, "tests/whatsapp-automation/fixture.json"), "utf8")),
      "",
    );
  }
}

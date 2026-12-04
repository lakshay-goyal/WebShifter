/** Mount the shared email visual editor using the authorized WordPress page state and endpoint. */
import { mountEmailTemplateAndSequenceEditor } from "./email-template-and-sequence-visual-editor.mjs";
const root = document.getElementById("agency-email-editor");
if (root)
  mountEmailTemplateAndSequenceEditor(
    root,
    JSON.parse(document.getElementById("agency-email-initial").textContent),
    root.dataset.endpoint,
    { senderSettingsUrl: root.dataset.senderSettingsUrl },
  );

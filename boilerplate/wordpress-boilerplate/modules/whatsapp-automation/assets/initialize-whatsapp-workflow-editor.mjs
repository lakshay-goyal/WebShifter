/** Mount the shared WhatsApp visual editor and submit draft changes to the WordPress dashboard endpoint. */
import { mountWhatsAppChatbotWorkflowEditor } from "./whatsapp-chatbot-visual-workflow-editor.mjs";
const root = document.getElementById("agency-wa-editor");
const initial = document.getElementById("agency-wa-initial");
const payload = document.getElementById("agency-wa-payload");
let editor = null;
if (root && initial && payload) {
  editor = mountWhatsAppChatbotWorkflowEditor(
    root,
    JSON.parse(initial.textContent),
    (bundle) => {
      payload.value = JSON.stringify(bundle);
    },
  );
}
const form = document.getElementById("agency-wa-save");
if (form)
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const feedback = document.getElementById("agency-wa-save-result"),
      submit = event.submitter;
    if (submit) submit.disabled = true;
    try {
      // WordPress's hidden input named "action" shadows the form.action property.
      const response = await fetch(form.getAttribute("action"), {
        method: "POST",
        body: new FormData(form),
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const result = await response.json();
      feedback.textContent = result.message;
      feedback.setAttribute("role", result.ok ? "status" : "alert");
      if (result.ok) {
        // Saved: clear the unsaved-changes warning before the page reloads.
        editor?.markSaved();
        window.location.reload();
      }
    } catch {
      feedback.textContent =
        "The draft was not saved. Your edits are still here; download a copy before reloading.";
      feedback.setAttribute("role", "alert");
    } finally {
      if (submit) submit.disabled = false;
    }
  });

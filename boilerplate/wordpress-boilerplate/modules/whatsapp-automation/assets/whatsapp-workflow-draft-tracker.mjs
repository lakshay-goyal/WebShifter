/** Track whether the editor holds workflow edits that are not saved yet. Pure, no DOM. */
export function createWhatsAppWorkflowDraftTracker(savedBundle) {
  let savedJson = JSON.stringify(savedBundle),
    typing = false;
  return {
    /** A field is being typed in but its change event has not fired yet. */
    noteTyping() {
      typing = true;
    },
    /** The typed value reached the bundle (change event fired). */
    noteCommitted() {
      typing = false;
    },
    isDirty(bundle) {
      return typing || JSON.stringify(bundle) !== savedJson;
    },
    /** Call after the server accepted the draft so leaving the page no longer warns. */
    markSaved(bundle) {
      savedJson = JSON.stringify(bundle);
      typing = false;
    },
  };
}

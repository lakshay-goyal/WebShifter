// Run with: node --test modules/whatsapp-automation/tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWhatsAppWorkflowDraftTracker } from "../assets/whatsapp-workflow-draft-tracker.mjs";

test("a fresh draft is clean and an edit makes it dirty", () => {
  const bundle = { graph: { entry: "start", nodes: [] } };
  const tracker = createWhatsAppWorkflowDraftTracker(structuredClone(bundle));
  assert.equal(tracker.isDirty(bundle), false);
  bundle.graph.entry = "menu";
  assert.equal(tracker.isDirty(bundle), true);
});

test("saving clears the warning and later edits bring it back", () => {
  const bundle = { graph: { entry: "start" } };
  const tracker = createWhatsAppWorkflowDraftTracker(structuredClone(bundle));
  bundle.graph.entry = "menu";
  tracker.markSaved(bundle);
  assert.equal(tracker.isDirty(bundle), false);
  bundle.graph.entry = "other";
  assert.equal(tracker.isDirty(bundle), true);
});

test("typing that has not been committed still counts as unsaved", () => {
  const bundle = { graph: { entry: "start" } };
  const tracker = createWhatsAppWorkflowDraftTracker(bundle);
  tracker.noteTyping();
  assert.equal(tracker.isDirty(bundle), true);
  tracker.noteCommitted();
  assert.equal(tracker.isDirty(bundle), false);
  tracker.noteTyping();
  tracker.markSaved(bundle);
  assert.equal(tracker.isDirty(bundle), false);
});

test("the saved copy is a snapshot, not a live reference", () => {
  const bundle = { graph: { entry: "start" } };
  const tracker = createWhatsAppWorkflowDraftTracker(bundle);
  bundle.graph.entry = "changed";
  assert.equal(tracker.isDirty(bundle), true);
});

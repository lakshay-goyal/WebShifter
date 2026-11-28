import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_DEFINITION } from "../lib/onboarding/default-definition";
import { buildBriefModel, isClientOnlyQuestion } from "../lib/admin/brief-model";
import type { ClientDetail } from "../lib/admin/types";
import type { Answers } from "../lib/onboarding/types";

function client(draft: { answers: Answers; agencyAnswers?: Record<string, number> } | null) {
  return {
    authUserId: "u1",
    questionnaire: { version: "v1", title: "Test", definition: DEFAULT_DEFINITION, customized: false },
    draft: draft
      ? { version: "v1", answers: draft.answers, extraModules: [], currentPage: "P01", currentQuestion: null,
          status: "draft", updatedAt: 1, submittedAt: null, privacyVersion: "1", agencyAnswers: draft.agencyAnswers ?? {} }
      : null,
  } as unknown as ClientDetail;
}

const rowsOf = (model: ReturnType<typeof buildBriefModel>) => model.phases.flatMap(phase => phase.rows);

describe("admin brief model", () => {
  test("a client without a brief still lists every main question as missing", () => {
    const model = buildBriefModel(client(null));
    assert.equal(model.started, false);
    assert.ok(model.counts.total > 0);
    assert.equal(model.counts.missing, model.counts.total);
    // Client-only questions are missing but never offered for "save and next".
    assert.ok(!model.missingIds.includes("P01.1"));
    assert.ok(model.missingIds.includes("P01.2"));
  });

  test("classifies answered, follow-up and not-applicable answers", () => {
    const model = buildBriefModel(client({
      answers: {
        "P01.2": { state: "answered", value: "Acme" },
        "P05.2": { state: "unknown", value: "" },
        "P01.4": { state: "not-applicable", value: "" },
      },
    }));
    const byId = new Map(rowsOf(model).map(row => [row.question.id, row]));
    assert.equal(byId.get("P01.2")?.status, "answered");
    assert.equal(byId.get("P05.2")?.status, "follow-up");
    assert.equal(byId.get("P01.4")?.status, "not-applicable");
    assert.equal(model.counts.answered + model.counts.missing + model.counts.followUp, model.counts.total);
    assert.ok(!model.missingIds.includes("P01.2"));
  });

  test("marks agency-supplied answers and only while the answer exists", () => {
    const model = buildBriefModel(client({
      answers: { "P01.2": { state: "answered", value: "Acme" } },
      agencyAnswers: { "P01.2": 42, "P03.1": 43 },
    }));
    const byId = new Map(rowsOf(model).map(row => [row.question.id, row]));
    assert.equal(byId.get("P01.2")?.agencyAt, 42);
    assert.equal(byId.get("P03.1")?.agencyAt, null);
    assert.equal(model.counts.agency, 1);
  });

  test("protected contact and confirmation questions are client-only", () => {
    const questions = DEFAULT_DEFINITION.pages.flatMap(page => page.questions);
    const clientOnly = questions.filter(isClientOnlyQuestion).map(question => question.id);
    for (const id of ["P01.1", "P01.3", "P15.1", "P16.2", "P16.3"]) assert.ok(clientOnly.includes(id), id);
    assert.ok(!clientOnly.includes("P01.2"));
  });
});

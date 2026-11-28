import type { ClientDetail } from "@/lib/admin/types";
import type { Answer, Answers, Question } from "@/lib/onboarding/types";
import { isAnswerEmpty, isQuestionRequired } from "@/lib/onboarding/engine";
import {
  getClientPhases,
  getInactiveAnsweredPages,
  getOpenItemIds,
} from "@/lib/admin/onboarding";

/**
 * How one brief question reads to an administrator.
 * - missing: a main question with no usable answer yet
 * - follow-up: answered with "not sure", "later", "needs discussion", or an unresolved value
 * - optional: an optional extra detail that was left blank (never counted as missing)
 */
export type QuestionStatus =
  | "missing"
  | "follow-up"
  | "answered"
  | "not-applicable"
  | "optional";

export type BriefRow = {
  question: Question;
  answer: Answer | undefined;
  status: QuestionStatus;
  required: boolean;
  /** The backend only accepts these from the client (contact identity and confirmations). */
  clientOnly: boolean;
  /** When an administrator last supplied this answer; null when it came from the client. */
  agencyAt: number | null;
  pageTitle: string;
};

export type BriefCounts = {
  total: number;
  answered: number;
  missing: number;
  followUp: number;
};

export type BriefPhase = {
  id: string;
  number: number;
  title: string;
  service: boolean;
  rows: BriefRow[];
  optionalTopics: { id: string; title: string; rows: BriefRow[] }[];
  counts: BriefCounts;
};

export type BriefModel = {
  started: boolean;
  phases: BriefPhase[];
  inactive: { id: string; title: string; rows: BriefRow[] }[];
  counts: BriefCounts & {
    agency: number;
    optionalProvided: number;
    optionalTotal: number;
  };
  /** Main questions in route order, so "save and next" can walk through gaps. */
  missingIds: string[];
};

/** Mirrors the server rule in `clients.updateAnswer`. */
const CLIENT_ONLY_IDS = new Set(["P01.1", "P01.3", "P15.1"]);

export function isClientOnlyQuestion(question: Question) {
  return Boolean(question.acknowledgement) || CLIENT_ONLY_IDS.has(question.id);
}

export function questionStatus(
  question: Question,
  answer: Answer | undefined,
  openItemIds: Set<string>,
): QuestionStatus {
  const empty = !answer || isAnswerEmpty(answer);
  if (empty) return question.optionalDetail ? "optional" : "missing";
  if (answer.state === "not-applicable") return "not-applicable";
  if (answer.state !== "answered" || openItemIds.has(question.id)) {
    return "follow-up";
  }
  return "answered";
}

function emptyCounts(): BriefCounts {
  return { total: 0, answered: 0, missing: 0, followUp: 0 };
}

function tally(counts: BriefCounts, row: BriefRow) {
  counts.total += 1;
  if (row.status === "missing") counts.missing += 1;
  else if (row.status === "follow-up") counts.followUp += 1;
  else counts.answered += 1;
}

export function buildBriefModel(client: ClientDetail): BriefModel {
  const definition = client.questionnaire.definition;
  const answers: Answers = client.draft?.answers ?? {};
  const extras = client.draft?.extraModules ?? [];
  // Older backends do not send agency marks yet; treat every answer as the client's.
  const agency: Record<string, number> = client.draft?.agencyAnswers ?? {};
  const openItemIds = getOpenItemIds(definition, answers, extras);

  const row = (question: Question, pageTitle: string): BriefRow => ({
    question,
    answer: answers[question.id],
    status: questionStatus(question, answers[question.id], openItemIds),
    required: isQuestionRequired(question, answers),
    clientOnly: isClientOnlyQuestion(question),
    agencyAt: answers[question.id] ? (agency[question.id] ?? null) : null,
    pageTitle,
  });

  const counts = { ...emptyCounts(), agency: 0, optionalProvided: 0, optionalTotal: 0 };
  const missingIds: string[] = [];

  const phases = getClientPhases(definition, answers, extras).map(
    (phase, index): BriefPhase => {
      const phaseCounts = emptyCounts();
      const rows = phase.questions.map(({ question, page }) => {
        const item = row(question, page.title);
        tally(phaseCounts, item);
        tally(counts, item);
        if (item.agencyAt) counts.agency += 1;
        if (item.status === "missing" && !item.clientOnly) {
          missingIds.push(question.id);
        }
        return item;
      });
      const optionalTopics = phase.optionalTopics.map((topic) => ({
        id: topic.id,
        title: topic.title,
        rows: topic.questions.map((question) => {
          const item = row(question, topic.title);
          counts.optionalTotal += 1;
          if (item.status !== "optional") counts.optionalProvided += 1;
          if (item.agencyAt) counts.agency += 1;
          return item;
        }),
      }));
      return {
        id: phase.id,
        number: index + 1,
        title: phase.title,
        service: phase.service,
        rows,
        optionalTopics,
        counts: phaseCounts,
      };
    },
  );

  const inactive = getInactiveAnsweredPages(definition, answers, extras).map(
    (page) => ({
      id: page.id,
      title: page.title,
      rows: page.questions.map((question) => row(question, page.title)),
    }),
  );

  return {
    started: Boolean(client.draft),
    phases,
    inactive,
    counts,
    missingIds,
  };
}

/** Find a question anywhere in the client's assigned definition. */
export function findQuestion(client: ClientDetail, questionId: string) {
  for (const page of client.questionnaire.definition.pages) {
    const question = page.questions.find((item) => item.id === questionId);
    if (question) return { question, pageTitle: page.title };
  }
  return null;
}

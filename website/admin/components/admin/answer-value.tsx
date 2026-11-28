import { MessageSquareTextIcon } from "lucide-react";
import { getOptionLabel } from "@/lib/onboarding/engine";
import type { Answer, Question } from "@/lib/onboarding/types";
import { DISPLAY_STATE_LABELS } from "@/lib/admin/onboarding";

const ASSET_STATUS_LABELS: Record<string, string> = {
  ready: "Ready",
  "needs-updating": "Needs updating",
  "needs-help": "Needs help",
  "not-available": "Not available",
};

/** Renders a saved answer as readable content instead of one joined string. */
export function AnswerValue({
  question,
  answer,
  emptyLabel = "Not answered yet",
}: {
  question: Question;
  answer: Answer | undefined;
  emptyLabel?: string;
}) {
  if (!answer) {
    return <p className="text-sm text-muted-foreground italic">{emptyLabel}</p>;
  }

  const note = answer.detail?.trim() ? (
    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
      <MessageSquareTextIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span className="whitespace-pre-line">{answer.detail.trim()}</span>
    </p>
  ) : null;

  if (answer.state !== "answered") {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{DISPLAY_STATE_LABELS[answer.state]}</p>
        {note}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ValueBody question={question} value={answer.value} emptyLabel={emptyLabel} />
      {answer.priority ? (
        <p className="text-sm">
          <span className="text-muted-foreground">First priority: </span>
          {getOptionLabel(question, answer.priority)}
        </p>
      ) : null}
      {note}
    </div>
  );
}

function ValueBody({
  question,
  value,
  emptyLabel,
}: {
  question: Question;
  value: Answer["value"];
  emptyLabel: string;
}) {
  const empty = <p className="text-sm text-muted-foreground italic">{emptyLabel}</p>;

  if (typeof value === "boolean") {
    return <p className="text-sm">{value ? "Confirmed" : "Not confirmed"}</p>;
  }
  if (typeof value === "number") {
    return <p className="text-sm tabular-nums">{value}</p>;
  }
  if (typeof value === "string") {
    return value.trim() ? (
      <p className="text-sm whitespace-pre-line break-words">
        {getOptionLabel(question, value)}
      </p>
    ) : (
      empty
    );
  }
  if (Array.isArray(value)) {
    const items = value.filter((item) => item.trim());
    if (!items.length) return empty;
    // Choices read best as chips; free-form lists as a bulleted list.
    if (question.options?.length || question.type === "multi-select") {
      return (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li
              key={item}
              className="rounded-md bg-muted px-2 py-0.5 text-sm"
            >
              {getOptionLabel(question, item)}
            </li>
          ))}
        </ul>
      );
    }
    return (
      <ul className="flex list-disc flex-col gap-0.5 pl-5 text-sm">
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className="break-words">
            {item}
          </li>
        ))}
      </ul>
    );
  }

  const entries = Object.entries(value).filter(([, item]) => item.trim());
  if (!entries.length) return empty;
  if (question.type === "assets") {
    return (
      <ul className="flex flex-col gap-0.5 text-sm">
        {entries.map(([asset, status]) => (
          <li key={asset} className="flex flex-wrap gap-x-2">
            <span>{getOptionLabel(question, asset)}</span>
            <span className="text-muted-foreground">
              {ASSET_STATUS_LABELS[status] ?? status}
            </span>
          </li>
        ))}
      </ul>
    );
  }
  const labels = new Map((question.fields ?? []).map((field) => [field.id, field.label]));
  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(8rem,auto)_1fr]">
      {entries.map(([key, item]) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{labels.get(key) ?? key}</dt>
          <dd className="whitespace-pre-line break-words">{item}</dd>
        </div>
      ))}
    </dl>
  );
}

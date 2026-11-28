"use client";

import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ArrowRightIcon, InfoIcon } from "lucide-react";
import { getOptionLabel, isAnswerEmpty } from "@/lib/onboarding/engine";
import type { Answer, AnswerState, Question } from "@/lib/onboarding/types";
import {
  DISPLAY_STATE_LABELS,
  defaultValueForQuestion,
  getAllowedStates,
} from "@/lib/admin/onboarding";
import { errorMessage, relativeTime } from "@/lib/admin/format";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/admin/admin-ui";
import { AnswerValue } from "@/components/admin/answer-value";
import { StatusPill } from "@/components/admin/status-badges";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToastManager } from "@/components/ui/toast";

const ASSET_STATUS_OPTIONS = [
  { value: "ready", label: "Ready" },
  { value: "needs-updating", label: "Needs updating" },
  { value: "needs-help", label: "Needs help" },
  { value: "not-available", label: "Not available" },
];

const STATE_HINTS: Record<AnswerState, string> = {
  answered: "Record the answer",
  unknown: "Client hasn't decided",
  deferred: "Client will send it later",
  help: "Talk it through together",
  "not-applicable": "Doesn't apply to them",
};

function isRecord(value: Answer["value"]): value is Record<string, string> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function AnswerDialog({
  authUserId,
  questionnaireVersion,
  question,
  pageTitle,
  answer,
  agencyAt,
  briefStarted,
  nextMissingId,
  onNext,
  open,
  onOpenChange,
}: {
  authUserId: string;
  questionnaireVersion: string;
  question: Question | null;
  pageTitle?: string;
  answer: Answer | undefined;
  /** When the agency last supplied this answer, if it did. */
  agencyAt?: number | null;
  /** False when the client has not saved any onboarding answers yet. */
  briefStarted: boolean;
  /** The next unanswered question after this one, for quick gap-filling. */
  nextMissingId?: string | null;
  onNext?: (questionId: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const updateAnswer = useMutation(api.clients.updateAnswer);
  const toast = useToastManager();
  const [state, setState] = useState<AnswerState>(answer?.state ?? "answered");
  const [value, setValue] = useState<Answer["value"]>(
    () => answer?.value ?? (question ? defaultValueForQuestion(question) : ""),
  );
  const [detail, setDetail] = useState(answer?.detail ?? "");
  const [priority, setPriority] = useState(answer?.priority ?? "");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  const states = useMemo(
    () => (question ? getAllowedStates(question) : []),
    [question],
  );

  if (!question) return null;
  const current = question;
  const hasSavedAnswer = Boolean(answer) && !isAnswerEmpty(answer);

  async function save(andNext: boolean) {
    const draft: Answer = {
      state,
      value,
      ...(detail.trim() ? { detail: detail.trim() } : {}),
      ...(priority ? { priority } : {}),
    };
    if (state === "answered" && isAnswerEmpty(draft)) {
      setProblem("Add an answer, or choose a different status above.");
      return;
    }
    setProblem("");
    setSaving(true);
    try {
      await updateAnswer({
        authUserId,
        questionnaireVersion,
        questionId: current.id,
        answer: draft,
      });
      toast.add({
        title: "Answer saved",
        description: `“${current.label}” is updated in the client's brief.`,
        type: "success",
      });
      if (andNext && nextMissingId && onNext) onNext(nextMissingId);
      else onOpenChange(false);
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {pageTitle ? <span>{pageTitle}</span> : null}
            <span aria-hidden>·</span>
            <span>{question.required ? "Required" : "Optional"}</span>
            <span aria-hidden>·</span>
            <span className="font-mono">{question.id}</span>
          </div>
          <DialogTitle className="text-lg leading-snug">{question.label}</DialogTitle>
          {question.help ? (
            <DialogDescription className="flex items-start gap-1.5">
              <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {question.help}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">
              Edit this answer in the client&apos;s brief.
            </DialogDescription>
          )}
        </DialogHeader>

        {!briefStarted ? (
          <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800 dark:bg-sky-500/10 dark:text-sky-200">
            This client hasn&apos;t started onboarding. Saving starts their brief
            with this answer filled in, and they&apos;ll see it when they open
            onboarding.
          </p>
        ) : null}

        <div className="flex flex-col gap-5">
          {hasSavedAnswer ? (
            <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/30 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Currently saved
                </span>
                {agencyAt ? (
                  <StatusPill tone="agency">
                    Added by agency {relativeTime(agencyAt)}
                  </StatusPill>
                ) : (
                  <StatusPill tone="neutral">From the client</StatusPill>
                )}
              </div>
              <AnswerValue question={question} answer={answer} />
            </div>
          ) : null}

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Status</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {states.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={state === option}
                  onClick={() => setState(option)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    state === option
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:bg-muted/60",
                  )}
                >
                  <span className="text-sm font-medium">
                    {DISPLAY_STATE_LABELS[option]}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {STATE_HINTS[option]}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          {state === "answered" ? (
            <AnswerValueEditor
              question={question}
              value={value}
              onChange={setValue}
            />
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              This question will show as{" "}
              <span className="font-medium text-foreground">
                {DISPLAY_STATE_LABELS[state].toLowerCase()}
              </span>{" "}
              and stay on the follow-up list. Use the note below to say what is
              needed.
            </p>
          )}

          {question.priority && state === "answered" && Array.isArray(value) ? (
            <Field label="First priority">
              <NativeSelect
                className="w-full"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
              >
                <NativeSelectOption value="">No priority chosen</NativeSelectOption>
                {value.map((item) => (
                  <NativeSelectOption key={item} value={item}>
                    {getOptionLabel(question, item)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          ) : null}

          <Field
            label="Note"
            hint="Optional. Saved with the answer — the client can see it in their onboarding."
          >
            <Textarea
              value={detail}
              onChange={(event) => setDetail(event.target.value)}
              rows={3}
              placeholder="e.g. Confirmed on our call on 12 Nov"
            />
          </Field>
        </div>

        {problem ? (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Saving updates the client&apos;s brief straight away. It doesn&apos;t
          change whether they have submitted it.
        </p>

        <DialogFooter className="gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {nextMissingId && onNext ? (
              <Button variant="outline" onClick={() => save(true)} disabled={saving}>
                Save &amp; next missing
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            ) : null}
            <Button onClick={() => save(false)} disabled={saving}>
              {saving ? "Saving…" : "Save answer"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AnswerValueEditor({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: Answer["value"];
  onChange: (value: Answer["value"]) => void;
}) {
  if (question.type === "checkbox") {
    return (
      <label className="flex items-center justify-between gap-4 rounded-lg border p-3">
        <span className="text-sm">
          {question.acknowledgement
            ? "Client acknowledgement confirmed"
            : "Confirmed"}
        </span>
        <Switch
          checked={value === true}
          onCheckedChange={(checked) => onChange(checked)}
        />
      </label>
    );
  }

  if (question.type === "multi-select") {
    const selected = Array.isArray(value) ? value : [];
    const options = [
      ...new Set([...(question.options ?? []), ...selected]),
    ].filter(Boolean);
    return (
      <Field
        label="Selected options"
        hint="Select every option that applies."
      >
        <div className="flex flex-wrap gap-2 rounded-lg border p-3">
          {options.map((option) => {
            const active = selected.some(
              (item) => item.toLowerCase() === option.toLowerCase(),
            );
            return (
              <Button
                key={option}
                type="button"
                size="sm"
                variant={active ? "secondary" : "outline"}
                aria-pressed={active}
                onClick={() =>
                  onChange(
                    active
                      ? selected.filter(
                          (item) => item.toLowerCase() !== option.toLowerCase(),
                        )
                      : [...selected, option],
                  )
                }
              >
                {getOptionLabel(question, option)}
              </Button>
            );
          })}
          {!options.length ? (
            <span className="text-sm text-muted-foreground">
              No preset options. Add values below.
            </span>
          ) : null}
        </div>
        <Input
          className="mt-2"
          placeholder="Add another value and press Enter"
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            const next = event.currentTarget.value.trim();
            if (!next) return;
            onChange([...selected, next]);
            event.currentTarget.value = "";
          }}
        />
      </Field>
    );
  }

  if (question.type === "assets") {
    if (!question.options?.length) {
      const lines = Array.isArray(value) ? value.join("\n") : String(value ?? "");
      return (
        <Field
          label="Assets and context"
          hint="One asset, link, or note per line."
        >
          <Textarea
            rows={5}
            value={lines}
            onChange={(event) =>
              onChange(
                event.target.value
                  .split(/\r?\n/)
                  .map((item) => item.trim())
                  .filter(Boolean),
              )
            }
          />
        </Field>
      );
    }
    const record = isRecord(value) ? value : {};
    return (
      <Field
        label="Asset readiness"
        hint="Mark only the assets that exist. Final files can be shared later."
      >
        <div className="flex flex-col divide-y rounded-lg border">
          {question.options.map((option) => {
            const selected = Object.prototype.hasOwnProperty.call(
              record,
              option,
            );
            return (
              <div
                key={option}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={selected}
                    onCheckedChange={(checked) => {
                      const next = { ...record };
                      if (checked) {
                        next[option] = ["Nothing yet", "Not sure"].includes(option)
                          ? "not-available"
                          : "ready";
                      } else {
                        delete next[option];
                      }
                      onChange(next);
                    }}
                  />
                  {getOptionLabel(question, option)}
                </label>
                {selected ? (
                  <NativeSelect
                    size="sm"
                    value={record[option] ?? "ready"}
                    onChange={(event) =>
                      onChange({ ...record, [option]: event.target.value })
                    }
                  >
                    {ASSET_STATUS_OPTIONS.map((status) => (
                      <NativeSelectOption key={status.value} value={status.value}>
                        {status.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                ) : null}
              </div>
            );
          })}
        </div>
      </Field>
    );
  }

  if (question.fields?.length) {
    const record = isRecord(value) ? value : {};
    return (
      <Field
        label="Details"
        hint="Fill in the fields you know; leave the rest blank."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {question.fields.map((field) => {
            const fieldValue = record[field.id] ?? "";
            const isLong =
              field.id === "now" ||
              field.id === "later" ||
              field.id === "setup" ||
              field.id === "recurring" ||
              field.label.toLowerCase().includes("description");
            return (
              <label
                key={field.id}
                className={cn(
                  "flex flex-col gap-1.5",
                  isLong && "sm:col-span-2",
                )}
              >
                <span className="text-sm font-medium">
                  {field.label}
                  {field.required ? (
                    <span className="text-destructive"> *</span>
                  ) : null}
                </span>
                {isLong ? (
                  <Textarea
                    rows={field.id === "now" || field.id === "later" ? 3 : 2}
                    value={fieldValue}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      onChange({ ...record, [field.id]: event.target.value })
                    }
                  />
                ) : (
                  <Input
                    type={field.type === "number" ? "text" : field.type ?? "text"}
                    value={fieldValue}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      onChange({ ...record, [field.id]: event.target.value })
                    }
                  />
                )}
              </label>
            );
          })}
        </div>
      </Field>
    );
  }

  if (question.type === "list") {
    const text = Array.isArray(value)
      ? value.join("\n")
      : typeof value === "string"
        ? value
        : "";
    return (
      <Field label="List" hint="One item per line.">
        <Textarea
          rows={5}
          value={text}
          onChange={(event) =>
            onChange(
              event.target.value
                .split(/\r?\n/)
                .map((item) => item.trim())
                .filter(Boolean),
            )
          }
        />
      </Field>
    );
  }

  if (question.type === "range") {
    return (
      <Field
        label="Value"
        hint={`Allowed range: ${question.minimum ?? 0}–${question.maximum ?? "any"}`}
      >
        <Input
          type="number"
          min={question.minimum}
          max={question.maximum}
          value={typeof value === "number" ? value : 0}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </Field>
    );
  }

  if (question.type === "textarea") {
    return (
      <Field label="Answer">
        <Textarea
          rows={5}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
    );
  }

  const inputType =
    question.type === "email"
      ? "email"
      : question.type === "tel"
        ? "tel"
        : question.type === "url"
          ? "url"
          : question.type === "date"
            ? "date"
            : "text";

  return (
    <Field label="Answer">
      <Input
        type={inputType}
        value={
          typeof value === "string"
            ? value
            : typeof value === "number"
              ? String(value)
              : ""
        }
        onChange={(event) => onChange(event.target.value)}
        placeholder={question.placeholder}
        list={question.options?.length ? `${question.id}-options` : undefined}
      />
      {question.options?.length ? (
        <datalist id={`${question.id}-options`}>
          {question.options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      ) : null}
      {question.presets?.length ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {question.presets.map((preset) => (
            <Button
              key={preset}
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => onChange(preset)}
            >
              {preset}
            </Button>
          ))}
        </div>
      ) : null}
    </Field>
  );
}

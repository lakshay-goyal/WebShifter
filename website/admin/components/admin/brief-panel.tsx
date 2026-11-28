"use client";

import { useState, type ReactNode } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  HelpCircleIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { cn } from "cn";
import type { ClientDetail } from "@/lib/admin/types";
import type { BriefModel, BriefRow } from "@/lib/admin/brief-model";
import {
  formatQuestionAnswer,
  getModulePages,
  moduleTitle,
} from "@/lib/admin/onboarding";
import { createQuestionnaire } from "@/lib/onboarding/engine";
import { errorMessage, formatDateTime, relativeTime } from "@/lib/admin/format";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { AnswerValue } from "@/components/admin/answer-value";
import { MiniProgress } from "@/components/admin/admin-ui";
import {
  AnswerStateBadge,
  StatusPill,
  TONE_TEXT,
} from "@/components/admin/status-badges";
import { useToastManager } from "@/components/ui/toast";

export type BriefFilter = "all" | "missing" | "follow-up" | "answered" | "agency";

export function BriefPanel({
  client,
  model,
  filter,
  onFilterChange,
  onEdit,
}: {
  client: ClientDetail;
  model: BriefModel;
  filter: BriefFilter;
  onFilterChange: (filter: BriefFilter) => void;
  onEdit: (questionId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const search = query.trim().toLowerCase();
  const narrowing = filter !== "all" || Boolean(search);
  const { counts } = model;
  // Same measure as the sidebar and header, so the numbers always agree.
  const percent = client.progress.percent;

  function matches(row: BriefRow) {
    if (filter === "missing" && row.status !== "missing") return false;
    if (filter === "follow-up" && row.status !== "follow-up") return false;
    if (
      filter === "answered" &&
      row.status !== "answered" &&
      row.status !== "not-applicable"
    ) {
      return false;
    }
    if (filter === "agency" && !row.agencyAt) return false;
    if (!search) return true;
    return [
      row.question.id,
      row.question.label,
      row.pageTitle,
      formatQuestionAnswer(row.question, row.answer),
    ]
      .join(" ")
      .toLowerCase()
      .includes(search);
  }

  const phases = model.phases
    .map((phase) => ({ ...phase, visibleRows: phase.rows.filter(matches) }))
    .filter((phase) => !narrowing || phase.visibleRows.length);
  const optionalTopics = model.phases
    .flatMap((phase) => phase.optionalTopics)
    .map((topic) => ({
      ...topic,
      provided: topic.rows.filter((row) => row.status !== "optional").length,
      // Blank optional rows never match "Not answered", so they drop out there.
      visibleRows: topic.rows.filter(matches),
    }))
    .filter((topic) => topic.visibleRows.length);
  const inactive = model.inactive
    .map((page) => ({ ...page, visibleRows: page.rows.filter(matches) }))
    .filter((page) => page.visibleRows.length);

  const filters: { value: BriefFilter; label: string; count: number; tone?: string }[] = [
    { value: "all", label: "All questions", count: counts.total },
    { value: "missing", label: "Not answered", count: counts.missing, tone: TONE_TEXT.warning },
    { value: "follow-up", label: "Needs follow-up", count: counts.followUp, tone: TONE_TEXT.info },
    { value: "answered", label: "Answered", count: counts.answered, tone: TONE_TEXT.success },
    { value: "agency", label: "Added by agency", count: counts.agency, tone: TONE_TEXT.agency },
  ];

  const nothingToShow =
    !phases.length && !optionalTopics.length && !inactive.length;

  return (
    <div className="flex flex-col gap-4">
      {!model.started ? (
        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
          <SparklesIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-medium">This client hasn&apos;t started onboarding yet</p>
            <p className="text-sky-800 dark:text-sky-200">
              You can fill in anything you already know — from a call, email or
              proposal. They&apos;ll see your answers prefilled when they open
              onboarding, and they still confirm and submit it themselves.
            </p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">Onboarding brief</p>
              <p className="font-heading text-2xl font-semibold tracking-tight">
                {counts.missing || counts.followUp ? (
                  <>
                    {counts.missing ? `${counts.missing} not answered` : null}
                    {counts.missing && counts.followUp ? " · " : null}
                    {counts.followUp ? `${counts.followUp} need follow-up` : null}
                  </>
                ) : (
                  "Every question has an answer"
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {client.draft
                  ? client.draft.status === "submitted"
                    ? `Submitted by the client ${relativeTime(client.draft.submittedAt)} · last change ${relativeTime(client.draft.updatedAt)}`
                    : `Not submitted yet · last change ${relativeTime(client.draft.updatedAt)}`
                  : "Nothing saved yet"}
              </p>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-3xl font-semibold tabular-nums">{percent}%</span>
              <span className="text-xs text-muted-foreground">complete</span>
            </div>
          </div>
          <MiniProgress value={percent} />

          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Show questions"
              className="flex flex-wrap gap-1.5"
            >
              {filters.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={filter === option.value}
                  onClick={() => onFilterChange(option.value)}
                  disabled={option.value !== "all" && !option.count}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40",
                    filter === option.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background hover:bg-muted",
                  )}
                >
                  {option.label}
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      filter !== option.value && option.tone,
                    )}
                  >
                    {option.count}
                  </span>
                </button>
              ))}
            </div>
            <div className="relative lg:w-64">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search questions or answers"
                aria-label="Search the brief"
                className="pl-8"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {nothingToShow ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <CheckIcon className="size-5 text-muted-foreground" />
            <p className="text-sm font-medium">Nothing matches</p>
            <p className="text-sm text-muted-foreground">
              Try another filter or clear the search.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setQuery("");
                onFilterChange("all");
              }}
            >
              Show all questions
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {phases.map((phase) => {
        const open =
          narrowing ||
          (expanded[phase.id] ??
            (phase.counts.missing > 0 || phase.counts.followUp > 0));
        const complete = !phase.counts.missing && !phase.counts.followUp;
        return (
          <section
            key={phase.id}
            id={`phase-${phase.id}`}
            className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() =>
                setExpanded((current) => ({ ...current, [phase.id]: !open }))
              }
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  complete
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-muted text-foreground",
                )}
              >
                {complete ? <CheckIcon className="size-4" /> : phase.number}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{phase.title}</span>
                <span className="text-xs text-muted-foreground">
                  {phase.counts.answered} of {phase.counts.total} answered
                  {phase.service ? " · project-specific questions" : ""}
                </span>
              </span>
              <span className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                {phase.counts.missing ? (
                  <StatusPill tone="warning">{phase.counts.missing} not answered</StatusPill>
                ) : null}
                {phase.counts.followUp ? (
                  <StatusPill tone="info">{phase.counts.followUp} follow-up</StatusPill>
                ) : null}
                {complete ? <StatusPill tone="success">Complete</StatusPill> : null}
              </span>
              <ChevronDownIcon
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform",
                  open && "rotate-180",
                )}
              />
            </button>
            {open ? (
              <div className="flex flex-col divide-y border-t">
                {phase.visibleRows.map((row) => (
                  <QuestionRow key={row.question.id} row={row} onEdit={onEdit} />
                ))}
              </div>
            ) : null}
          </section>
        );
      })}

      {optionalTopics.length ? (
        <CollapsibleCard
          title="Optional extra details"
          description={`${model.counts.optionalProvided} of ${model.counts.optionalTotal} provided. Blank extras never count as missing.`}
          forceOpen={Boolean(search) || filter === "answered" || filter === "agency"}
        >
          {optionalTopics.map((topic) => (
            <details key={topic.id} className="group border-t first:border-t-0" open={Boolean(search) || undefined}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm hover:bg-muted/40">
                <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                <span className="flex-1 font-medium">{topic.title}</span>
                <span className="text-xs text-muted-foreground">
                  {topic.provided ? `${topic.provided} provided` : "Nothing added"}
                </span>
              </summary>
              <div className="flex flex-col divide-y border-t bg-muted/10">
                {topic.visibleRows.map((row) => (
                  <QuestionRow key={row.question.id} row={row} onEdit={onEdit} />
                ))}
              </div>
            </details>
          ))}
        </CollapsibleCard>
      ) : null}

      {inactive.length ? (
        <CollapsibleCard
          title="Answers from workflows no longer in this brief"
          description="Kept in the database, but hidden from the client because that workflow is no longer selected."
          forceOpen={Boolean(search)}
        >
          {inactive.map((page) => (
            <div key={page.id} className="border-t first:border-t-0">
              <p className="bg-muted/30 px-4 py-2 text-xs font-medium text-muted-foreground">
                {page.title}
              </p>
              <div className="flex flex-col divide-y">
                {page.visibleRows.map((row) => (
                  <QuestionRow key={row.question.id} row={row} onEdit={onEdit} />
                ))}
              </div>
            </div>
          ))}
        </CollapsibleCard>
      ) : null}

      {client.draft ? <WorkflowCard client={client} /> : null}

      {client.draft ? (
        <p className="text-center text-xs text-muted-foreground">
          Questionnaire version {client.questionnaire.version}
          {client.questionnaire.customized ? " (customised for this client)" : ""} ·
          brief record updated {formatDateTime(client.draft.updatedAt)}
        </p>
      ) : null}
    </div>
  );
}

function CollapsibleCard({
  title,
  description,
  forceOpen,
  children,
}: {
  title: string;
  description: string;
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const [openState, setOpen] = useState(false);
  const open = forceOpen || openState;
  return (
    <section className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{title}</span>
          <span className="text-xs text-muted-foreground">{description}</span>
        </span>
        <ChevronDownIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? <div className="border-t">{children}</div> : null}
    </section>
  );
}

const ROW_ACCENT: Record<BriefRow["status"], string> = {
  missing: "border-l-amber-400 bg-amber-50/60 dark:bg-amber-500/5",
  "follow-up": "border-l-sky-400 bg-sky-50/50 dark:bg-sky-500/5",
  answered: "border-l-transparent",
  "not-applicable": "border-l-transparent",
  optional: "border-l-transparent",
};

function QuestionRow({
  row,
  onEdit,
}: {
  row: BriefRow;
  onEdit: (questionId: string) => void;
}) {
  const { question, answer, status } = row;
  const empty = status === "missing" || status === "optional";
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-l-[3px] px-4 py-3 sm:flex-row sm:items-start sm:gap-4",
        ROW_ACCENT[status],
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="text-sm font-medium text-foreground">{question.label}</h4>
          {row.required && status === "missing" ? (
            <StatusPill tone="warning" icon={<CircleAlertIcon />}>
              Required
            </StatusPill>
          ) : null}
          {status === "follow-up" ? (
            answer && answer.state !== "answered" ? (
              <AnswerStateBadge state={answer.state} />
            ) : (
              <StatusPill tone="info" icon={<HelpCircleIcon />}>
                Needs follow-up
              </StatusPill>
            )
          ) : null}
          {status === "not-applicable" ? (
            <StatusPill tone="neutral">Not applicable</StatusPill>
          ) : null}
          {row.agencyAt ? (
            <StatusPill tone="agency" title={`Added by the agency ${relativeTime(row.agencyAt)}`}>
              Added by agency
            </StatusPill>
          ) : null}
        </div>
        {status === "not-applicable" ? (
          answer?.detail ? (
            <p className="text-sm text-muted-foreground">{answer.detail}</p>
          ) : null
        ) : (
          <AnswerValue
            question={question}
            answer={answer}
            emptyLabel={status === "optional" ? "Not provided" : "Not answered yet"}
          />
        )}
      </div>
      <div className="flex shrink-0 sm:pt-0.5">
        {row.clientOnly ? (
          <span
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
            title="For security, only the client can provide or change this."
          >
            <LockIcon className="size-3.5" aria-hidden />
            Client provides this
          </span>
        ) : empty ? (
          <Button
            size="sm"
            variant={status === "missing" ? "default" : "outline"}
            onClick={() => onEdit(question.id)}
            aria-label={`Add an answer: ${question.label}`}
          >
            <PlusIcon data-icon="inline-start" />
            Add answer
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onEdit(question.id)}
            aria-label={`Edit answer: ${question.label}`}
          >
            <PencilIcon data-icon="inline-start" />
            Edit
          </Button>
        )}
      </div>
    </div>
  );
}

function WorkflowCard({ client }: { client: ClientDetail }) {
  const updateExtraModules = useMutation(api.clients.updateExtraModules);
  const toast = useToastManager();
  const definition = client.questionnaire.definition;
  const extras = client.draft?.extraModules ?? [];
  const answers = client.draft?.answers ?? {};
  const automatic = createQuestionnaire(definition).getSelectedModules(answers, []);
  const [adding, setAdding] = useState("");
  const [saving, setSaving] = useState(false);
  const available = getModulePages(definition).filter(
    (page) => !automatic.includes(page.id) && !extras.includes(page.id),
  );

  async function save(next: string[]) {
    setSaving(true);
    try {
      await updateExtraModules({
        authUserId: client.authUserId,
        extraModules: next,
        questionnaireVersion: client.questionnaire.version,
      });
      toast.add({
        title: "Workflows updated",
        description: "The client's questions now include the selected workflows.",
        type: "success",
      });
      return true;
    } catch (error) {
      toast.add({
        title: "Couldn't update workflows",
        description: errorMessage(error),
        type: "error",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <WorkflowIcon className="size-4" />
          Project workflows
        </CardTitle>
        <CardDescription>
          Each workflow adds its own questions to this brief. Most are picked
          automatically from the client&apos;s answers — add one only when the
          agreed scope needs it.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {automatic.map((id) => (
            <span key={id} className="rounded-md bg-muted px-2 py-1 text-sm">
              {moduleTitle(definition, id)}
            </span>
          ))}
          {extras.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-md bg-violet-50 py-1 pr-1 pl-2 text-sm text-violet-800 dark:bg-violet-500/10 dark:text-violet-200"
            >
              {moduleTitle(definition, id)}
              <span className="text-xs opacity-70">· added by agency</span>
              <button
                type="button"
                aria-label={`Remove ${moduleTitle(definition, id)}`}
                disabled={saving}
                onClick={() => save(extras.filter((item) => item !== id))}
                className="rounded p-0.5 hover:bg-violet-100 dark:hover:bg-violet-500/20"
              >
                <XIcon className="size-3.5" />
              </button>
            </span>
          ))}
          {!automatic.length && !extras.length ? (
            <span className="text-sm text-muted-foreground">
              No workflows yet — they appear once the client describes the work.
            </span>
          ) : null}
        </div>
        {available.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              value={adding}
              onChange={(event) => setAdding(event.target.value)}
              className="w-full sm:w-72"
              aria-label="Workflow to add"
            >
              <NativeSelectOption value="">Choose a workflow to add…</NativeSelectOption>
              {available.map((page) => (
                <NativeSelectOption key={page.id} value={page.id}>
                  {page.title}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button
              size="sm"
              variant="outline"
              disabled={!adding || saving}
              onClick={async () => {
                if (adding && (await save([...extras, adding]))) setAdding("");
              }}
            >
              Add workflow
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CircleDashedIcon,
  FileTextIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { cn } from "cn";
import type { ClientDetail, ClientTab } from "@/lib/admin/types";
import type { BriefFilter } from "@/components/admin/brief-panel";
import type { BriefModel } from "@/lib/admin/brief-model";
import { findQuestion, isClientOnlyQuestion } from "@/lib/admin/brief-model";
import { getOptionLabel, isAnswerEmpty } from "@/lib/onboarding/engine";
import type { Answer, Question } from "@/lib/onboarding/types";
import {
  formatDay,
  formatMoney,
  relativeTime,
  titleCase,
} from "@/lib/admin/format";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MiniProgress } from "@/components/admin/admin-ui";
import {
  DocumentStatusBadge,
  ProjectStatusBadge,
  StatusPill,
  TONE_DOT,
  TONE_TEXT,
  type Tone,
} from "@/components/admin/status-badges";

type Check = ClientDetail["checks"][number];

/** Brief checks that point at specific questions, so "Add answer" opens the right one. */
const CHECK_QUESTIONS: Record<string, string[]> = {
  contact: ["P01.1", "P01.3"],
  business: ["P03.1"],
  offer: ["P04.1", "P05.1"],
  goals: ["P06.2", "P06.3"],
  process: ["P07.2"],
  priorities: ["P08.3"],
  brand: ["P10.1"],
  approval: ["P13.1"],
};

const GROUPS: { key: Check["group"]; title: string }[] = [
  { key: "Brief", title: "Onboarding brief" },
  { key: "Commercial", title: "Agreement & billing" },
  { key: "Delivery", title: "Delivery" },
  { key: "Account", title: "Client account" },
  { key: "Files", title: "Files" },
];

const PROFILE: { id: string; label: string }[] = [
  { id: "P01.2", label: "Business name" },
  { id: "P01.1", label: "Contact person" },
  { id: "P01.3", label: "Project email" },
  { id: "P01.4", label: "Phone" },
  { id: "P02.1", label: "Their role" },
  { id: "P02.2", label: "Location" },
  { id: "P02.3", label: "Prefers to talk by" },
  { id: "P03.2", label: "Industry" },
  { id: "P03.3", label: "Business stage" },
  { id: "P03.1", label: "What they do" },
  { id: "P08.1", label: "Work requested" },
];

export function OverviewPanel({
  client,
  model,
  onNavigate,
  onEdit,
  onEditProject,
}: {
  client: ClientDetail;
  model: BriefModel;
  onNavigate: (tab: ClientTab, briefFilter?: BriefFilter) => void;
  onEdit: (questionId: string) => void;
  onEditProject: () => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-4">
        <TodoCard
          client={client}
          model={model}
          onNavigate={onNavigate}
          onEdit={onEdit}
          onEditProject={onEditProject}
        />
        <ProfileCard client={client} onEdit={onEdit} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <DeliveryCard client={client} onNavigate={onNavigate} onEditProject={onEditProject} />
        <AgreementCard client={client} onNavigate={onNavigate} />
        <FilesCard client={client} onNavigate={onNavigate} />
        <ActivityCard client={client} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

type TodoItem = {
  id: string;
  label: string;
  detail: string;
  tone: Tone;
  done: boolean;
  action?: { label: string; run: () => void; primary?: boolean };
  waiting?: string;
};

function TodoCard({
  client,
  model,
  onNavigate,
  onEdit,
  onEditProject,
}: {
  client: ClientDetail;
  model: BriefModel;
  onNavigate: (tab: ClientTab, briefFilter?: BriefFilter) => void;
  onEdit: (questionId: string) => void;
  onEditProject: () => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const answers = client.draft?.answers ?? {};

  function toItem(check: Check): TodoItem {
    const done = check.status === "complete";
    const base: TodoItem = {
      id: check.id,
      label: check.label,
      detail: check.detail,
      tone: done ? "success" : check.status === "missing" ? "warning" : "info",
      done,
    };
    if (done) return base;
    if (check.id === "follow-ups") {
      return {
        ...base,
        action: { label: "Review", run: () => onNavigate("brief", "follow-up") },
      };
    }
    if (check.id === "email-verified") {
      return { ...base, waiting: "Waiting on client" };
    }
    const questionIds = CHECK_QUESTIONS[check.id];
    if (questionIds) {
      const gaps = questionIds
        .map((id) => findQuestion(client, id)?.question)
        .filter((question): question is Question => Boolean(question))
        .filter((question) => isAnswerEmpty(answers[question.id]) || check.id === "brand");
      const editable = gaps.find((question) => !isClientOnlyQuestion(question));
      if (editable) {
        return {
          ...base,
          action: { label: "Add answer", run: () => onEdit(editable.id), primary: true },
        };
      }
      if (gaps.length) return { ...base, waiting: "Client provides this" };
      return { ...base, action: { label: "Open brief", run: () => onNavigate("brief") } };
    }
    if (check.id === "project" || check.id === "next-step" || check.id === "dates") {
      return { ...base, action: { label: "Edit project", run: onEditProject } };
    }
    return {
      ...base,
      action: { label: `Open ${check.tab}`, run: () => onNavigate(check.tab) },
    };
  }

  const items = client.checks.map((check) => ({ check, item: toItem(check) }));
  const openCount = items.filter(({ item }) => !item.done).length;
  const doneCount = items.length - openCount;

  const briefGap: TodoItem | null = model.counts.missing
    ? {
        id: "brief-gaps",
        label: `${model.counts.missing} question${model.counts.missing === 1 ? "" : "s"} not answered`,
        detail: model.started
          ? "Fill in what you already know, or remind the client to finish onboarding."
          : "The client hasn't started onboarding. You can fill in what you already know.",
        tone: "warning",
        done: false,
        action: {
          label: "Show them",
          run: () => onNavigate("brief", "missing"),
          primary: true,
        },
      }
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>What&apos;s left to do</CardTitle>
        <CardDescription>
          {openCount
            ? `${doneCount} of ${items.length} checks complete. Items are grouped by where you fix them.`
            : "Everything we track for this client is complete."}
        </CardDescription>
        <CardAction>
          <span className="text-2xl font-semibold tabular-nums">
            {client.completeness.percent}%
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <MiniProgress value={client.completeness.percent} />
        {GROUPS.map((group) => {
          const groupItems = items
            .filter(({ check }) => check.group === group.key)
            .map(({ item }) => item);
          const open = [
            ...(group.key === "Brief" && briefGap ? [briefGap] : []),
            ...groupItems.filter((item) => !item.done),
          ];
          const done = groupItems.filter((item) => item.done);
          if (!open.length && !(showDone && done.length)) return null;
          return (
            <section key={group.key} className="flex flex-col gap-1">
              <h3 className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {group.title}
                {open.length ? (
                  <span className="rounded-full bg-muted px-1.5 text-[11px] text-foreground tabular-nums">
                    {open.length}
                  </span>
                ) : null}
              </h3>
              <ul className="flex flex-col">
                {open.map((item) => (
                  <TodoRow key={item.id} item={item} />
                ))}
                {showDone ? done.map((item) => <TodoRow key={item.id} item={item} />) : null}
              </ul>
            </section>
          );
        })}
        {!openCount && !briefGap && !showDone ? (
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
            <CheckCircle2Icon className="size-4" />
            Nothing is missing. Keep the next step and progress up to date.
          </p>
        ) : null}
        {doneCount ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => setShowDone(!showDone)}
          >
            {showDone ? "Hide completed checks" : `Show ${doneCount} completed checks`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function TodoRow({ item }: { item: TodoItem }) {
  const Icon = item.done
    ? CheckCircle2Icon
    : item.tone === "warning"
      ? CircleAlertIcon
      : CircleDashedIcon;
  return (
    <li className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/40">
      <Icon className={cn("mt-0.5 size-4 shrink-0", TONE_TEXT[item.tone])} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "text-sm font-medium",
            item.done && "text-muted-foreground line-through decoration-muted-foreground/40",
          )}
        >
          {item.label}
        </span>
        {!item.done ? (
          <span className="text-sm text-muted-foreground">{item.detail}</span>
        ) : null}
      </div>
      {item.action ? (
        <Button
          size="sm"
          variant={item.action.primary ? "default" : "outline"}
          onClick={item.action.run}
          className="shrink-0"
        >
          {item.action.label}
        </Button>
      ) : item.waiting ? (
        <span className="shrink-0 self-center text-xs text-muted-foreground">
          {item.waiting}
        </span>
      ) : null}
    </li>
  );
}

function compactAnswer(question: Question, answer: Answer | undefined) {
  if (!answer) return "";
  if (answer.state !== "answered") return "";
  const value = answer.value;
  if (typeof value === "string") return getOptionLabel(question, value).trim();
  if (Array.isArray(value)) {
    return value.filter(Boolean).map((item) => getOptionLabel(question, item)).join(", ");
  }
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Confirmed" : "";
  return Object.values(value).filter((item) => item.trim()).join(" · ");
}

function ProfileCard({
  client,
  onEdit,
}: {
  client: ClientDetail;
  onEdit: (questionId: string) => void;
}) {
  const answers = client.draft?.answers ?? {};
  const facts = PROFILE.flatMap((fact) => {
    const found = findQuestion(client, fact.id);
    if (!found) return [];
    const answer = answers[fact.id];
    const text = compactAnswer(found.question, answer);
    const state = answer && answer.state !== "answered" ? answer.state : null;
    return [{ ...fact, question: found.question, text, state }];
  });
  const missing = facts.filter((fact) => !fact.text && !fact.state).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Client profile</CardTitle>
        <CardDescription>
          Key facts from the onboarding brief.
          {missing ? ` ${missing} not provided yet.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-x-6 sm:grid-cols-2">
          {facts.map((fact) => (
            <div
              key={fact.id}
              className={cn(
                "flex min-w-0 flex-col gap-0.5 border-b py-2.5",
                fact.id === "P03.1" && "sm:col-span-2",
              )}
            >
              <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              <dd className="flex min-w-0 items-start justify-between gap-2 text-sm">
                {fact.text ? (
                  <span className={cn("min-w-0 break-words", fact.id === "P03.1" && "line-clamp-3")}>
                    {fact.text}
                  </span>
                ) : fact.state ? (
                  <span className={TONE_TEXT.info}>
                    {fact.state === "not-applicable" ? "Not applicable" : "Client unsure — follow up"}
                  </span>
                ) : (
                  <span className={cn("font-medium", TONE_TEXT.warning)}>Not provided</span>
                )}
                {!fact.text ? (
                  isClientOnlyQuestion(fact.question) ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
                      title="Only the client can provide this."
                    >
                      <LockIcon className="size-3" /> Client
                    </span>
                  ) : (
                    <Button
                      size="xs"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => onEdit(fact.id)}
                    >
                      <PlusIcon data-icon="inline-start" />
                      Add
                    </Button>
                  )
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">
          Sign-in account: {client.user?.email ?? "account removed"}
          {client.user
            ? client.user.emailVerified
              ? " · email verified"
              : " · email not verified yet"
            : ""}
        </p>
      </CardContent>
    </Card>
  );
}

function SideCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; run: () => void };
  children: ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action ? (
          <CardAction>
            <Button size="xs" variant="ghost" onClick={action.run}>
              {action.label}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

function DeliveryCard({
  client,
  onNavigate,
  onEditProject,
}: {
  client: ClientDetail;
  onNavigate: (tab: ClientTab) => void;
  onEditProject: () => void;
}) {
  const project = client.project;
  if (!project) {
    return (
      <SideCard title="Delivery">
        <p className="text-sm text-muted-foreground">
          No project record yet. Create one to show the client their progress
          and next step.
        </p>
        <Button size="sm" className="self-start" onClick={onEditProject}>
          <PlusIcon data-icon="inline-start" />
          Create project
        </Button>
      </SideCard>
    );
  }
  const done = client.stages.filter((stage) => stage.status === "complete").length;
  return (
    <SideCard title="Delivery" action={{ label: "Manage", run: () => onNavigate("delivery") }}>
      <div className="flex items-center justify-between gap-2">
        <ProjectStatusBadge status={project.status} />
        <span className="text-xl font-semibold tabular-nums">{client.deliveryAverage}%</span>
      </div>
      <MiniProgress value={client.deliveryAverage} />
      <p className="text-xs text-muted-foreground">
        {client.stages.length
          ? `${done} of ${client.stages.length} stages done${project.currentStage ? ` · now: ${project.currentStage}` : ""}`
          : "No stages set up yet"}
      </p>
      <div className="rounded-lg bg-muted/50 p-3">
        <p className="text-xs text-muted-foreground">Next step for the client</p>
        {project.nextStepTitle ? (
          <>
            <p className="text-sm font-medium">{project.nextStepTitle}</p>
            {project.nextStepDetail ? (
              <p className="text-sm text-muted-foreground">{project.nextStepDetail}</p>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            onClick={onEditProject}
            className={cn("flex items-center gap-1 text-sm font-medium", TONE_TEXT.warning)}
          >
            <PencilIcon className="size-3.5" />
            Not set — add one
          </button>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarDaysIcon className="size-3.5" />
        {project.startDate || project.targetDate
          ? `${project.startDate ? formatDay(project.startDate) : "No start date"} → ${project.targetDate ? formatDay(project.targetDate) : "no target date"}`
          : "Dates not planned yet"}
      </p>
    </SideCard>
  );
}

function AgreementCard({
  client,
  onNavigate,
}: {
  client: ClientDetail;
  onNavigate: (tab: ClientTab) => void;
}) {
  const engagement = client.engagement;
  const rows = [
    { label: "Signed agreement", ok: Boolean(engagement?.signedAgreementRef) },
    { label: "40% advance verified", ok: Boolean(engagement?.advancePaymentRef) },
    {
      label: "Scope & fees",
      ok: Boolean(engagement?.scope.length && engagement.currency),
    },
    {
      label: "Billing details",
      ok: Boolean(engagement?.legalName && engagement.billingEmail),
    },
  ];
  return (
    <SideCard
      title="Agreement & billing"
      action={{ label: "Open", run: () => onNavigate("agreement") }}
    >
      {engagement ? (
        <p className="text-sm">
          <span className="font-medium">{engagement.plan || "No plan"}</span>
          <span className="text-muted-foreground">
            {" · "}
            {formatMoney(engagement.currency, engagement.setupFee)} setup
            {engagement.recurringFee
              ? ` + ${formatMoney(engagement.currency, engagement.recurringFee)}/mo`
              : ""}
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">No agreement recorded yet.</p>
      )}
      <ul className="flex flex-col gap-1.5">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-2 text-sm">
            <span>{row.label}</span>
            {row.ok ? (
              <StatusPill tone="success">Done</StatusPill>
            ) : (
              <StatusPill tone="warning">Missing</StatusPill>
            )}
          </li>
        ))}
      </ul>
    </SideCard>
  );
}

function FilesCard({
  client,
  onNavigate,
}: {
  client: ClientDetail;
  onNavigate: (tab: ClientTab) => void;
}) {
  const toReview = client.documents.filter((document) => document.status === "received").length;
  return (
    <SideCard
      title="Files"
      action={client.documents.length ? { label: "View all", run: () => onNavigate("files") } : undefined}
    >
      {client.documents.length ? (
        <>
          <p className="text-xs text-muted-foreground">
            {client.documents.length} file{client.documents.length === 1 ? "" : "s"}
            {toReview ? ` · ${toReview} waiting for review` : " · all reviewed"}
          </p>
          <ul className="flex flex-col gap-2">
            {client.documents.slice(0, 3).map((document) => (
              <li key={document.id} className="flex items-center gap-2.5">
                <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{document.fileName}</p>
                  <p className="text-xs text-muted-foreground">
                    {titleCase(document.category)} · {relativeTime(document.uploadedAt)}
                  </p>
                </div>
                <DocumentStatusBadge status={document.status} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          The client hasn&apos;t uploaded any files yet.
        </p>
      )}
    </SideCard>
  );
}

function ActivityCard({
  client,
  onNavigate,
}: {
  client: ClientDetail;
  onNavigate: (tab: ClientTab) => void;
}) {
  const items = client.activity.slice(0, 4);
  return (
    <SideCard
      title="Recent activity"
      action={{ label: "Timeline", run: () => onNavigate("activity") }}
    >
      {items.length ? (
        <ol className="flex flex-col gap-2.5">
          {items.map((item) => (
            <li key={item.id} className="flex gap-2.5">
              <span
                className={cn(
                  "mt-1.5 size-2 shrink-0 rounded-full",
                  item.actor === "agency" ? TONE_DOT.agency : TONE_DOT.neutral,
                )}
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-sm">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  {titleCase(item.actor)} ·{" "}
                  {relativeTime(item.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No activity yet.</p>
      )}
    </SideCard>
  );
}

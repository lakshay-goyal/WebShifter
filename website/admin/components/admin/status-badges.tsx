import type { ReactNode } from "react";
import { cn } from "cn";
import type { AnswerState } from "@/lib/onboarding/types";

/**
 * One colour vocabulary for the whole dashboard:
 * success = done, warning = missing or waiting, info = needs a follow-up,
 * danger = blocked, agency = supplied by the agency, neutral = informational.
 */
export type Tone = "success" | "warning" | "info" | "danger" | "agency" | "neutral";

export const TONE_PILL: Record<Tone, string> = {
  success:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20",
  warning:
    "bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20",
  info: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20",
  danger:
    "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20",
  agency:
    "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/20",
  neutral: "bg-muted text-muted-foreground ring-foreground/10",
};

export const TONE_TEXT: Record<Tone, string> = {
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  info: "text-sky-600 dark:text-sky-400",
  danger: "text-red-600 dark:text-red-400",
  agency: "text-violet-600 dark:text-violet-400",
  neutral: "text-muted-foreground",
};

export const TONE_DOT: Record<Tone, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  info: "bg-sky-500",
  danger: "bg-red-500",
  agency: "bg-violet-500",
  neutral: "bg-muted-foreground/40",
};

export function StatusPill({
  tone,
  icon,
  children,
  className,
  title,
}: {
  tone: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap ring-1 ring-inset [&>svg]:size-3 [&>svg]:shrink-0",
        TONE_PILL[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function briefTone(status: "draft" | "submitted" | null): Tone {
  if (status === "submitted") return "success";
  if (status === "draft") return "warning";
  return "neutral";
}

export function BriefStatusBadge({
  status,
  percent,
}: {
  status: "draft" | "submitted" | null;
  percent?: number;
}) {
  if (status === "submitted") {
    return <StatusPill tone="success">Onboarding submitted</StatusPill>;
  }
  if (status === "draft") {
    return (
      <StatusPill tone="warning">
        Onboarding in progress{percent !== undefined ? ` · ${percent}%` : ""}
      </StatusPill>
    );
  }
  return <StatusPill tone="neutral">Onboarding not started</StatusPill>;
}

export const PROJECT_STATUS_LABEL = {
  planning: "Planning",
  "in-progress": "In progress",
  blocked: "Blocked",
  complete: "Complete",
} as const;

export function ProjectStatusBadge({
  status,
}: {
  status: "planning" | "in-progress" | "blocked" | "complete" | null;
}) {
  if (!status) return <StatusPill tone="neutral">No project yet</StatusPill>;
  const tone: Tone =
    status === "complete"
      ? "success"
      : status === "blocked"
        ? "danger"
        : status === "in-progress"
          ? "info"
          : "neutral";
  return <StatusPill tone={tone}>Project: {PROJECT_STATUS_LABEL[status].toLowerCase()}</StatusPill>;
}

export function StageStatusBadge({
  status,
}: {
  status: "upcoming" | "in-progress" | "complete" | "blocked";
}) {
  if (status === "complete") return <StatusPill tone="success">Complete</StatusPill>;
  if (status === "blocked") return <StatusPill tone="danger">Needs attention</StatusPill>;
  if (status === "in-progress") return <StatusPill tone="info">In progress</StatusPill>;
  return <StatusPill tone="neutral">Upcoming</StatusPill>;
}

export const DOCUMENT_STATUS_LABEL = {
  received: "New · not reviewed",
  reviewed: "Reviewed",
  "needs-update": "Needs a new version",
  approved: "Approved",
} as const;

export function DocumentStatusBadge({
  status,
}: {
  status: "received" | "reviewed" | "needs-update" | "approved";
}) {
  const tone: Tone =
    status === "approved"
      ? "success"
      : status === "needs-update"
        ? "danger"
        : status === "reviewed"
          ? "info"
          : "warning";
  return <StatusPill tone={tone}>{DOCUMENT_STATUS_LABEL[status]}</StatusPill>;
}

export function AnswerStateBadge({ state }: { state: AnswerState }) {
  if (state === "answered") return <StatusPill tone="success">Answered</StatusPill>;
  if (state === "help") return <StatusPill tone="info">Needs discussion</StatusPill>;
  if (state === "not-applicable") return <StatusPill tone="neutral">Not applicable</StatusPill>;
  if (state === "deferred") return <StatusPill tone="info">Will provide later</StatusPill>;
  return <StatusPill tone="info">Not sure yet</StatusPill>;
}

export function PlanBadge({ plan }: { plan: string | null }) {
  if (!plan) return <StatusPill tone="neutral">No plan set</StatusPill>;
  return <StatusPill tone="neutral">{plan} plan</StatusPill>;
}

"use client";

import Link from "next/link";
import {
  ClipboardListIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import type { ClientRow } from "@/lib/admin/types";
import { initials, relativeTime } from "@/lib/admin/format";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "cn";
import { SignOutButton } from "@/components/sign-out-button";
import { MiniProgress } from "@/components/admin/admin-ui";
import { PROJECT_STATUS_LABEL, TONE_DOT, TONE_TEXT, type Tone } from "@/components/admin/status-badges";

export type ClientFilter =
  | "all"
  | "attention"
  | "onboarding"
  | "active"
  | "complete";

export const CLIENT_FILTERS: { value: ClientFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "attention", label: "Needs attention" },
  { value: "onboarding", label: "Onboarding open" },
  { value: "active", label: "In delivery" },
  { value: "complete", label: "Completed" },
];

export function ClientSidebar({
  admin,
  clients,
  totalCount,
  selectedId,
  onSelect,
  query,
  onQueryChange,
  filter,
  onFilterChange,
  counts,
}: {
  admin: { name: string; email: string };
  clients: ClientRow[];
  totalCount: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  query: string;
  onQueryChange: (value: string) => void;
  filter: ClientFilter;
  onFilterChange: (filter: ClientFilter) => void;
  counts: Record<ClientFilter, number>;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <UsersIcon className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">Agency Desk</p>
          <p className="truncate text-xs text-muted-foreground">
            {totalCount} client{totalCount === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <nav className="flex flex-col gap-0.5 px-2" aria-label="Admin sections">
        <span className="flex h-9 items-center gap-2 rounded-md bg-sidebar-accent px-2.5 text-sm font-medium">
          <UsersIcon className="size-4" /> Clients
        </span>
        <Link
          href="/dashboard/questionnaires"
          className="flex h-9 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ClipboardListIcon className="size-4" /> Onboarding questions
        </Link>
      </nav>

      <div className="mt-3 flex flex-col gap-2 border-t px-3 pt-3">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search by name, email or plan"
            aria-label="Search clients"
            className="bg-background pl-8"
          />
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter clients">
          {CLIENT_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onFilterChange(option.value)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                filter === option.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              aria-pressed={filter === option.value}
            >
              {option.label}
              <span className="ml-1 tabular-nums opacity-70">{counts[option.value]}</span>
            </button>
          ))}
        </div>
      </div>

      <ScrollArea className="mt-2 min-h-0 flex-1">
        <div className="flex flex-col gap-1 p-2">
          {clients.length ? (
            clients.map((client) => (
              <ClientItem
                key={client.authUserId}
                client={client}
                selected={client.authUserId === selectedId}
                onSelect={() => onSelect(client.authUserId)}
              />
            ))
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <SearchIcon className="size-5 text-muted-foreground" />
              <p className="text-sm font-medium">
                {totalCount ? "No matching clients" : "No client records yet"}
              </p>
              <p className="text-xs text-muted-foreground">
                {totalCount
                  ? "Try a different search or filter."
                  : "Clients appear here once they open the client portal."}
              </p>
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="mt-auto flex items-center gap-2.5 border-t px-3 py-3">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
          {initials(admin.name || admin.email)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium">{admin.name}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {admin.email}
          </p>
        </div>
        <SignOutButton compact />
      </div>
    </div>
  );
}

/** One plain-language line about where the client is. */
function clientStatus(client: ClientRow): { tone: Tone; text: string; progress: number; label: string } {
  const remaining = Math.max(0, client.totalQuestions - client.completedQuestions);
  if (client.briefStatus !== "submitted") {
    return {
      tone: client.briefStatus ? "warning" : "neutral",
      label: "Onboarding",
      text: client.briefStatus
        ? `${remaining} question${remaining === 1 ? "" : "s"} left`
        : "Not started",
      progress: client.briefProgressPercent,
    };
  }
  if (!client.projectStatus) {
    return { tone: "warning", label: "Onboarding", text: "Submitted · no project yet", progress: 100 };
  }
  return {
    tone:
      client.projectStatus === "blocked"
        ? "danger"
        : client.projectStatus === "complete"
          ? "success"
          : "info",
    label: "Delivery",
    text: client.currentStage
      ? `${PROJECT_STATUS_LABEL[client.projectStatus]} · ${client.currentStage}`
      : PROJECT_STATUS_LABEL[client.projectStatus],
    progress: client.deliveryProgressPercent,
  };
}

function ClientItem({
  client,
  selected,
  onSelect,
}: {
  client: ClientRow;
  selected: boolean;
  onSelect: () => void;
}) {
  const status = clientStatus(client);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full flex-col gap-2 rounded-lg border border-transparent p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
        selected ? "border-border bg-background shadow-sm" : "hover:bg-muted/70",
      )}
      aria-current={selected ? "true" : undefined}
    >
      <div className="flex items-start gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
          {initials(client.businessName || client.contactName || client.email)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{client.businessName}</p>
            {client.needsAttention ? (
              <span
                className={cn("shrink-0 text-xs font-medium tabular-nums", TONE_TEXT.warning)}
                title={`To do: ${client.attentionReasons.join(", ")}${client.attentionCount > client.attentionReasons.length ? "…" : ""}`}
              >
                {client.attentionCount} to do
              </span>
            ) : null}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {client.contactName || client.contactEmail || client.email || "No contact yet"}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-1 pl-[42px]">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[status.tone])} aria-hidden />
            <span className="truncate">
              <span className="text-muted-foreground">{status.label}:</span> {status.text}
            </span>
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">{status.progress}%</span>
        </div>
        <MiniProgress value={status.progress} />
        <p className="text-[11px] text-muted-foreground">
          {client.plan ? `${client.plan} · ` : ""}
          {client.updatedAt ? `active ${relativeTime(client.updatedAt)}` : "no activity yet"}
        </p>
      </div>
    </button>
  );
}

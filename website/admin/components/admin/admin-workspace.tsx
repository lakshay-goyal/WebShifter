"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  MenuIcon,
  MessageSquarePlusIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { cn } from "cn";
import type { ClientDetail, ClientTab } from "@/lib/admin/types";
import { CLIENT_TABS } from "@/lib/admin/types";
import { initials, relativeTime } from "@/lib/admin/format";
import { buildBriefModel, findQuestion } from "@/lib/admin/brief-model";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ClientSidebar,
  type ClientFilter,
} from "@/components/admin/client-sidebar";
import { MiniProgress, PanelSkeleton, SidebarSkeleton } from "@/components/admin/admin-ui";
import {
  BriefStatusBadge,
  PlanBadge,
  ProjectStatusBadge,
  TONE_DOT,
  TONE_TEXT,
  type Tone,
} from "@/components/admin/status-badges";
import { OverviewPanel } from "@/components/admin/overview-panel";
import { BriefPanel, type BriefFilter } from "@/components/admin/brief-panel";
import { DeliveryPanel } from "@/components/admin/delivery-panel";
import { AgreementPanel } from "@/components/admin/agreement-panel";
import { FilesPanel } from "@/components/admin/files-panel";
import { ActivityPanel } from "@/components/admin/activity-panel";
import { CopyOnboardingButton } from "@/components/admin/copy-onboarding-button";
import { AnswerDialog } from "@/components/admin/answer-dialog";

type Admin = { name: string; email: string; username?: string | null };

export function AdminWorkspace({ admin }: { admin: Admin }) {
  const clients = useQuery(api.clients.list, {});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<ClientTab>("overview");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ClientFilter>("all");
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeId =
    selectedId && clients?.some((client) => client.authUserId === selectedId)
      ? selectedId
      : (clients?.[0]?.authUserId ?? null);

  const detail = useQuery(
    api.clients.getClient,
    activeId ? { authUserId: activeId } : "skip",
  );

  const counts = useMemo(() => {
    const rows = clients ?? [];
    return {
      all: rows.length,
      attention: rows.filter((client) => client.needsAttention).length,
      onboarding: rows.filter((client) => client.briefStatus !== "submitted").length,
      active: rows.filter(
        (client) =>
          client.projectStatus === "in-progress" ||
          client.projectStatus === "planning",
      ).length,
      complete: rows.filter((client) => client.projectStatus === "complete").length,
    } satisfies Record<ClientFilter, number>;
  }, [clients]);

  const filteredClients = useMemo(() => {
    const rows = clients ?? [];
    const search = query.trim().toLowerCase();
    return rows.filter((client) => {
      if (filter === "attention" && !client.needsAttention) return false;
      if (filter === "onboarding" && client.briefStatus === "submitted") return false;
      if (
        filter === "active" &&
        client.projectStatus !== "in-progress" &&
        client.projectStatus !== "planning"
      ) {
        return false;
      }
      if (filter === "complete" && client.projectStatus !== "complete") {
        return false;
      }
      if (!search) return true;
      return [
        client.businessName,
        client.contactName,
        client.contactEmail,
        client.email,
        client.name,
        client.plan ?? "",
        client.currentStage ?? "",
        client.projectStatus ?? "",
        ...client.selectedWork,
        ...client.selectedModules,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search);
    });
  }, [clients, filter, query]);

  function selectClient(id: string) {
    setSelectedId(id);
    setMobileOpen(false);
  }

  const sidebarProps = {
    admin,
    clients: filteredClients,
    totalCount: clients?.length ?? 0,
    selectedId: activeId,
    onSelect: selectClient,
    query,
    onQueryChange: setQuery,
    filter,
    onFilterChange: setFilter,
    counts,
  };

  return (
    <div className="flex h-svh w-full overflow-hidden bg-muted/20">
      <aside className="hidden w-[320px] shrink-0 border-r lg:block">
        {clients === undefined ? <SidebarSkeleton /> : <ClientSidebar {...sidebarProps} />}
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b bg-background px-4 py-3 lg:hidden">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMobileOpen(true)}
            aria-label="Open client list"
          >
            <MenuIcon />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {detail?.summary.businessName || "Agency Desk"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {clients?.length ?? 0} clients
            </p>
          </div>
        </div>

        {clients === undefined ? (
          <PanelSkeleton />
        ) : clients.length === 0 ? (
          <EmptyWorkspace />
        ) : !activeId ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            Select a client to begin.
          </div>
        ) : detail === undefined ? (
          <PanelSkeleton />
        ) : (
          <ClientWorkspace
            key={detail.authUserId}
            client={detail}
            tab={tab}
            onTabChange={setTab}
          />
        )}
      </main>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[320px] gap-0 p-0 sm:max-w-[320px]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Client list</SheetTitle>
          </SheetHeader>
          <ClientSidebar {...sidebarProps} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ClientWorkspace({
  client,
  tab,
  onTabChange,
}: {
  client: ClientDetail;
  tab: ClientTab;
  onTabChange: (tab: ClientTab) => void;
}) {
  const [projectOpenSignal, setProjectOpenSignal] = useState(0);
  const [briefFilter, setBriefFilter] = useState<BriefFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const model = useMemo(() => buildBriefModel(client), [client]);

  const engagement = client.engagement;
  const agreementChecks = client.checks.filter((check) => check.group === "Commercial");
  const agreementOpen = agreementChecks.filter((check) => check.status !== "complete");
  const filesToReview = client.documents.filter((document) => document.status === "received").length;
  const briefOpen = model.counts.missing + model.counts.followUp;
  const stagesDone = client.stages.filter((stage) => stage.status === "complete").length;

  function navigate(next: ClientTab, filter?: BriefFilter) {
    if (filter) setBriefFilter(filter);
    onTabChange(next);
  }

  function editProject() {
    onTabChange("delivery");
    setProjectOpenSignal((value) => value + 1);
  }

  const editing = editingId ? findQuestion(client, editingId) : null;
  const editingRow = editingId
    ? [...model.phases.flatMap((phase) => [...phase.rows, ...phase.optionalTopics.flatMap((topic) => topic.rows)]),
       ...model.inactive.flatMap((page) => page.rows)].find((row) => row.question.id === editingId)
    : undefined;
  const nextMissingId = editingId
    ? (() => {
        const index = model.missingIds.indexOf(editingId);
        const rest = index >= 0
          ? [...model.missingIds.slice(index + 1), ...model.missingIds.slice(0, index)]
          : model.missingIds;
        return rest.find((id) => id !== editingId) ?? null;
      })()
    : null;

  const contactName = client.summary.contactName || client.user?.name || "";
  const contactEmail = client.summary.contactEmail || client.user?.email || "";

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => onTabChange(value as ClientTab)}
      className="flex min-h-0 flex-1 flex-col gap-0"
    >
      <header className="border-b bg-background px-4 pt-4 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {initials(client.summary.businessName || contactName || "?")}
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="truncate font-heading text-xl font-semibold tracking-tight">
                {client.summary.businessName}
              </h1>
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                {contactName ? <span>{contactName}</span> : null}
                {contactName && contactEmail ? <span aria-hidden>·</span> : null}
                {contactEmail ? (
                  <a href={`mailto:${contactEmail}`} className="hover:text-foreground hover:underline">
                    {contactEmail}
                  </a>
                ) : null}
                {!contactName && !contactEmail ? <span>No contact details yet</span> : null}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <BriefStatusBadge status={client.draft?.status ?? null} />
                <ProjectStatusBadge status={client.project?.status ?? null} />
                <PlanBadge plan={engagement?.plan || null} />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyOnboardingButton client={client} />
            <Button size="sm" variant="outline" onClick={() => onTabChange("activity")}>
              <MessageSquarePlusIcon data-icon="inline-start" />
              Post update
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <SummaryTile
            label="Onboarding"
            value={`${client.progress.percent}%`}
            progress={client.progress.percent}
            tone={briefOpen ? "warning" : "success"}
            detail={
              !model.started
                ? "Not started by the client"
                : briefOpen
                  ? [
                      model.counts.missing ? `${model.counts.missing} not answered` : "",
                      model.counts.followUp ? `${model.counts.followUp} follow-up` : "",
                    ].filter(Boolean).join(" · ")
                  : client.draft?.status === "submitted"
                    ? "Submitted"
                    : "All answered, not submitted"
            }
            onClick={() => navigate("brief", model.counts.missing ? "missing" : "all")}
          />
          <SummaryTile
            label="Agreement"
            value={`${agreementChecks.length - agreementOpen.length}/${agreementChecks.length}`}
            tone={agreementOpen.length ? "warning" : "success"}
            detail={agreementOpen.length ? `Missing: ${agreementOpen.map((check) => check.label.toLowerCase()).join(", ")}` : "Everything recorded"}
            onClick={() => navigate("agreement")}
          />
          <SummaryTile
            label="Delivery"
            value={client.project ? `${client.deliveryAverage}%` : "—"}
            progress={client.project ? client.deliveryAverage : undefined}
            tone={client.project?.status === "blocked" ? "danger" : client.project ? "info" : "neutral"}
            detail={
              client.project
                ? client.stages.length
                  ? `${stagesDone} of ${client.stages.length} stages${client.project.currentStage ? ` · ${client.project.currentStage}` : ""}`
                  : "No stages yet"
                : "No project yet"
            }
            onClick={() => navigate("delivery")}
          />
          <SummaryTile
            label="Files"
            value={String(client.documents.length)}
            tone={filesToReview ? "warning" : "neutral"}
            detail={
              client.documents.length
                ? filesToReview
                  ? `${filesToReview} waiting for review`
                  : `All reviewed · latest ${relativeTime(client.documents[0]?.uploadedAt)}`
                : "Nothing uploaded"
            }
            onClick={() => navigate("files")}
          />
        </div>

        <TabsList variant="line" className="mt-3 w-full justify-start overflow-x-auto">
          {CLIENT_TABS.map((item) => {
            const count =
              item.value === "brief"
                ? briefOpen
                : item.value === "agreement"
                  ? agreementOpen.length
                  : item.value === "files"
                    ? filesToReview
                    : 0;
            return (
              <TabsTrigger key={item.value} value={item.value} className="flex-none px-3">
                {item.label}
                {count ? (
                  <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800 tabular-nums dark:bg-amber-500/15 dark:text-amber-300">
                    {count}
                  </span>
                ) : null}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto w-full max-w-6xl p-4 md:p-6">
          <TabsContent value="overview" className="outline-none">
            <OverviewPanel
              client={client}
              model={model}
              onNavigate={navigate}
              onEdit={setEditingId}
              onEditProject={editProject}
            />
          </TabsContent>
          <TabsContent value="brief" className="outline-none">
            <BriefPanel
              client={client}
              model={model}
              filter={briefFilter}
              onFilterChange={setBriefFilter}
              onEdit={setEditingId}
            />
          </TabsContent>
          <TabsContent value="delivery" className="outline-none">
            <DeliveryPanel
              key={`${client.authUserId}-${projectOpenSignal}`}
              client={client}
              initialProjectOpen={projectOpenSignal > 0}
            />
          </TabsContent>
          <TabsContent value="agreement" className="outline-none">
            <AgreementPanel client={client} />
          </TabsContent>
          <TabsContent value="files" className="outline-none">
            <FilesPanel client={client} />
          </TabsContent>
          <TabsContent value="activity" className="outline-none">
            <ActivityPanel client={client} />
          </TabsContent>
        </div>
      </ScrollArea>

      {editing ? (
        <AnswerDialog
          key={`${client.questionnaire.version}:${editing.question.id}`}
          authUserId={client.authUserId}
          questionnaireVersion={client.questionnaire.version}
          question={editing.question}
          pageTitle={editingRow?.pageTitle ?? editing.pageTitle}
          answer={client.draft?.answers[editing.question.id]}
          agencyAt={editingRow?.agencyAt ?? null}
          briefStarted={model.started}
          nextMissingId={nextMissingId}
          onNext={setEditingId}
          open
          onOpenChange={(open) => {
            if (!open) setEditingId(null);
          }}
        />
      ) : null}
    </Tabs>
  );
}

function SummaryTile({
  label,
  value,
  detail,
  progress,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  detail: string;
  progress?: number;
  tone: Tone;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 flex-col gap-1.5 rounded-lg border bg-background p-3 text-left transition-colors hover:border-foreground/20 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span className={cn("size-2 rounded-full", TONE_DOT[tone])} aria-hidden />
          {label}
        </span>
        <span className="text-base font-semibold tabular-nums">{value}</span>
      </span>
      {progress !== undefined ? <MiniProgress value={progress} /> : null}
      <span
        className={cn(
          "line-clamp-1 text-xs",
          tone === "warning" ? TONE_TEXT.warning : "text-muted-foreground",
        )}
        title={detail}
      >
        {detail}
      </span>
    </button>
  );
}

function EmptyWorkspace() {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <Card className="max-w-md">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <UsersIcon className="size-6" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-heading text-lg font-medium">No clients yet</p>
            <p className="text-sm text-muted-foreground">
              This dashboard reads client briefs, agreements, project progress,
              files, and activity directly from Convex.
            </p>
          </div>
          <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            The admin app must point at the same Convex deployment as the client
            app. If you are using a separate local admin deployment, connect it
            to your client project and reload this page.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            <SparklesIcon data-icon="inline-start" />
            Refresh records
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

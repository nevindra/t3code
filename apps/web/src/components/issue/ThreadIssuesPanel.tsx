import {
  groupIssues,
  holdIssuePages,
  issueTrackerKey,
  type EnvironmentIssueEntry,
  type HeldIssuePage,
} from "@t3tools/client-runtime/issue-list";
import { issueTrackerDetailText } from "@t3tools/client-runtime/state/issue-trackers";
import { issueEntryKey } from "@t3tools/client-runtime/state/issues";
import type {
  EnvironmentId,
  IssueListState,
  IssueScopeRef,
  ProjectId,
  ScopedThreadRef,
} from "@t3tools/contracts";
import { MessageSquareIcon } from "lucide-react";
import { T, useGT, useMessages } from "gt-react";
import { memo, useState } from "react";

import { RelativeTime } from "~/components/RelativeTime";
import {
  IssueGlyph,
  IssueStateGlyph,
  issueTrackerPresentation,
} from "~/components/issue/issuePresentation";
import { PullRequestSearchInput } from "~/components/pullRequest/PullRequestListFilters";
import { pullRequestLabelColor } from "~/components/pullRequest/pullRequestList.logic";
import { PullRequestActorAvatar } from "~/components/pullRequest/pullRequestPresentation";
import { PullRequestsUnavailableState } from "~/components/pullRequest/PullRequestsUnavailableState";
import { Button } from "~/components/ui/button";
import { RefreshIcon } from "~/components/ui/refresh-icon";
import { Skeleton } from "~/components/ui/skeleton";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { cn } from "~/lib/utils";
import { selectThreadRightPanelState, useRightPanelStore } from "~/rightPanelStore";
import { useProjects, useServerConfigs, useThreadShell } from "~/state/entities";
import { useIssueList } from "~/state/issues";
import { useDebouncedValue } from "~/state/queries";

const PAGE_SIZE = 50;
const NO_HELD_PAGES: ReadonlyMap<EnvironmentId, HeldIssuePage> = new Map();
const SKELETON_ROWS = [0, 1, 2, 3, 4, 5];

/** Matches an open issue tab whatever environment or host spelling the tab was opened with. */
function tabKey(issue: { tracker: string; scope: string; key: string }) {
  return `${issue.tracker} ${issue.scope.toLowerCase()} ${issue.key}`;
}

/** The issues of the thread's own project, beside the thread, from every tracker it is bound to. */
export function ThreadIssuesPanel({ threadRef }: { threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const resolve = useMessages();
  const thread = useThreadShell(threadRef);
  const projects = useProjects();
  const capabilities = useServerConfigs().get(threadRef.environmentId)?.environment.capabilities;
  const surfaces = useRightPanelStore(
    (store) => selectThreadRightPanelState(store.byThreadKey, threadRef).surfaces,
  );
  const [state, setState] = useState<IssueListState>("open");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 300);

  const projectId = (thread?.projectId ?? null) as ProjectId | null;
  const readable = projectId !== null && capabilities?.issues === true;
  const targets = readable
    ? [
        {
          environmentId: threadRef.environmentId,
          input: {
            state,
            projectId,
            limit: PAGE_SIZE,
            ...(debouncedQuery ? { query: debouncedQuery } : {}),
          },
        },
      ]
    : [];
  const list = useIssueList(targets);
  // Refreshing a list still loading would cancel it and start over.
  useLiveRefresh(
    () => {
      if (!list.isPending) list.reload();
    },
    { key: JSON.stringify(targets), enabled: readable },
  );

  if (capabilities === undefined) {
    return (
      <PullRequestsUnavailableState
        title={gt`Issues unavailable`}
        error={gt`The thread's environment is not connected.`}
      />
    );
  }
  if (!readable) {
    return (
      <PullRequestsUnavailableState
        title={gt`Issues unavailable`}
        error={
          projectId === null
            ? gt`Open a thread in a project to see its issues.`
            : gt`This server can't list issues. Update T3 Code on it.`
        }
      />
    );
  }

  const held = holdIssuePages(list.answers, NO_HELD_PAGES, JSON.stringify(targets));
  const groups = groupIssues(held, debouncedQuery, projects);
  const rowCount = groups.reduce((count, group) => count + group.rows.length, 0);
  const scopes = [...held.values()]
    .flatMap((page) => page.answer.scopes ?? [])
    .filter((scope) => scope.projectId === projectId);
  const projectTitle = projects.find(
    (project) => project.environmentId === threadRef.environmentId && project.id === projectId,
  )?.title;
  const openTabs = new Set(
    surfaces.flatMap((surface) => (surface.kind === "issue" ? [tabKey(surface)] : [])),
  );
  const firstLoad = list.isPending && list.answers.length === 0;

  const openIssue = (entry: EnvironmentIssueEntry) => {
    useRightPanelStore.getState().openIssue(threadRef, {
      projectId: entry.projectId,
      tracker: entry.tracker,
      host: entry.host,
      scope: entry.scope,
      key: entry.key,
      url: entry.url,
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-col gap-2 border-b border-border/60 px-3 pt-3 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <ProjectScopeTitle scopes={scopes} fallback={projectTitle ?? gt`This project`} />
          <Button
            size="icon-xs"
            variant="ghost"
            className="ml-auto"
            aria-label={gt`Refresh issues`}
            onClick={list.refresh}
            disabled={list.isPending}
          >
            <RefreshIcon refreshing={list.isPending} />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="min-w-40 flex-1">
            <PullRequestSearchInput
              value={query}
              label={gt`Search issues`}
              placeholder={gt`Search issues`}
              busy={query !== debouncedQuery || (debouncedQuery.length > 0 && list.isPending)}
              onChange={setQuery}
              onSubmit={setQuery}
            />
          </div>
          <ToggleGroup
            aria-label={gt`Issue state`}
            value={[state]}
            onValueChange={(next) => {
              const value = next[0];
              if (value === "open" || value === "closed" || value === "all") setState(value);
            }}
          >
            <Toggle value="open">
              <T context="issue state">Open</T>
            </Toggle>
            <Toggle value="closed">
              <T context="issue state">Closed</T>
            </Toggle>
            <Toggle value="all">
              <T context="issue filter">All</T>
            </Toggle>
          </ToggleGroup>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 py-1.5">
        {list.error !== null && list.answers.length === 0 ? (
          <PullRequestsUnavailableState
            title={gt`Issues unavailable`}
            error={list.error}
            onRetry={list.retry}
            refreshing={list.isPending}
          />
        ) : firstLoad ? (
          <IssueRowsSkeleton />
        ) : groups.length === 0 ? (
          <EmptyMessage
            title={gt`No issue tracker for this project`}
            body={gt`Issues come from the project's GitHub or GitLab repository, or from a tracker you connect in Settings.`}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((group) => {
              const presentation = issueTrackerPresentation(group.tracker.tracker);
              const showScope = new Set(group.rows.map((row) => row.scope.toLowerCase())).size > 1;
              return (
                <section key={issueTrackerKey(group.tracker)} className="flex flex-col">
                  {groups.length > 1 ? (
                    <h2 className="flex min-w-0 items-center gap-1.5 px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">
                      <presentation.Icon aria-hidden className="size-3.5 shrink-0" />
                      <span className="truncate">{presentation.providerName}</span>
                    </h2>
                  ) : null}
                  {!group.tracker.configured ? (
                    <p className="px-2 py-1 text-sm text-muted-foreground">
                      {group.tracker.detail === null
                        ? gt`This tracker can't be read right now.`
                        : issueTrackerDetailText(group.tracker.detail, resolve)}
                    </p>
                  ) : null}
                  {group.errors.map((error) => (
                    <p
                      key={`${error.environmentId}:${error.projectTitle}`}
                      className="px-2 py-1 text-xs text-destructive"
                    >
                      {error.message}
                    </p>
                  ))}
                  {group.tracker.configured &&
                  group.rows.length === 0 &&
                  group.errors.length === 0 ? (
                    debouncedQuery ? (
                      <EmptyMessage
                        title={gt`No issues match “${{ query: debouncedQuery }}”`}
                        body={gt`Try other words, or switch to All to include closed issues.`}
                      />
                    ) : (
                      <EmptyMessage
                        title={
                          state === "open"
                            ? gt`No open issues`
                            : state === "closed"
                              ? gt`No closed issues`
                              : gt`No issues yet`
                        }
                        body={gt`New issues on this project's tracker show up here.`}
                      />
                    )
                  ) : null}
                  <ul className="flex flex-col gap-px">
                    {group.rows.map((row) => (
                      <li key={issueEntryKey(row)}>
                        <PanelIssueRow
                          entry={row}
                          showScope={showScope}
                          openInTab={openTabs.has(tabKey(row))}
                          onOpen={openIssue}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {rowCount >= PAGE_SIZE ? (
              <p className="px-2 pb-2 text-xs text-muted-foreground">
                <T>These are the 50 most recently updated. Search to reach older issues.</T>
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

/** Names whose issues these are, so a thread never shows another project's list unnoticed. */
function ProjectScopeTitle({
  scopes,
  fallback,
}: {
  scopes: ReadonlyArray<IssueScopeRef>;
  fallback: string;
}) {
  const first = scopes[0];
  if (first === undefined) {
    return (
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <IssueGlyph.issue aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{fallback}</span>
      </h2>
    );
  }
  const presentation = issueTrackerPresentation(first.tracker);
  return (
    <h2 className="flex min-w-0 items-center gap-2 text-sm font-medium">
      <presentation.Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="sr-only">{presentation.providerName}</span>
      <span className="truncate">{first.scope}</span>
      {scopes.length > 1 ? (
        <span className="shrink-0 text-xs font-normal text-muted-foreground">
          +{scopes.length - 1}
        </span>
      ) : null}
    </h2>
  );
}

const PanelIssueRow = memo(function PanelIssueRow({
  entry,
  showScope,
  openInTab,
  onOpen,
}: {
  entry: EnvironmentIssueEntry;
  showScope: boolean;
  openInTab: boolean;
  onOpen: (entry: EnvironmentIssueEntry) => void;
}) {
  const gt = useGT();
  const labels = entry.labels.slice(0, 2);
  const hiddenLabels = entry.labels.length - labels.length;
  return (
    <button
      type="button"
      onClick={() => onOpen(entry)}
      className={cn(
        "relative flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left",
        "hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
        openInTab && "bg-accent/40",
      )}
    >
      {openInTab ? (
        <span aria-hidden className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" />
      ) : null}
      <IssueStateGlyph state={entry.state} className="mt-0.5" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-sm leading-snug text-foreground">{entry.title}</span>
        <span className="flex min-w-0 items-center gap-2 text-2xs text-muted-foreground">
          <span className="shrink-0 font-mono tabular-nums">
            {showScope ? `${entry.scope}${entry.displayKey}` : entry.displayKey}
          </span>
          {labels.map((label) => {
            const color = pullRequestLabelColor(label.color);
            return (
              <span key={label.name} className="inline-flex min-w-0 items-center gap-1">
                <span
                  aria-hidden
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    color === null && "bg-muted-foreground/50",
                  )}
                  style={color === null ? undefined : { backgroundColor: color }}
                />
                <span className="max-w-28 truncate">{label.name}</span>
              </span>
            );
          })}
          {hiddenLabels > 0 ? <span className="shrink-0">+{hiddenLabels}</span> : null}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {entry.commentCount > 0 ? (
              <span className="inline-flex items-center gap-0.5 tabular-nums">
                <MessageSquareIcon aria-hidden className="size-3" />
                {entry.commentCount}
              </span>
            ) : null}
            {entry.assignees.length > 0 ? (
              <span className="flex items-center -space-x-1">
                {entry.assignees.slice(0, 2).map((assignee) => (
                  <PullRequestActorAvatar
                    key={assignee.login}
                    actor={assignee}
                    className="ring-1 ring-background"
                  />
                ))}
              </span>
            ) : null}
            <span className="whitespace-nowrap tabular-nums">
              <RelativeTime timestamp={entry.updatedAt} />
            </span>
          </span>
        </span>
      </span>
      {openInTab ? <span className="sr-only">{gt`Open in a tab`}</span> : null}
    </button>
  );
});

function IssueRowsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-px">
      {SKELETON_ROWS.map((row) => (
        <div key={row} className="flex items-start gap-2.5 px-2 py-2">
          <Skeleton shape="pill" className="mt-0.5 size-4" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3.5", row % 2 === 0 ? "w-4/5" : "w-3/5")} />
            <Skeleton className="h-2.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-64 text-xs text-muted-foreground">{body}</p>
    </div>
  );
}

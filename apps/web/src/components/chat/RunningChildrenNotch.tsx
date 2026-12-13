import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { threadKey } from "@t3tools/client-runtime/state/entities";
import {
  deriveThreadRelationshipGraph,
  immediateThreadRelationships,
  isParentThreadRelationship,
  selectLatestSubagentsByChildThread,
} from "@t3tools/client-runtime/state/thread-relationships";
import type { ThreadStructure } from "@t3tools/client-runtime/state/shell";
import { presentPendingBackgroundWork } from "@t3tools/client-runtime/state/thread-execution";
import type { OrchestrationV2PendingBackgroundTask, ScopedThreadRef } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import { ChevronDownIcon, ChevronUpIcon, SquareIcon, TerminalIcon } from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { useRightPanelStore } from "../../rightPanelStore";
import {
  useHiddenThreadKeys,
  useQuietThreadProjection,
  useThreadRelationshipShells,
} from "../../state/entities";
import { Button } from "../ui/button";
import { Popover, PopoverClose, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { CommandOutputPanel, useCommandOutputStreaming } from "./CommandOutputPanel";
import { ShellCommandBlock } from "./ShellCommandBlock";

interface RunningChild {
  readonly ref: ScopedThreadRef;
  readonly title: string;
}

/** The child agents of a thread that are running now, in the order the Lineage section lists them. */
function useRunningChildThreads(threadRef: ScopedThreadRef): ReadonlyArray<RunningChild> {
  const shells = useThreadRelationshipShells(threadRef);
  const projection = useQuietThreadProjection(threadRef)?.projection ?? null;
  const hiddenKeys = useHiddenThreadKeys();
  const graph = deriveThreadRelationshipGraph({ threads: shells, projection });
  const subagents = selectLatestSubagentsByChildThread(projection?.subagents ?? []);
  return immediateThreadRelationships(graph, threadRef.threadId)
    .filter(
      ({ threadId, edge }) =>
        edge.kind === "subagent" &&
        edge.status === "running" &&
        !isParentThreadRelationship(edge, threadRef.threadId) &&
        graph.nodes.get(threadId)?.thread?.lineage.sideChat !== true &&
        !hiddenKeys.has(threadKey({ environmentId: threadRef.environmentId, threadId })),
    )
    .map(({ threadId }) => ({
      ref: scopeThreadRef(threadRef.environmentId, threadId),
      title: graph.nodes.get(threadId)?.thread?.title || subagents.get(threadId)?.title || "",
    }));
}

interface BackgroundStopControl {
  readonly disabled: boolean;
  readonly stopping: boolean;
  readonly stop: () => Promise<void>;
}

/** The turn item behind a background task, found the way the background work details find it. */
function backgroundTaskItem(
  task: OrchestrationV2PendingBackgroundTask,
  turnItems: ThreadStructure["turnItems"],
) {
  return turnItems.findLast((candidate) =>
    task.itemId === undefined
      ? (candidate.nativeItemRef?.nativeId || candidate.id) === (task.nativeItemId ?? task.taskId)
      : candidate.id === task.itemId,
  );
}

/** A notch on the composer's top edge while this thread's child agents or background commands run. */
export function RunningChildrenNotch({
  threadRef,
  backgroundTasks,
  turnItems,
  backgroundStop,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly backgroundTasks: ReadonlyArray<OrchestrationV2PendingBackgroundTask>;
  readonly turnItems: ThreadStructure["turnItems"];
  readonly backgroundStop: BackgroundStopControl;
}) {
  const gt = useGT();
  const m = useMessages();
  const running = useRunningChildThreads(threadRef);
  const streamsOutput = useCommandOutputStreaming(threadRef.environmentId);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  // Background subagents are child threads, already listed above.
  const commandTasks = backgroundTasks.filter((task) => task.kind !== "subagent");
  const commands = (presentPendingBackgroundWork(commandTasks, m)?.items ?? []).map((command) => {
    const task = commandTasks.find((candidate) => candidate.taskId === command.taskId)!;
    const item = backgroundTaskItem(task, turnItems);
    const itemId = task.itemId ?? (item?.type === "command_execution" ? item.id : undefined);
    return {
      ...command,
      command: task.command ?? (item?.type === "command_execution" ? item.input : undefined),
      outputThreadId: task.sourceThreadId ?? item?.threadId ?? threadRef.threadId,
      // Only a running command item streams; others have no live output to show.
      outputItemId: itemId && streamsOutput && item?.status === "running" ? itemId : undefined,
    };
  });
  const count = running.length + commands.length;
  if (count === 0) return null;
  const untitled = gt`Untitled agent`;
  const firstLabel = running[0] ? running[0].title || untitled : commands[0]!.label;
  const rowClassName =
    "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm";
  const interactiveRowClassName =
    "cursor-pointer hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            data-running-children-notch
            className="absolute bottom-full left-1/2 z-20 -mb-px flex h-7 max-w-md min-w-0 -translate-x-1/2 cursor-pointer items-center gap-2 rounded-t-xl border border-b-0 border-(--chat-composer-contrast-outline) bg-(--chat-composer-glass-surface) px-3 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none"
          />
        }
      >
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
        <span className="shrink-0 font-medium text-foreground">{gt`${{ count }} running`}</span>
        <span className="min-w-0 truncate">
          {firstLabel}
          {count > 1 ? ` +${count - 1}` : ""}
        </span>
        <ChevronUpIcon aria-hidden className="size-3.5 shrink-0" />
      </PopoverTrigger>
      <PopoverPopup side="top" align="center" aria-label={gt`Running work`}>
        <div className="flex w-md max-w-full flex-col gap-2">
          {running.length > 0 ? (
            <section className="flex flex-col gap-0.5">
              <h3 className="px-2 text-xs font-medium text-muted-foreground">{gt`Agents`}</h3>
              <ul className="flex flex-col gap-0.5">
                {running.map((child) => (
                  <li key={child.ref.threadId} className="flex min-w-0">
                    <PopoverClose
                      render={<button type="button" />}
                      className={cn(rowClassName, interactiveRowClassName)}
                      onClick={() =>
                        useRightPanelStore.getState().openThread(threadRef, child.ref.threadId)
                      }
                    >
                      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
                      <span className="min-w-0 truncate">{child.title || untitled}</span>
                    </PopoverClose>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {commands.length > 0 ? (
            <section className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2 px-2">
                <h3 className="text-xs font-medium text-muted-foreground">{gt`Background`}</h3>
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={backgroundStop.disabled}
                  onClick={() => void backgroundStop.stop()}
                >
                  <SquareIcon aria-hidden className="fill-current" />
                  {backgroundStop.stopping ? gt`Stopping…` : gt`Stop`}
                </Button>
              </div>
              <ul className="flex flex-col gap-0.5">
                {commands.map((command) => {
                  const expanded = expandedTaskId === command.taskId;
                  const label = (
                    <>
                      <TerminalIcon
                        aria-hidden
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                      />
                      <span className="line-clamp-2 min-w-0 flex-1 font-mono text-xs break-all">
                        {command.label}
                      </span>
                    </>
                  );
                  return (
                    <li key={command.taskId} className="flex min-w-0 flex-col">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        className={cn(rowClassName, interactiveRowClassName, "items-start")}
                        onClick={() => setExpandedTaskId(expanded ? null : command.taskId)}
                      >
                        {label}
                        <ChevronDownIcon
                          aria-hidden
                          className={cn(
                            "mt-0.5 size-3.5 shrink-0 text-muted-foreground",
                            expanded && "rotate-180",
                          )}
                        />
                      </button>
                      {expanded ? (
                        <div className="mx-2 mb-1 flex flex-col gap-1.5">
                          {command.command ? (
                            <div className="rounded-md border border-border bg-muted/20 p-2 font-mono text-xs whitespace-pre-wrap break-words">
                              <ShellCommandBlock command={command.command} />
                            </div>
                          ) : null}
                          {command.outputItemId ? (
                            <div className="max-h-64 overflow-auto rounded-md border border-border bg-muted/20 p-2 font-mono text-xs whitespace-pre-wrap break-words">
                              <CommandOutputPanel
                                environmentId={threadRef.environmentId}
                                threadId={command.outputThreadId}
                                itemId={command.outputItemId}
                              />
                            </div>
                          ) : (
                            <p className="px-0.5 text-xs text-muted-foreground">
                              {gt`The agent runs this in the background, so its output does not stream here.`}
                            </p>
                          )}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}

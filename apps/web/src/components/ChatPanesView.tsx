import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, use, useState } from "react";

import ChatView from "./ChatView";
import { BackgroundThreadContext } from "./chat/backgroundThread";
import { type ChatPane, ChatPaneContext, useChatPanesStore } from "../chatPanesStore";
import { ComposerHandleContext } from "../composerHandleContext";
import { cn } from "../lib/utils";
import { selectThreadRightPanelState, useRightPanelStore } from "../rightPanelStore";
import { buildThreadRouteParams } from "../threadRoutes";

/**
 * The main area as a row of chat cards, with one right panel after them. The route's thread is
 * the focused card, so focusing a card opens its thread and the panel follows it.
 */
export function ChatPanesView(props: {
  readonly routeView: ReactNode;
  readonly routeRef: ScopedThreadRef;
  readonly cards: readonly ScopedThreadRef[];
  readonly background: boolean;
}) {
  const navigate = useNavigate();
  const composerHandle = use(ComposerHandleContext);
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLDivElement | null>(null);
  const [controlsSlot, setControlsSlot] = useState<HTMLDivElement | null>(null);
  const routeKey = scopedThreadKey(props.routeRef);
  const keys = props.cards.map(scopedThreadKey);
  // An open panel carries the window controls; closed, they sit over the last card.
  const routePanelOpen = useRightPanelStore(
    (state) => selectThreadRightPanelState(state.byThreadKey, props.routeRef).isOpen,
  );

  const openCard = (ref: ScopedThreadRef) =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(ref),
      replace: true,
    });
  const closeCard = (index: number) => {
    const key = keys[index]!;
    // Closing the focused card hands the focus to its neighbour.
    const next = key === routeKey ? (props.cards[index + 1] ?? props.cards[index - 1]) : undefined;
    useChatPanesStore.getState().remove(key);
    if (next !== undefined) openCard(next);
  };

  return (
    <div ref={setRow} className="flex min-h-0 min-w-0 flex-1 gap-1.5 bg-muted/50 p-1.5">
      {props.cards.map((ref, index) => {
        const key = keys[index]!;
        const focused = key === routeKey;
        return (
          <ChatPaneCard
            key={key}
            background={props.background}
            onFocus={focused ? undefined : () => openCard(ref)}
            pane={{
              focused,
              panelSlot,
              controlsSlot,
              row,
              underWindowControls: index === keys.length - 1 && !routePanelOpen,
              onClose: () => closeCard(index),
            }}
          >
            {/* One tree shape for every card, so a card keeps its chat when it gains focus. */}
            <ComposerHandleContext value={focused ? composerHandle : null}>
              {focused ? (
                props.routeView
              ) : (
                <ChatView
                  environmentId={ref.environmentId}
                  threadId={ref.threadId}
                  routeKind="server"
                />
              )}
            </ComposerHandleContext>
          </ChatPaneCard>
        );
      })}
      <div
        ref={setPanelSlot}
        className="flex min-h-0 shrink-0 overflow-hidden rounded-lg border bg-background empty:hidden"
        data-chat-pane-panel-slot
      />
      <div ref={setControlsSlot} className="contents" data-chat-pane-controls-slot />
    </div>
  );
}

function ChatPaneCard(props: {
  readonly background: boolean;
  readonly onFocus: (() => void) | undefined;
  readonly pane: ChatPane;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border bg-background",
        props.pane.focused ? "border-primary/45" : "border-border",
      )}
      data-chat-pane-focused={props.pane.focused ? "true" : "false"}
      onPointerDownCapture={props.onFocus}
    >
      <ChatPaneContext value={props.pane}>
        <BackgroundThreadContext value={props.background || !props.pane.focused}>
          {props.children}
        </BackgroundThreadContext>
      </ChatPaneContext>
    </div>
  );
}

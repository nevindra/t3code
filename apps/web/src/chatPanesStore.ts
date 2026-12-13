import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { createContext } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createMemoryStorage, resolveStorage } from "./lib/storage";

/** One chat card in the main area, as the ChatView inside it sees it. */
export interface ChatPane {
  /** The card showing the route's thread, which owns the right panel, shortcuts and paste. */
  readonly focused: boolean;
  /** Where the focused card draws its right panel, beside every card. */
  readonly panelSlot: HTMLElement | null;
  /**
   * Where the focused card draws the window's panel controls: last in the row, so Electron
   * reads them over every card's draggable header.
   */
  readonly controlsSlot: HTMLElement | null;
  /** The row of cards and panel, which the panel's width is measured against. */
  readonly row: HTMLElement | null;
  /** The window's top-right panel controls sit over this card's header. */
  readonly underWindowControls: boolean;
  readonly onClose: () => void;
}

/** Set only while the main area shows more than one chat card. */
export const ChatPaneContext = createContext<ChatPane | null>(null);

const NO_CARDS: readonly ScopedThreadRef[] = [];

/**
 * The threads on chat cards, left to right, while the route shows one of them. Any other
 * thread opens alone and leaves the cards for when the route comes back to one of theirs.
 */
export function resolveChatCards(input: {
  readonly cards: readonly ScopedThreadRef[];
  readonly routeRef: ScopedThreadRef | null;
}): readonly ScopedThreadRef[] {
  const { cards, routeRef } = input;
  if (routeRef === null || cards.length < 2) return NO_CARDS;
  const routeKey = scopedThreadKey(routeRef);
  return cards.some((card) => scopedThreadKey(card) === routeKey) ? cards : NO_CARDS;
}

export type ChatCardState = "focused" | "open";

const NO_CHAT_CARDS: ReadonlyMap<string, ChatCardState> = new Map();

/** Each thread on a chat card, and whether its card is the focused one (the route's). */
export function chatCardStates(
  cards: readonly ScopedThreadRef[],
  routeKey: string | null,
): ReadonlyMap<string, ChatCardState> {
  if (cards.length < 2) return NO_CHAT_CARDS;
  return new Map(
    cards.map((ref) => {
      const key = scopedThreadKey(ref);
      return [key, key === routeKey ? "focused" : "open"];
    }),
  );
}

interface ChatPanesState {
  /** Threads on chat cards, left to right. */
  readonly cards: readonly ScopedThreadRef[];
  /**
   * Puts a thread on a card after the others. From a thread on no card, it starts new cards
   * with that thread first.
   */
  readonly add: (ref: ScopedThreadRef, routeRef: ScopedThreadRef) => void;
  readonly remove: (key: string) => void;
}

export const useChatPanesStore = create<ChatPanesState>()(
  persist(
    (set) => ({
      cards: [],
      add: (ref, routeRef) =>
        set((state) => {
          const resolved = resolveChatCards({ cards: state.cards, routeRef });
          const base = resolved.length === 0 ? [routeRef] : resolved;
          const key = scopedThreadKey(ref);
          if (base.some((card) => scopedThreadKey(card) === key)) return state;
          return { cards: [...base, ref] };
        }),
      remove: (key) =>
        set((state) => {
          const cards = state.cards.filter((card) => scopedThreadKey(card) !== key);
          return { cards: cards.length < 2 ? [] : cards };
        }),
    }),
    {
      name: "t3code:chat-cards",
      version: 1,
      storage: createJSONStorage(() => {
        try {
          return resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined);
        } catch {
          return createMemoryStorage();
        }
      }),
      partialize: (state) => ({ cards: state.cards }),
    },
  ),
);

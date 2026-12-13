import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { chatCardStates, resolveChatCards } from "./chatPanesStore";

const ref = (id: string) => scopeThreadRef("env" as EnvironmentId, id as ThreadId);
const keys = (cards: ReadonlyArray<ReturnType<typeof ref>>) => cards.map(scopedThreadKey);
const [a, b, c, d] = [ref("a"), ref("b"), ref("c"), ref("d")];

describe("resolveChatCards", () => {
  it("keeps every card when the route moves to a thread already on one", () => {
    expect(keys(resolveChatCards({ cards: [a, b, c], routeRef: b }))).toEqual(keys([a, b, c]));
  });

  it("opens a thread on no card alone, without touching the cards", () => {
    expect(resolveChatCards({ cards: [a, b, c], routeRef: d })).toEqual([]);
  });

  it("is a single chat below two cards", () => {
    expect(resolveChatCards({ cards: [a], routeRef: a })).toEqual([]);
  });

  it("marks the route's card as focused", () => {
    const states = chatCardStates([a, b], scopedThreadKey(b));
    expect(states.get(scopedThreadKey(a))).toBe("open");
    expect(states.get(scopedThreadKey(b))).toBe("focused");
  });
});

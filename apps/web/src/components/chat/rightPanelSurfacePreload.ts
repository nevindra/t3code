import { preloadChunk } from "../../lib/chunkReloadGuard";
import type { RightPanelSurface } from "../../rightPanelStore";

export const loadPullRequestDetailPanel = () =>
  import("../pullRequest/PullRequestDetailPanel").then((module) => ({
    default: module.PullRequestDetailPanel,
  }));

export const loadIssueDetailPanel = () =>
  import("../issue/IssueDetailPanel").then((module) => ({
    default: module.IssueDetailPanel,
  }));

export const loadThreadPullRequestsPanel = () =>
  import("../pullRequest/ThreadPullRequestsPanel").then((module) => ({
    default: module.ThreadPullRequestsPanel,
  }));

export const loadThreadIssuesPanel = () =>
  import("../issue/ThreadIssuesPanel").then((module) => ({
    default: module.ThreadIssuesPanel,
  }));

export function preloadPullRequestDetailPanel(): void {
  preloadChunk(loadPullRequestDetailPanel);
}

export function preloadIssueDetailPanel(): void {
  preloadChunk(loadIssueDetailPanel);
}

export function preloadThreadPullRequestsPanel(): void {
  preloadChunk(loadThreadPullRequestsPanel);
}

export function preloadThreadIssuesPanel(): void {
  preloadChunk(loadThreadIssuesPanel);
}

export function preloadRightPanelSurface(kind: RightPanelSurface["kind"]): void {
  switch (kind) {
    case "pull-request":
      preloadPullRequestDetailPanel();
      return;
    case "issue":
      preloadIssueDetailPanel();
      return;
    case "pull-requests":
      preloadThreadPullRequestsPanel();
      return;
    case "issues":
      preloadThreadIssuesPanel();
      return;
    default:
      return;
  }
}

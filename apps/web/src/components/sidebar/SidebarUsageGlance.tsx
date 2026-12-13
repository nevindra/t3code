import { useAtomValue } from "@effect/atom-react";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
  type LimitPoolWindow,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { useGT, useMessages } from "gt-react";
import type { ReactNode } from "react";

import { useClientSettings } from "../../hooks/useSettings";
import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "../../lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { nextPoolReset } from "../chat/ThreadDetailsUsage.logic";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const MAX_PROVIDERS = 3;
const MAX_WINDOWS = 2;

type Tone = "error" | "warning" | null;

function toneOf(left: number): Tone {
  if (left <= 10) return "error";
  if (left <= 20) return "warning";
  return null;
}

/**
 * Subscription limits at a glance in the sidebar footer: per provider, a thin bar for each of its
 * first windows and the room left in the tightest one. Clicking opens the usage page. With no
 * provider reporting limits, it shows `fallback`, the plain usage link.
 */
export function SidebarUsageGlance(props: {
  readonly onOpen: () => void;
  readonly fallback: ReactNode;
}) {
  const gt = useGT();
  const m = useMessages();
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const nowMinute = useNowMinute();
  const now = Date.parse(`${nowMinute}:00Z`);
  const providers = collectLimitPools(collectLimitAccounts(presentations), now)
    .map((pool) => ({
      driver: pool.driver,
      label: providerClients.get(pool.driver)?.label ?? String(pool.driver),
      windows: displayLimitWindows(pool).slice(0, MAX_WINDOWS),
    }))
    .filter((provider) => provider.windows.length > 0)
    .slice(0, MAX_PROVIDERS);
  if (providers.length === 0) return props.fallback;

  const percentText = (left: number) =>
    showUsed ? gt`${{ used: usageLimitDisplayPercent(left, true) }}% used` : gt`${{ left }}% left`;
  const resetText = (window: LimitPoolWindow) => {
    const next = nextPoolReset(window, now);
    return next ? gt`resets in ${{ duration: formatDuration(next.at - now, m) }}` : null;
  };
  const summary = providers
    .map(
      (provider) =>
        `${provider.label}: ${provider.windows
          .map((window) => `${window.label} ${percentText(window.remainingPercent)}`)
          .join(", ")}`,
    )
    .join("; ");

  return (
    <SharedTooltipTrigger
      render={
        <button
          type="button"
          aria-label={gt`Usage: ${{ summary }}`}
          onClick={props.onOpen}
          className="flex h-8 min-w-0 shrink cursor-pointer items-center gap-3 rounded-md px-2 outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        />
      }
      side="top"
      label={
        <div className="flex flex-col gap-2 py-0.5">
          {providers.map((provider) => (
            <div key={provider.driver} className="flex flex-col gap-0.5">
              <span className="font-medium text-foreground">{provider.label}</span>
              {provider.windows.map((window) => {
                const reset = resetText(window);
                return (
                  <span key={`${window.kind}:${window.id}`} className="text-muted-foreground">
                    {window.label} {percentText(window.remainingPercent)}
                    {reset ? `, ${reset}` : ""}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      }
    >
      {providers.map((provider) => {
        const tightest = Math.min(...provider.windows.map((window) => window.remainingPercent));
        const tone = toneOf(tightest);
        return (
          <span key={provider.driver} aria-hidden className="flex min-w-0 items-center gap-1.5">
            <ProviderInstanceIcon
              driverKind={provider.driver}
              displayName={provider.label}
              size="compact"
              iconClassName="text-sidebar-foreground/70"
            />
            <span className="flex w-7 flex-col gap-0.5">
              {provider.windows.map((window) => {
                const windowTone = toneOf(window.remainingPercent);
                return (
                  <span
                    key={`${window.kind}:${window.id}`}
                    className="relative h-0.75 overflow-hidden rounded-full bg-sidebar-foreground/12"
                  >
                    <span
                      className={cn(
                        "absolute inset-y-0 left-0 rounded-full",
                        windowTone === "error"
                          ? "bg-destructive"
                          : windowTone === "warning"
                            ? "bg-warning"
                            : "bg-sidebar-foreground/55",
                      )}
                      style={{
                        width: `${usageLimitDisplayPercent(window.remainingPercent, showUsed)}%`,
                      }}
                    />
                  </span>
                );
              })}
            </span>
            <span
              className={cn(
                "text-xs tabular-nums",
                tone === "error"
                  ? "text-error-foreground"
                  : tone === "warning"
                    ? "text-warning-foreground"
                    : "text-sidebar-foreground/60",
              )}
            >
              {usageLimitDisplayPercent(tightest, showUsed)}%
            </span>
          </span>
        );
      })}
    </SharedTooltipTrigger>
  );
}

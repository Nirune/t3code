import {
  deriveLatestContextWindowSnapshot,
  keptProviderTurns,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { useQuietThreadStructure } from "../../state/use-thread-detail";

export function useThreadContextWindow(
  target: { readonly environmentId: EnvironmentId; readonly threadId: ThreadId } | null,
) {
  const projection = useQuietThreadStructure(target)?.projection ?? null;
  if (projection === null) return { projection, snapshot: null };
  const providerThread =
    projection.providerThreads.find(
      (entry) => entry.id === projection.thread.activeProviderThreadId,
    ) ?? null;
  const liveUsage = latestProviderTurnTokenUsage(
    keptProviderTurns(projection),
    projection,
    providerThread,
  );
  const snapshot = deriveLatestContextWindowSnapshot(
    projection.visibleTurnItems,
    liveUsage,
    providerThread,
  );
  return { projection, snapshot };
}

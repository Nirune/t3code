import { useAtomValue } from "@effect/atom-react";
import { useMemo } from "react";

import { botWorkspaceKey } from "../../bots/bots";
import { useBotWorkspaceKeys } from "../../bots/useBotWorkspaceKeys";
import { computeChatFilterCounts } from "../../threads/chat-list-helpers";
import { useThreadListNow } from "../../threads/use-thread-list-now";
import { threadListEnvironmentsAtom } from "../../../state/presentation";
import { steadyNavigationThreadShellsAtom } from "../../../state/threads";

/**
 * Chat style tabs with something waiting: the Chats list's "Needs you" rule (approvals, failures,
 * finished but unseen), split into plain chats and bot chats like the two tabs are.
 */
export function useChatTabBadges(enabled: boolean): ReadonlyArray<"threads" | "bots"> {
  const threads = useAtomValue(steadyNavigationThreadShellsAtom);
  const botKeys = useBotWorkspaceKeys();
  const { snoozeEnvironmentIds, settlementEnvironmentIds } = useAtomValue(
    threadListEnvironmentsAtom,
  );
  const now = useThreadListNow(threads);
  return useMemo(() => {
    if (!enabled) return [];
    const chats: Array<(typeof threads)[number]> = [];
    const bots: Array<(typeof threads)[number]> = [];
    for (const thread of threads) {
      const isBot = botKeys.has(
        botWorkspaceKey(String(thread.environmentId), String(thread.projectId)),
      );
      (isBot ? bots : chats).push(thread);
    }
    const waiting = (list: typeof threads) =>
      computeChatFilterCounts({
        threads: list,
        now,
        snoozeEnvironmentIds,
        settlementEnvironmentIds,
      }).needsYou > 0;
    return [
      ...(waiting(chats) ? (["threads"] as const) : []),
      ...(waiting(bots) ? (["bots"] as const) : []),
    ];
  }, [enabled, threads, botKeys, now, snoozeEnvironmentIds, settlementEnvironmentIds]);
}

import { messageDayKey } from "@t3tools/shared/messageTimestamp";

import type { ThreadFeedRow } from "./pending-thread-feed";

/** The first message row of each calendar day, mapped to its time, where the chat style puts a date. */
export function firstMessageOfEachDay(
  feed: ReadonlyArray<ThreadFeedRow>,
): ReadonlyMap<string, string> {
  const rows = new Map<string, string>();
  let lastDay: string | null = null;
  for (const row of feed) {
    if (row.type !== "message") continue;
    const day = messageDayKey(row.message.createdAt);
    if (day === null || day === lastDay) continue;
    lastDay = day;
    rows.set(row.id, row.message.createdAt);
  }
  return rows;
}

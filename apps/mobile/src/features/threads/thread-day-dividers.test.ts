import { describe, expect, it } from "vite-plus/test";

import { firstMessageOfEachDay } from "./thread-day-dividers";
import type { ThreadFeedRow } from "./pending-thread-feed";

const message = (id: string, createdAt: string) =>
  ({ type: "message", id, message: { createdAt } }) as unknown as ThreadFeedRow;

describe("firstMessageOfEachDay", () => {
  it("marks only the first message row of each day and skips other rows", () => {
    const feed = [
      message("a", "2026-12-15T12:00:00.000Z"),
      { type: "pending-fold", id: "fold", createdAt: "2026-12-16T12:00:00.000Z" } as ThreadFeedRow,
      message("b", "2026-12-15T12:30:00.000Z"),
      message("c", "2026-12-17T12:00:00.000Z"),
    ];
    expect([...firstMessageOfEachDay(feed).keys()]).toEqual(["a", "c"]);
  });
});

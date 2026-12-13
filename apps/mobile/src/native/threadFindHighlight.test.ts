import { describe, expect, it } from "vite-plus/test";

import { findMatchRanges } from "./threadFindHighlight";

describe("findMatchRanges", () => {
  it("finds every occurrence regardless of case, without overlapping", () => {
    expect(findMatchRanges("Waydroid and waydroid; WAYDROID", "waydroid")).toEqual([
      { start: 0, end: 8 },
      { start: 13, end: 21 },
      { start: 23, end: 31 },
    ]);
    expect(findMatchRanges("aaaa", "aa")).toHaveLength(2);
  });

  it("ignores a blank query and trims the query", () => {
    expect(findMatchRanges("abc", "  ")).toEqual([]);
    expect(findMatchRanges("abc", " b ")).toEqual([{ start: 1, end: 2 }]);
  });
});

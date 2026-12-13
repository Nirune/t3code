import { describe, expect, it } from "vite-plus/test";

import { findMatchRanges, withAlpha } from "./threadFindHighlight";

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

describe("withAlpha", () => {
  it("applies the opacity to hex and rgb colors and leaves other forms alone", () => {
    expect(withAlpha("#1b4ed8", 0.5)).toBe("rgba(27, 78, 216, 0.5)");
    expect(withAlpha("#fb0", 0.25)).toBe("rgba(255, 187, 0, 0.25)");
    expect(withAlpha("rgba(254, 154, 0, 0.32)", 0.6)).toBe("rgba(254, 154, 0, 0.6)");
    expect(withAlpha("oklch(0.7 0.1 50)", 0.6)).toBe("oklch(0.7 0.1 50)");
  });
});

import { describe, expect, it } from "vite-plus/test";

import { diffDots, summarizeTurnChanges } from "./turnChangesSummary";

describe("diffDots", () => {
  it("fills every dot for a one-sided change", () => {
    expect(diffDots(45, 0)).toEqual({ added: 5, removed: 0 });
    expect(diffDots(0, 14)).toEqual({ added: 0, removed: 5 });
  });

  it("splits by share and keeps a dot for a small side", () => {
    expect(diffDots(10, 10)).toEqual({ added: 3, removed: 2 });
    expect(diffDots(1000, 1)).toEqual({ added: 4, removed: 1 });
    expect(diffDots(1, 1000)).toEqual({ added: 1, removed: 4 });
  });

  it("draws nothing for an empty change", () => {
    expect(diffDots(0, 0)).toEqual({ added: 0, removed: 0 });
  });
});

describe("summarizeTurnChanges", () => {
  const checkpoint = (files: ReadonlyArray<[string, number, number]>) =>
    ({
      files: files.map(([path, additions, deletions]) => ({
        path,
        kind: "modified",
        additions,
        deletions,
      })),
    }) as unknown as Parameters<typeof summarizeTurnChanges>[0];

  it("totals the files of a turn", () => {
    expect(
      summarizeTurnChanges(
        checkpoint([
          ["a.md", 2, 1],
          ["b.md", 3, 0],
        ]),
      ),
    ).toMatchObject({
      fileCount: 2,
      additions: 5,
      deletions: 1,
    });
  });

  it("returns null for a turn that changed nothing", () => {
    expect(summarizeTurnChanges(checkpoint([]))).toBeNull();
  });
});

import { describe, expect, it } from "vite-plus/test";

import { markdownLinkTargets } from "./markdownImageSources";

describe("markdownLinkTargets", () => {
  it("lists link targets once and skips images", () => {
    expect(
      markdownLinkTargets("[clip](./out/demo.mp4) and [again](./out/demo.mp4) ![shot](./a.png)"),
    ).toEqual(["./out/demo.mp4"]);
    expect(markdownLinkTargets("no links here")).toEqual([]);
  });
});

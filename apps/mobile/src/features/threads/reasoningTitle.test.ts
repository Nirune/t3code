import { describe, expect, it } from "vite-plus/test";

import { reasoningBody, reasoningSummaryTitle, reasoningTitle } from "./reasoningTitle";

describe("reasoningTitle", () => {
  it("reads a leading bold line as the summary title", () => {
    expect(reasoningSummaryTitle("**Checking the build**\n\nLooking at logs")).toBe(
      "Checking the build",
    );
    expect(reasoningSummaryTitle("**a** and **b**")).toBeNull();
    expect(reasoningSummaryTitle("Plain first line")).toBeNull();
  });

  it("falls back to the first line only once the thought is settled", () => {
    expect(reasoningTitle("Plain first line\nmore", false)).toBe("Plain first line");
    expect(reasoningTitle("Plain first line\nmore", true)).toBeNull();
    expect(reasoningTitle("**Title**\nbody", true)).toBe("Title");
  });

  it("drops the title from the body, and shows nothing while it is arriving", () => {
    expect(reasoningBody("**Title**\n\nBody text", false)).toBe("Body text");
    expect(reasoningBody("**Title**", false)).toBe("**Title**");
    expect(reasoningBody("**Tit", true)).toBe("");
    expect(reasoningBody("No title here", false)).toBe("No title here");
  });
});

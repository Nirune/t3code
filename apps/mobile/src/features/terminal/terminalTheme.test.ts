import { describe, expect, it } from "vite-plus/test";

import { getMobileTerminalTheme } from "./terminalTheme";

describe("getMobileTerminalTheme", () => {
  it("derives the 16 ANSI colors from an OpenCode desktop theme", () => {
    const { palette } = getMobileTerminalTheme("tokyonight", "dark");
    expect(palette).toHaveLength(16);
    expect([palette[2], palette[5], palette[6]]).toEqual(["#58e7fc", "#bb9af7", "#fdd8a5"]);
    expect(palette[4]).toBe("#7aa2f7");
  });

  it("keeps the default palette for a theme without ANSI hues", () => {
    expect(getMobileTerminalTheme("iris", "dark").palette[1]).toBe("#ff2e3f");
  });
});

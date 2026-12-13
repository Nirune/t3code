import { describe, expect, it } from "vite-plus/test";

import { contextWarningLevel } from "./contextWarning";

describe("contextWarningLevel", () => {
  it("stays quiet below the warning threshold and when usage is unknown", () => {
    expect(contextWarningLevel(null)).toBeNull();
    expect(contextWarningLevel(74.9)).toBeNull();
  });

  it("warns from 75 percent and turns critical from 90", () => {
    expect(contextWarningLevel(75)).toBe("warn");
    expect(contextWarningLevel(89.9)).toBe("warn");
    expect(contextWarningLevel(90)).toBe("critical");
  });
});

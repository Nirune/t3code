import { describe, expect, it } from "vite-plus/test";
import {
  CHAT_TAB_CAPACITY,
  effectiveHiddenNavigationTabs,
  overflowNavigationTabs,
  visibleNavigationTabs,
} from "./navigation-tab-order";

describe("navigation tab order", () => {
  it("keeps the other shared entry available when its remembered holder is hidden", () => {
    const hidden = effectiveHiddenNavigationTabs(
      ["usage", "pullRequests"],
      "threads",
      "pullRequests",
    );
    expect(visibleNavigationTabs(undefined, hidden)).toEqual(["threads", "bots", "issues"]);
    const activeHidden = effectiveHiddenNavigationTabs(["issues"], "issues", "issues");
    expect(visibleNavigationTabs(undefined, activeHidden)).toEqual([
      "threads",
      "bots",
      "pullRequests",
      "usage",
    ]);
    expect(
      visibleNavigationTabs(
        undefined,
        effectiveHiddenNavigationTabs(["issues", "pullRequests"], "threads", "issues"),
      ),
    ).toEqual(["threads", "bots", "usage"]);
    expect(
      visibleNavigationTabs(undefined, effectiveHiddenNavigationTabs([], "threads", "issues")),
    ).toEqual(["threads", "bots", "issues", "usage"]);
  });

  it("moves Usage into the overflow list when the chat style keeps three tabs", () => {
    const hidden = effectiveHiddenNavigationTabs([], "threads", "pullRequests");
    expect(visibleNavigationTabs(undefined, hidden, CHAT_TAB_CAPACITY)).toEqual([
      "threads",
      "bots",
      "pullRequests",
    ]);
    expect(overflowNavigationTabs(undefined, hidden, CHAT_TAB_CAPACITY)).toEqual(["usage"]);
    expect(overflowNavigationTabs(undefined, hidden)).toEqual([]);
  });
});

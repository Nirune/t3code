import type { MessageId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { searchThreadMessages } from "./threadMessageSearch";

const message = (type: string, id: string, text: string) => ({
  item: { type, messageId: id as MessageId, text },
});

const items = [
  message("user_message", "u1", "Fix the login bug"),
  message("assistant_message", "a1", "The login form posted twice."),
  message("tool_call", "t1", "login"),
  message("user_message", "u2", "  Now add\n tests  "),
  message("assistant_message", "a2", "Added tests for login."),
];

describe("searchThreadMessages", () => {
  it("outlines only the user's prompts, newest first, when the query is blank", () => {
    expect(searchThreadMessages(items, "  ").map((hit) => hit.messageId)).toEqual(["u2", "u1"]);
    expect(searchThreadMessages(items, "")[0]?.snippet).toBe("Now add tests");
  });

  it("matches prompts and answers by text, ignoring case and other item types", () => {
    const hits = searchThreadMessages(items, "LOGIN");
    expect(hits.map((hit) => [hit.messageId, hit.role])).toEqual([
      ["a2", "assistant"],
      ["a1", "assistant"],
      ["u1", "user"],
    ]);
  });

  it("starts a long snippet near the match", () => {
    const [hit] = searchThreadMessages(
      [message("assistant_message", "a", `${"x".repeat(100)} needle ${"y".repeat(200)}`)],
      "needle",
    );
    expect(hit?.snippet.startsWith("…")).toBe(true);
    expect(hit?.snippet).toContain("needle");
  });
});

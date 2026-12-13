import type { MessageId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { exportFileName, listExportMessages, threadToMarkdown } from "./threadExport";

const message = (type: string, id: string, text: string, extra: object = {}) => ({
  item: { type, messageId: id as MessageId, text, ...extra },
});

describe("listExportMessages", () => {
  it("keeps the user's and the assistant's messages in order and drops everything else", () => {
    const messages = listExportMessages([
      message("user_message", "u1", "Hi", { startedAt: "2026-12-13T01:00:00.000Z" }),
      message("tool_call", "t1", "ls"),
      message("assistant_message", "a1", "Hello", { updatedAt: "2026-12-13T01:00:05.000Z" }),
      message("assistant_message", "a2", "   "),
    ]);
    expect(messages.map((entry) => [entry.messageId, entry.role])).toEqual([
      ["u1", "user"],
      ["a1", "assistant"],
    ]);
    expect(messages[0]?.at).toBe(Date.parse("2026-12-13T01:00:00.000Z"));
    expect(messages[1]?.at).toBe(Date.parse("2026-12-13T01:00:05.000Z"));
  });

  it("keeps a message that has only attachments and reads their names", () => {
    const [entry] = listExportMessages([
      message("user_message", "u1", "", { attachments: [{ name: "shot.png" }, {}] }),
    ]);
    expect(entry?.attachments).toEqual(["shot.png"]);
  });
});

describe("threadToMarkdown", () => {
  it("titles the file and separates the messages", () => {
    const markdown = threadToMarkdown("Fix login", [
      {
        messageId: "u1" as MessageId,
        role: "user",
        text: "  Fix it  ",
        at: null,
        attachments: ["a.png"],
      },
      { messageId: "a1" as MessageId, role: "assistant", text: "Done.", at: null, attachments: [] },
    ]);
    expect(markdown).toBe(
      "# Fix login\n\n## You\n\nFix it\n\n_Attachment: a.png_\n\n---\n\n## Assistant\n\nDone.\n",
    );
  });

  it("falls back to a generic title", () => {
    expect(threadToMarkdown("  ", [])).toBe("# Thread\n\n\n");
  });
});

describe("exportFileName", () => {
  it("makes a short file-safe name from the title", () => {
    expect(exportFileName("Ide Fitur: Baru untuk Fork!")).toBe("Ide-Fitur-Baru-untuk-Fork.md");
    expect(exportFileName("???")).toBe("thread.md");
    expect(exportFileName("a".repeat(80))).toBe(`${"a".repeat(40)}.md`);
  });
});

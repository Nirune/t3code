import type { ChatAttachment, MessageId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { threadFiles, threadLinks, threadMediaMessages } from "./threadMedia";

const message = (
  type: string,
  id: string,
  text: string,
  attachments: ReadonlyArray<ChatAttachment> = [],
) => ({ item: { type, messageId: id as MessageId, text, attachments } });

const file = (id: string, name: string, mimeType: string): ChatAttachment => ({
  type: "file",
  id,
  name,
  mimeType,
  sizeBytes: 10,
});

describe("threadLinks", () => {
  it("lists each web link once, newest mention first, outside code and images", () => {
    const messages = threadMediaMessages([
      message("user_message", "u1", "See https://example.com/docs. And (https://old.dev/a)"),
      message(
        "assistant_message",
        "a1",
        [
          "Read [the guide](https://example.com/docs) or https://t3.codes/x).",
          "![shot](https://img.dev/p.png) `curl https://api.dev/v1`",
          "```sh\nopen https://fenced.dev\n```",
          "Wiki: https://en.wikipedia.org/wiki/Foo_(bar), done",
        ].join("\n"),
      ),
      message("reasoning", "r1", "https://hidden.dev"),
    ]);

    expect(threadLinks(messages).map(({ url, label }) => [url, label])).toEqual([
      ["https://example.com/docs", "the guide"],
      ["https://t3.codes/x", null],
      ["https://en.wikipedia.org/wiki/Foo_(bar)", null],
      ["https://old.dev/a", null],
    ]);
  });
});

describe("threadFiles", () => {
  it("lists file attachments once, newest first, without image or video files", () => {
    const pdf = file("f1", "spec.pdf", "application/pdf");
    const messages = threadMediaMessages([
      message("user_message", "u1", "", [
        pdf,
        file("f2", "shot.png", "image/png"),
        file("f4", "clip.mp4", "video/mp4"),
        file("f5", "clip2.mov", "application/octet-stream"),
      ]),
      message("user_message", "u2", "again", [pdf, file("f3", "notes.txt", "text/plain")]),
    ]);

    expect(threadFiles(messages).map(({ attachment }) => attachment.name)).toEqual([
      "spec.pdf",
      "notes.txt",
    ]);
  });
});

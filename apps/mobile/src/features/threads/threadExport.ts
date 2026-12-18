import type { MessageId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

export interface ExportMessage {
  readonly messageId: MessageId;
  readonly role: "user" | "assistant";
  readonly text: string;
  /** Epoch milliseconds, or null when the item carries no usable time. */
  readonly at: number | null;
  readonly attachments: ReadonlyArray<string>;
}

type ExportItem = {
  readonly item: {
    readonly type: string;
    readonly messageId?: MessageId;
    readonly text?: string;
    readonly startedAt?: unknown;
    readonly updatedAt?: unknown;
    readonly attachments?: ReadonlyArray<object>;
  };
};

export function epochMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const millis = DateTime.isDateTime(value)
    ? DateTime.toEpochMillis(value)
    : Date.parse(String(value));
  return Number.isNaN(millis) ? null : millis;
}

/** The thread's messages from you and the assistant, in the order the items come in. */
export function listExportMessages(items: ReadonlyArray<ExportItem>): ReadonlyArray<ExportMessage> {
  const messages: ExportMessage[] = [];
  for (const { item } of items) {
    const role =
      item.type === "user_message"
        ? "user"
        : item.type === "assistant_message"
          ? "assistant"
          : null;
    if (role === null || item.messageId === undefined) continue;
    const attachments = (item.attachments ?? []).flatMap((attachment) =>
      "name" in attachment && typeof attachment.name === "string" ? [attachment.name] : [],
    );
    const text = item.text ?? "";
    if (text.trim() === "" && attachments.length === 0) continue;
    messages.push({
      messageId: item.messageId,
      role,
      text,
      at: epochMillis(item.startedAt) ?? epochMillis(item.updatedAt),
      attachments,
    });
  }
  return messages;
}

// The labels are part of the exported file, not of the app's UI, so they stay English.
const ROLE_LABELS = { user: "You", assistant: "Assistant" } as const;

export function threadToMarkdown(title: string, messages: ReadonlyArray<ExportMessage>): string {
  const sections = messages.map((message) =>
    [
      `## ${ROLE_LABELS[message.role]}`,
      message.text.trim(),
      ...message.attachments.map((name) => `_Attachment: ${name}_`),
    ]
      .filter((part) => part !== "")
      .join("\n\n"),
  );
  return `# ${title.trim() || "Thread"}\n\n${sections.join("\n\n---\n\n")}\n`;
}

export function exportFileName(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return `${slug || "thread"}.md`;
}

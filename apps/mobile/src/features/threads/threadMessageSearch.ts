import type { MessageId } from "@t3tools/contracts";

export interface ThreadMessageHit {
  readonly messageId: MessageId;
  readonly role: "user" | "assistant";
  readonly snippet: string;
}

type SearchableItem = {
  readonly item: {
    readonly type: string;
    readonly messageId?: MessageId;
    readonly text?: string;
  };
};

const BEFORE_MATCH = 40;
const SNIPPET_LENGTH = 140;

const fold = (text: string) => text.normalize("NFC").toLowerCase();

/**
 * Newest first. A blank query lists the user's prompts as an outline; a query matches the text
 * of prompts and answers alike.
 */
export function searchThreadMessages(
  items: ReadonlyArray<SearchableItem>,
  query: string,
): ReadonlyArray<ThreadMessageHit> {
  const needle = fold(query.trim());
  const hits: ThreadMessageHit[] = [];
  for (const { item } of items) {
    const role =
      item.type === "user_message"
        ? "user"
        : item.type === "assistant_message" && needle !== ""
          ? "assistant"
          : null;
    if (role === null || item.messageId === undefined || item.text === undefined) continue;
    const text = item.text.replace(/\s+/g, " ").trim();
    if (text === "") continue;
    const at = needle === "" ? 0 : fold(text).indexOf(needle);
    if (at === -1) continue;
    // shortcut: folding can change the length (e.g. "İ"), so the window may sit a few characters off.
    const start = Math.max(0, at - BEFORE_MATCH);
    hits.push({
      messageId: item.messageId,
      role,
      snippet: `${start > 0 ? "…" : ""}${text.slice(start, start + SNIPPET_LENGTH)}`,
    });
  }
  return hits.reverse();
}

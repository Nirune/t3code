import type { ChatAttachment, ChatFileAttachment, MessageId } from "@t3tools/contracts";
import { imageMimeType } from "@t3tools/shared/image";
import { videoMimeType } from "@t3tools/shared/video";

import { epochMillis } from "./threadExport";

type ThreadMediaSourceItem = {
  readonly item: {
    readonly type: string;
    readonly messageId?: MessageId;
    readonly text?: string;
    readonly startedAt?: unknown;
    readonly updatedAt?: unknown;
    readonly attachments?: ReadonlyArray<ChatAttachment>;
  };
};

export interface ThreadMediaMessage {
  readonly messageId: MessageId;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  /** Epoch milliseconds, or null when the item carries no usable time. */
  readonly at: number | null;
}

export interface ThreadFileEntry {
  readonly attachment: ChatFileAttachment;
  readonly at: number | null;
}

export interface ThreadLinkEntry {
  readonly url: string;
  /** The label of its newest mention, when that mention was a Markdown link with one. */
  readonly label: string | null;
  readonly at: number | null;
}

/** The thread's messages from you and the assistant, newest first. */
export function threadMediaMessages(
  items: ReadonlyArray<ThreadMediaSourceItem>,
): ReadonlyArray<ThreadMediaMessage> {
  const messages: ThreadMediaMessage[] = [];
  for (const { item } of items) {
    const role =
      item.type === "user_message"
        ? "user"
        : item.type === "assistant_message"
          ? "assistant"
          : null;
    if (role === null || item.messageId === undefined) continue;
    messages.push({
      messageId: item.messageId,
      role,
      text: item.text ?? "",
      attachments: item.attachments ?? [],
      at: epochMillis(item.startedAt) ?? epochMillis(item.updatedAt),
    });
  }
  return messages.reverse();
}

export function isFileAttachment(attachment: ChatAttachment): attachment is ChatFileAttachment {
  return attachment.type === "file";
}

/** File attachments, newest first. Image and video files are left to the media grid. */
export function threadFiles(
  messages: ReadonlyArray<ThreadMediaMessage>,
): ReadonlyArray<ThreadFileEntry> {
  const seen = new Set<string>();
  const files: ThreadFileEntry[] = [];
  for (const message of messages) {
    for (const attachment of message.attachments) {
      if (!isFileAttachment(attachment)) continue;
      if (imageMimeType(attachment) !== null || videoMimeType(attachment) !== null) continue;
      if (seen.has(attachment.id)) continue;
      seen.add(attachment.id);
      files.push({ attachment, at: message.at });
    }
  }
  return files;
}

const FENCED_CODE = /```[\s\S]*?(?:```|$)/g;
const INLINE_CODE = /`[^`\n]*`/g;
const MARKDOWN_LINK = /(!?)\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)[^)\n]*\)/g;
const BARE_URL = /https?:\/\/[^\s<>"'`[\]]+/g;
const TRAILING_PUNCTUATION = /[.,;:!?*_~]+$/;

const count = (text: string, char: string) => text.split(char).length - 1;

// A bare URL ends before sentence punctuation and before a parenthesis it did not open.
function trimBareUrl(match: string): string {
  let url = match.replace(TRAILING_PUNCTUATION, "");
  while (url.endsWith(")") && count(url, ")") > count(url, "(")) {
    url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, "");
  }
  return url;
}

/** Web links in one message's prose, Markdown links first; code and images are skipped. */
function messageLinks(text: string): ReadonlyArray<{ url: string; label: string | null }> {
  const prose = text.replace(FENCED_CODE, " ").replace(INLINE_CODE, " ");
  const labels = new Map<string, string | null>();
  const images = new Set<string>();
  for (const [, bang, rawLabel = "", url = ""] of prose.matchAll(MARKDOWN_LINK)) {
    if (bang === "!") {
      images.add(url);
      continue;
    }
    const label = rawLabel.trim();
    if (labels.get(url) === undefined || labels.get(url) === null) {
      labels.set(url, label === "" || label === url ? null : label);
    }
  }
  for (const [match] of prose.matchAll(BARE_URL)) {
    const url = trimBareUrl(match);
    if (url.length > "https://".length && !images.has(url) && !labels.has(url)) {
      labels.set(url, null);
    }
  }
  return [...labels].map(([url, label]) => ({ url, label }));
}

/** Web links from every message, newest mention first, each URL once. */
export function threadLinks(
  messages: ReadonlyArray<ThreadMediaMessage>,
): ReadonlyArray<ThreadLinkEntry> {
  const seen = new Set<string>();
  const links: ThreadLinkEntry[] = [];
  for (const message of messages) {
    for (const { url, label } of messageLinks(message.text)) {
      if (seen.has(url)) continue;
      seen.add(url);
      links.push({ url, label, at: message.at });
    }
  }
  return links;
}

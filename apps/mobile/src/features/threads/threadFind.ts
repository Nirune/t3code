import type { MessageId } from "@t3tools/contracts";

// The header's "Find in thread" opens the find bar that the thread screen draws. The bar and the
// match list sheet it opens share the match the feed last scrolled to.
let openKey: string | null = null;
let currentMatch: MessageId | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function openThreadFind(threadKey: string) {
  if (openKey === threadKey) return;
  openKey = threadKey;
  currentMatch = null;
  notify();
}

export function closeThreadFind(threadKey: string) {
  if (openKey !== threadKey) return;
  openKey = null;
  currentMatch = null;
  notify();
}

export function setThreadFindMatch(messageId: MessageId | null) {
  if (currentMatch === messageId) return;
  currentMatch = messageId;
  notify();
}

export const threadFindOpenKey = () => openKey;
export const threadFindMatch = () => currentMatch;

export function subscribeThreadFind(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

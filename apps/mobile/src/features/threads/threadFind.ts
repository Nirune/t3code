// The header's "Find in thread" opens the find bar that the thread screen draws.
let openKey: string | null = null;
const listeners = new Set<() => void>();

function set(next: string | null) {
  if (openKey === next) return;
  openKey = next;
  for (const listener of listeners) listener();
}

export const openThreadFind = (threadKey: string) => set(threadKey);

export function closeThreadFind(threadKey: string) {
  if (openKey === threadKey) set(null);
}

export const threadFindOpenKey = () => openKey;

export function subscribeThreadFind(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

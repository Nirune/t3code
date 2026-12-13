/** The text the thread's find bar is looking for; every markdown view paints its matches. */
let query = "";
const listeners = new Set<() => void>();

export function setThreadFindQuery(next: string) {
  if (query === next) return;
  query = next;
  for (const listener of listeners) listener();
}

export const threadFindQuery = () => query;

export function subscribeThreadFindQuery(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const FIND_MATCH_COLOR = "rgba(255, 160, 0, 0.45)";
const MAX_MATCHES = 100;

/** Case-insensitive matches of `query` in the text a markdown view shows, as highlight ranges. */
export function findMatchRanges(
  text: string,
  query: string,
): ReadonlyArray<{ readonly start: number; readonly end: number }> {
  const needle = query.trim().normalize("NFC").toLowerCase();
  const haystack = text.toLowerCase();
  // shortcut: a few characters change length when lowercased, which would shift every offset, so skip those texts.
  if (needle === "" || haystack.length !== text.length) return [];
  const ranges: { start: number; end: number }[] = [];
  for (
    let at = haystack.indexOf(needle);
    at !== -1 && ranges.length < MAX_MATCHES;
    at = haystack.indexOf(needle, at + needle.length)
  ) {
    ranges.push({ start: at, end: at + needle.length });
  }
  return ranges;
}

import { createContext } from "react";

/**
 * What the thread's find bar is looking for, and the colors it paints with (the active theme's,
 * set by the bar): every markdown view paints its matches, and the ones in the current message
 * stand out.
 */
type FindState = { readonly query: string; readonly soft: string; readonly strong: string };
let state: FindState = { query: "", soft: "", strong: "" };
const listeners = new Set<() => void>();

function update(next: Partial<FindState>) {
  const merged = { ...state, ...next };
  if (
    merged.query === state.query &&
    merged.soft === state.soft &&
    merged.strong === state.strong
  ) {
    return;
  }
  state = merged;
  for (const listener of listeners) listener();
}

export const setThreadFindQuery = (query: string) => update({ query });
export const setThreadFindColors = (soft: string, strong: string) => update({ soft, strong });
export const threadFindQuery = () => state.query;
export const threadFindState = () => state;

export function subscribeThreadFindQuery(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether the message row under it is the one the find bar is on. */
export const FindCurrentRowContext = createContext(false);

/** `color` with the given opacity, for the hex and rgb() colors a theme resolves to. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim());
  if (hex) {
    const digits = hex[1]!.length === 3 ? [...hex[1]!].map((c) => c + c).join("") : hex[1]!;
    const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(digits.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(color.trim());
  return rgb ? `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})` : color;
}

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

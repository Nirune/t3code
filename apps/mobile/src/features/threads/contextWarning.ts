/** The percent of the context window from which the header and the info sheet start to warn. */
export const CONTEXT_WARN_PERCENT = 75;
export const CONTEXT_CRITICAL_PERCENT = 90;

export function contextWarningLevel(percent: number | null): "warn" | "critical" | null {
  if (percent === null) return null;
  if (percent >= CONTEXT_CRITICAL_PERCENT) return "critical";
  return percent >= CONTEXT_WARN_PERCENT ? "warn" : null;
}

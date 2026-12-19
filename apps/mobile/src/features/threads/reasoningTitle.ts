/** A reasoning summary's leading `**Title**` line. */
export function reasoningSummaryTitle(text: string): string | null {
  const line = text.trim().split("\n", 1)[0]?.trim() ?? "";
  if (line.length <= 4 || !line.startsWith("**") || !line.endsWith("**")) return null;
  const title = line.slice(2, -2).trim();
  return title === "" || title.includes("**") ? null : title;
}

/** The summary title, or once the thought is settled its first line. */
export function reasoningTitle(text: string, inProgress: boolean): string | null {
  const summary = reasoningSummaryTitle(text);
  if (summary !== null || inProgress) return summary;
  return (
    text
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line !== "") ?? null
  );
}

/** The thought without the summary title its row already shows. */
export function reasoningBody(text: string, inProgress: boolean): string {
  const trimmed = text.trim();
  // The title is still arriving, so there is no body yet.
  if (inProgress && trimmed.startsWith("**") && !trimmed.includes("\n")) return "";
  if (reasoningSummaryTitle(trimmed) === null) return trimmed;
  const rest = trimmed.slice(trimmed.indexOf("\n") + 1).trim();
  return trimmed.includes("\n") && rest !== "" ? rest : trimmed;
}

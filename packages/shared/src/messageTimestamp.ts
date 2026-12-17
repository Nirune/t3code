// oxlint-disable effecttsgo/global-date -- Message times are formatted from wall-clock "now" in the viewer's zone via Intl.
// Formatters pin the default zone when built, and Hermes keeps Date's local offset until a cold
// start (react/react-native#59131), so formatting and day checks follow the zone Intl reports.
function buildFormatters(timeZone: string, locale?: string, is24Hour?: boolean) {
  return {
    timeZone,
    time: new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      ...(is24Hour === undefined ? {} : { hourCycle: is24Hour ? "h23" : "h12" }),
    }),
    date: new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric", timeZone }),
    dateWithYear: new Intl.DateTimeFormat(locale, {
      month: "numeric",
      day: "numeric",
      year: "numeric",
      timeZone,
    }),
    year: new Intl.DateTimeFormat(locale, { year: "numeric", timeZone }),
  };
}

// Reading the zone builds a formatter (tens of µs), so feed rows share one read per second.
const ZONE_RECHECK_MS = 1_000;
let formatters: ReturnType<typeof buildFormatters> | null = null;
let zoneCheckedAt = 0;
function currentFormatters() {
  const now = Date.now();
  if (formatters && Math.abs(now - zoneCheckedAt) < ZONE_RECHECK_MS) return formatters;
  zoneCheckedAt = now;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!formatters || formatters.timeZone !== timeZone) formatters = buildFormatters(timeZone);
  return formatters;
}

/** Time only for today's messages; older ones lead with the day and month. */
export function formatMessageTimestamp(
  input: string,
  nowMs: number = Date.now(),
  f: ReturnType<typeof buildFormatters> = currentFormatters(),
): string {
  const timestamp = Date.parse(input);
  if (Number.isNaN(timestamp)) return "";
  const time = f.time.format(timestamp);
  const dateWithYear = f.dateWithYear.format(timestamp);
  if (dateWithYear === f.dateWithYear.format(nowMs)) return time;
  const sameYear = f.year.format(timestamp) === f.year.format(nowMs);
  return `${sameYear ? f.date.format(timestamp) : dateWithYear} ${time}`;
}

/** `is24Hour` overrides the locale's hour cycle with the system clock preference when known. */
export function createMessageTimeFormatter(is24Hour: boolean | undefined, locale?: string) {
  let cached: ReturnType<typeof buildFormatters> | null = null;
  return (input: string, nowMs?: number): string => {
    const { timeZone } = currentFormatters();
    if (cached?.timeZone !== timeZone) cached = buildFormatters(timeZone, locale, is24Hour);
    return formatMessageTimestamp(input, nowMs, cached);
  };
}

/** `2026-12-17 17:30 +08:00` in the viewer's zone, for text an agent reads. */
export function formatLocalDateTimeWithOffset(timestamp: number): string {
  const { timeZone } = currentFormatters();
  const parts: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(timestamp)) {
    parts[part.type] = part.value;
  }
  const wallMinutes =
    Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    ) / 60_000;
  const offset = Math.round(wallMinutes - Math.floor(timestamp / 60_000));
  const pad = (value: number) => String(value).padStart(2, "0");
  const zone = `${offset < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${zone}`;
}

/** The calendar day of a message in the viewer's zone; equal keys are the same day. */
export function messageDayKey(input: string): string | null {
  const timestamp = Date.parse(input);
  return Number.isNaN(timestamp) ? null : currentFormatters().dateWithYear.format(timestamp);
}

/** A divider's wording for a message's day: today, yesterday, or the date spelled out. */
export function describeMessageDay(
  input: string,
  nowMs: number = Date.now(),
  locale?: string,
): { readonly relative: "today" | "yesterday" | null; readonly text: string } {
  const timestamp = Date.parse(input);
  const { timeZone, dateWithYear, year } = currentFormatters();
  const day = dateWithYear.format(timestamp);
  if (day === dateWithYear.format(nowMs)) return { relative: "today", text: "" };
  if (day === dateWithYear.format(nowMs - 86_400_000)) return { relative: "yesterday", text: "" };
  return {
    relative: null,
    text: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      timeZone,
      ...(year.format(timestamp) === year.format(nowMs) ? {} : { year: "numeric" }),
    }).format(timestamp),
  };
}

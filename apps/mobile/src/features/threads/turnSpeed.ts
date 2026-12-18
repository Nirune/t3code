import { epochMillis } from "./threadExport";

/** Replies shorter than this are mostly time to first token, so their rate says nothing. */
export const MIN_SPEED_DURATION_MS = 2_000;
export const MIN_SPEED_TOKENS = 20;

// Time the model spends waiting on a tool or on the user, not generating.
const WAITING_ITEM_TYPES: ReadonlySet<string> = new Set([
  "command_execution",
  "file_change",
  "file_search",
  "web_search",
  "dynamic_tool",
  "approval_request",
  "user_input_request",
]);

interface SpeedProjection {
  readonly attempts: ReadonlyArray<{ readonly id: string; readonly runId: string }>;
  readonly providerTurns: ReadonlyArray<{
    readonly runAttemptId: string | null;
    readonly status: string;
    readonly startedAt: unknown;
    readonly completedAt: unknown;
    readonly model?: string | undefined;
    readonly turnTokenUsage?:
      | { readonly usageStatus: string; readonly outputTokens?: number | undefined }
      | undefined;
  }>;
  readonly visibleTurnItems: ReadonlyArray<{
    readonly item: {
      readonly type: string;
      readonly runId: string | null;
      readonly startedAt: unknown;
      readonly completedAt: unknown;
      readonly deferredWork?: unknown;
    };
  }>;
}

export interface RunSpeed {
  readonly tokensPerSecond: number;
  /** Time spent generating: the turn's duration without its tool and approval waits. */
  readonly activeMs: number;
  readonly outputTokens: number;
  readonly model: string | null;
}

/**
 * Output tokens over generating time, per run. Skips a run whose work the server folded, that used
 * subagents, or whose turn reported no complete usage: the rate would mislead.
 */
export function runSpeeds(projection: SpeedProjection): Map<string, RunSpeed> {
  const runByAttempt = new Map(projection.attempts.map((attempt) => [attempt.id, attempt.runId]));
  const turnsByRun = new Map<string, Array<SpeedProjection["providerTurns"][number]>>();
  for (const turn of projection.providerTurns) {
    if (turn.status !== "completed" || turn.runAttemptId === null) continue;
    const runId = runByAttempt.get(turn.runAttemptId);
    if (runId === undefined) continue;
    const turns = turnsByRun.get(runId);
    if (turns === undefined) turnsByRun.set(runId, [turn]);
    else turns.push(turn);
  }
  const itemsByRun = new Map<string, Array<SpeedProjection["visibleTurnItems"][number]["item"]>>();
  for (const { item } of projection.visibleTurnItems) {
    if (item.runId === null || !turnsByRun.has(item.runId)) continue;
    const items = itemsByRun.get(item.runId);
    if (items === undefined) itemsByRun.set(item.runId, [item]);
    else items.push(item);
  }

  const speeds = new Map<string, RunSpeed>();
  for (const [runId, turns] of turnsByRun) {
    const items = itemsByRun.get(runId) ?? [];
    if (items.some((item) => item.deferredWork !== undefined || item.type === "subagent")) continue;
    let outputTokens = 0;
    let activeMs = 0;
    let model: string | null = null;
    let usable = true;
    for (const turn of turns) {
      const { turnTokenUsage } = turn;
      const start = epochMillis(turn.startedAt);
      const end = epochMillis(turn.completedAt);
      if (
        turnTokenUsage === undefined ||
        turnTokenUsage.usageStatus !== "complete" ||
        turnTokenUsage.outputTokens === undefined ||
        start === null ||
        end === null ||
        end <= start
      ) {
        usable = false;
        break;
      }
      const waits: Array<readonly [number, number]> = [];
      for (const item of items) {
        if (!WAITING_ITEM_TYPES.has(item.type)) continue;
        const itemStart = epochMillis(item.startedAt);
        if (itemStart === null) continue;
        const from = Math.max(start, itemStart);
        const to = Math.min(end, epochMillis(item.completedAt) ?? end);
        if (to > from) waits.push([from, to]);
      }
      waits.sort((a, b) => a[0] - b[0]);
      let waitMs = 0;
      let coveredTo = start;
      for (const [from, to] of waits) {
        const clipped = Math.max(from, coveredTo);
        if (to > clipped) waitMs += to - clipped;
        coveredTo = Math.max(coveredTo, to);
      }
      activeMs += end - start - waitMs;
      outputTokens += turnTokenUsage.outputTokens;
      model = turn.model ?? model;
    }
    if (!usable || outputTokens < MIN_SPEED_TOKENS || activeMs < MIN_SPEED_DURATION_MS) continue;
    speeds.set(runId, {
      tokensPerSecond: outputTokens / (activeMs / 1_000),
      activeMs,
      outputTokens,
      model,
    });
  }
  return speeds;
}

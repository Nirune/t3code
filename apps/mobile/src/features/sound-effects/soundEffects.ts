import { isListedThreadLineage } from "@t3tools/contracts";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

export type SoundEffect = "send" | "answered" | "replyDone" | "error" | "needsInput";

/** Inside one burst, only a more urgent sound plays over the last one. */
const PRIORITY: Record<SoundEffect, number> = {
  send: 0,
  answered: 1,
  replyDone: 2,
  error: 3,
  needsInput: 4,
};
const BURST_MS = 1_000;

type ThreadSoundMemory = {
  readonly runId: string | null;
  readonly runStatus: string | null;
  readonly needsInput: boolean;
  readonly limitRunId: string | null;
};

/** A thread that changed in a way worth a notification, not just a sound. */
export type ThreadAlert = {
  readonly shell: EnvironmentThreadShell;
  readonly effect: "needsInput" | "replyDone" | "error";
};

export type ThreadSoundMemories = ReadonlyMap<string, ThreadSoundMemory>;

const ACTIVE_RUN_STATUSES = new Set(["preparing", "queued", "starting", "running", "waiting"]);

function rememberThread(shell: EnvironmentThreadShell): ThreadSoundMemory {
  return {
    runId: shell.latestRun?.runId ?? null,
    runStatus: shell.latestRun?.status ?? null,
    needsInput: shell.hasPendingApprovals || shell.hasPendingUserInput,
    limitRunId: shell.limitRecovery?.runId ?? null,
  };
}

function threadSound(previous: ThreadSoundMemory, next: ThreadSoundMemory): SoundEffect | null {
  if (next.needsInput && !previous.needsInput) return "needsInput";
  if (next.limitRunId !== null && next.limitRunId !== previous.limitRunId) return "error";
  const sameRun = next.runId === previous.runId;
  const stillRunning = next.runStatus !== null && ACTIVE_RUN_STATUSES.has(next.runStatus);
  // The wait ended while its run carries on: the user answered or approved, not a cancel.
  if (previous.needsInput && !next.needsInput && sameRun && stillRunning) return "answered";
  // A run that started and ended between two snapshots still counts, unless it was already over.
  const wasActive = sameRun
    ? previous.runStatus !== null && ACTIVE_RUN_STATUSES.has(previous.runStatus)
    : next.runId !== null;
  if (!wasActive || (sameRun && next.runStatus === previous.runStatus)) return null;
  if (next.runStatus === "failed") return "error";
  if (next.runStatus === "completed") return "replyDone";
  return null;
}

/**
 * The most urgent sound the latest thread shells call for. Threads seen for the first time only
 * set a baseline, so loading or reconnecting never plays a backlog.
 */
export function nextThreadSoundEffect(
  previous: ThreadSoundMemories | null,
  shells: ReadonlyArray<EnvironmentThreadShell>,
): {
  readonly memories: ThreadSoundMemories;
  readonly effect: SoundEffect | null;
  readonly alerts: ReadonlyArray<ThreadAlert>;
} {
  const memories = new Map<string, ThreadSoundMemory>();
  const alerts: ThreadAlert[] = [];
  let effect: SoundEffect | null = null;
  for (const shell of shells) {
    if (shell.archivedAt !== null || !isListedThreadLineage(shell.lineage)) continue;
    const key = `${shell.environmentId}:${shell.id}`;
    const next = rememberThread(shell);
    memories.set(key, next);
    const before = previous?.get(key);
    if (before === undefined) continue;
    const sound = threadSound(before, next);
    if (sound !== null && (effect === null || PRIORITY[sound] > PRIORITY[effect])) effect = sound;
    if (sound === "needsInput" || sound === "replyDone" || sound === "error") {
      alerts.push({ shell, effect: sound });
    }
  }
  return { memories, effect, alerts };
}

export function createSoundEffectThrottle() {
  let last: { effect: SoundEffect; at: number } | null = null;
  return (effect: SoundEffect, now: number): boolean => {
    if (last !== null && now - last.at < BURST_MS && PRIORITY[effect] <= PRIORITY[last.effect]) {
      return false;
    }
    last = { effect, at: now };
    return true;
  };
}

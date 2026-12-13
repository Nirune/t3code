import { RunId, ThreadId } from "@t3tools/contracts";
import type {
  EnvironmentThreadShell,
  ThreadRunSummary,
} from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import { createSoundEffectThrottle, nextThreadSoundEffect } from "./soundEffects";

function run(runId: string, status: ThreadRunSummary["status"]): ThreadRunSummary {
  return {
    runId: RunId.make(runId),
    status,
    requestedAt: null,
    startedAt: null,
    completedAt: null,
    assistantMessageId: null,
  };
}

function shell(id: string, overrides: Partial<EnvironmentThreadShell> = {}) {
  return makeThreadShellFixture({ id: ThreadId.make(id), ...overrides });
}

function effectAfter(
  before: ReadonlyArray<EnvironmentThreadShell>,
  after: ReadonlyArray<EnvironmentThreadShell>,
) {
  const baseline = nextThreadSoundEffect(null, before);
  expect(baseline.effect).toBeNull();
  return nextThreadSoundEffect(baseline.memories, after).effect;
}

describe("nextThreadSoundEffect alerts", () => {
  it("lists each thread that finished, failed, or needs input, but not a thread that was answered", () => {
    const a = shell("a", { latestRun: run("r1", "running") });
    const b = shell("b", { latestRun: run("r2", "running") });
    const c = shell("c", { latestRun: run("r3", "running"), hasPendingUserInput: true });
    const baseline = nextThreadSoundEffect(null, [a, b, c]);
    const next = nextThreadSoundEffect(baseline.memories, [
      { ...a, latestRun: run("r1", "completed") },
      { ...b, latestRun: run("r2", "failed") },
      { ...c, hasPendingUserInput: false },
    ]);
    expect(next.alerts.map(({ shell: alerted, effect }) => [alerted.id, effect])).toEqual([
      ["a", "replyDone"],
      ["b", "error"],
    ]);
  });
});

describe("nextThreadSoundEffect", () => {
  it("plays nothing for threads it sees for the first time, even finished ones", () => {
    expect(
      nextThreadSoundEffect(null, [shell("a", { latestRun: run("r1", "completed") })]).effect,
    ).toBeNull();
    expect(
      effectAfter([], [shell("a", { latestRun: run("r1", "failed"), hasPendingApprovals: true })]),
    ).toBeNull();
  });

  it("calls for done, error, and needs input on the right transitions", () => {
    const running = shell("a", { latestRun: run("r1", "running") });
    expect(effectAfter([running], [{ ...running, latestRun: run("r1", "completed") }])).toBe(
      "replyDone",
    );
    expect(effectAfter([running], [{ ...running, latestRun: run("r1", "failed") }])).toBe("error");
    expect(effectAfter([running], [{ ...running, hasPendingUserInput: true }])).toBe("needsInput");
    const asking = { ...running, hasPendingUserInput: true };
    expect(effectAfter([asking], [running])).toBe("answered");
    // A question that ends because the run stopped is not an answer.
    expect(effectAfter([asking], [{ ...running, latestRun: run("r1", "interrupted") }])).toBeNull();
    expect(
      effectAfter([running], [{ ...running, latestRun: run("r1", "interrupted") }]),
    ).toBeNull();
    // A whole run between two snapshots still finishes; an old finished run does not replay.
    const done = shell("b", { latestRun: run("r1", "completed") });
    expect(effectAfter([done], [{ ...done, latestRun: run("r2", "completed") }])).toBe("replyDone");
    expect(effectAfter([done], [{ ...done, title: "renamed" }])).toBeNull();
  });

  it("treats a provider limit as an error and prefers the most urgent sound", () => {
    const a = shell("a", { latestRun: run("r1", "running") });
    const b = shell("b", { latestRun: run("r2", "running") });
    const limited = {
      ...a,
      limitRecovery: {
        runId: RunId.make("r1"),
        resetAt: "2026-12-11T00:00:00.000Z",
        autoResume: true,
      },
    } as EnvironmentThreadShell;
    expect(effectAfter([a], [limited])).toBe("error");
    expect(
      effectAfter(
        [a, b],
        [
          { ...a, latestRun: run("r1", "completed") },
          { ...b, hasPendingApprovals: true },
        ],
      ),
    ).toBe("needsInput");
  });
});

describe("createSoundEffectThrottle", () => {
  it("lets only a more urgent sound through inside a burst", () => {
    const admits = createSoundEffectThrottle();
    expect(admits("replyDone", 0)).toBe(true);
    expect(admits("replyDone", 500)).toBe(false);
    expect(admits("needsInput", 600)).toBe(true);
    expect(admits("replyDone", 2_000)).toBe(true);
  });
});

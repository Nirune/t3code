import { describe, expect, it } from "@effect/vitest";

import { runSpeeds } from "./turnSpeed";

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 18, 12, 0, seconds)).toISOString();

const turn = (overrides: Record<string, unknown> = {}) => ({
  runAttemptId: "attempt1",
  status: "completed",
  startedAt: at(0),
  completedAt: at(30),
  model: "test-model",
  turnTokenUsage: { usageStatus: "complete", outputTokens: 600 },
  ...overrides,
});

const item = (type: string, from: number, to: number, extra: Record<string, unknown> = {}) => ({
  item: { type, runId: "run1", startedAt: at(from), completedAt: at(to), ...extra },
});

const projection = (
  turns: ReadonlyArray<ReturnType<typeof turn>>,
  items: ReadonlyArray<ReturnType<typeof item>> = [],
) => ({
  attempts: [{ id: "attempt1", runId: "run1" }],
  providerTurns: turns,
  visibleTurnItems: items,
});

describe("runSpeeds", () => {
  it("divides output tokens by the turn time without overlapping tool waits", () => {
    const speeds = runSpeeds(
      projection(
        [turn()],
        [
          item("command_execution", 5, 15),
          item("web_search", 10, 20),
          item("reasoning", 0, 30),
          item("approval_request", 28, 40),
        ],
      ),
    );

    // Waits cover 5..20 and 28..30, so 17 of the 30 seconds were spent waiting.
    expect(speeds.get("run1")).toEqual({
      tokensPerSecond: 600 / 13,
      activeMs: 13_000,
      outputTokens: 600,
      model: "test-model",
    });
  });

  it("skips runs whose numbers would mislead", () => {
    const skipped = [
      projection([turn({ turnTokenUsage: { usageStatus: "partial", outputTokens: 600 } })]),
      projection([turn({ turnTokenUsage: undefined })]),
      projection([turn({ turnTokenUsage: { usageStatus: "complete", outputTokens: 5 } })]),
      projection([turn({ completedAt: at(1) })]),
      projection([turn({ status: "interrupted" })]),
      projection([turn()], [item("command_execution", 1, 2, { deferredWork: { cursor: "c" } })]),
      projection([turn()], [item("subagent", 1, 2)]),
    ];

    for (const entry of skipped) expect(runSpeeds(entry).size).toBe(0);
  });

  it("adds up the turns of a run", () => {
    const speeds = runSpeeds({
      attempts: [
        { id: "attempt1", runId: "run1" },
        { id: "attempt2", runId: "run1" },
      ],
      providerTurns: [
        turn({
          startedAt: at(0),
          completedAt: at(10),
          turnTokenUsage: { usageStatus: "complete", outputTokens: 100 },
        }),
        turn({
          runAttemptId: "attempt2",
          startedAt: at(20),
          completedAt: at(30),
          turnTokenUsage: { usageStatus: "complete", outputTokens: 300 },
        }),
      ],
      visibleTurnItems: [],
    });

    expect(speeds.get("run1")?.tokensPerSecond).toBe(20);
  });
});

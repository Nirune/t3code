import { mSource } from "gt-react-native";
import { describe, expect, it } from "vite-plus/test";

import { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts";

import { makeThreadShellFixture } from "../../test-fixtures";
import { localAlertData } from "./localAlert";

const shell = makeThreadShellFixture({
  environmentId: EnvironmentId.make("env/1"),
  id: ThreadId.make("thread 1"),
  title: "Fix the login bug",
  latestRun: {
    runId: RunId.make("run-9"),
    status: "completed",
    requestedAt: null,
    startedAt: null,
    completedAt: null,
    assistantMessageId: null,
  },
});

describe("localAlertData", () => {
  it("points the alert at its thread and says why in English by default", () => {
    expect(localAlertData({ shell, effect: "needsInput" }, mSource)).toEqual({
      alert_id: "env/1:thread 1:run-9:needsInput",
      alert_group: "env/1:thread 1",
      alert_title: "Fix the login bug",
      alert_body: "Needs your input",
      alert_path: "/threads/env%2F1/thread%201",
    });
  });

  it("gives each kind its own body", () => {
    expect(localAlertData({ shell, effect: "replyDone" }, mSource).alert_body).toBe("Finished");
    expect(localAlertData({ shell, effect: "error" }, mSource).alert_body).toBe("Failed");
  });
});

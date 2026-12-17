import { describe, expect, it } from "vite-plus/test";
import type { EnvironmentId, ProviderThreadId, ThreadId } from "@t3tools/contracts";

import { linkSubagentSessions } from "./subagentSessionLinks";

const environmentId = "env-1" as EnvironmentId;
const childThreadId = "thread:subagent:7402833ec8b7fe2e" as ThreadId;
const subagents = [
  {
    providerThreadId:
      "provider-thread:provider:opencode:provider-instance:opencode:native-thread:ses_d7c967401ffe73MCAziQSnNEwe" as ProviderThreadId,
    childThreadId,
  },
];
const link = `<t3-thread://v2/${environmentId}/${childThreadId}>`;

describe("linkSubagentSessions", () => {
  it("turns a subagent's session id in inline code into a link to its thread", () => {
    const result = linkSubagentSessions(
      "Jalan (session `ses_d7c967401ffe73MCAziQSnNEwe`, status completed).",
      environmentId,
      subagents,
    );
    expect(result.markdown).toBe(`Jalan (session ${link}, status completed).`);
    expect([...result.threadIds]).toEqual([childThreadId]);
  });

  it("leaves code blocks, links, and unknown ids alone", () => {
    const markdown = [
      "```",
      "`ses_d7c967401ffe73MCAziQSnNEwe`",
      "```",
      "[`ses_d7c967401ffe73MCAziQSnNEwe`](https://example.com) `ses_unknown`",
    ].join("\n");
    const result = linkSubagentSessions(markdown, environmentId, subagents);
    expect(result.markdown).toBe(markdown);
    expect(result.threadIds.size).toBe(0);
  });
});

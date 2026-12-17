import type { EnvironmentId, OrchestrationV2Subagent, ThreadId } from "@t3tools/contracts";
import { formatThreadLink } from "@t3tools/shared/threadLinks";
import type { Nodes } from "mdast";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { splitLeadingBom } from "./markdownDocument";

const parser = unified().use(remarkParse);
// shortcut: reads the provider's session id (OpenCode `ses_…`) out of T3's provider thread id
// (`…:native-thread:<id>`); switch to a real field if the server ever sends the native id.
const NATIVE_THREAD_ID = /:native-thread:([^:]+)$/;

/**
 * OpenCode-style session chips: inline code that holds one of the thread's subagent session ids
 * becomes a link to that subagent's thread, which renders as a chip with its live title.
 */
export function linkSubagentSessions(
  markdown: string,
  environmentId: EnvironmentId,
  subagents: ReadonlyArray<Pick<OrchestrationV2Subagent, "providerThreadId" | "childThreadId">>,
): { readonly markdown: string; readonly threadIds: ReadonlySet<ThreadId> } {
  const threadIds = new Set<ThreadId>();
  const sessions = new Map<string, ThreadId>();
  for (const { providerThreadId, childThreadId } of subagents) {
    const sessionId = providerThreadId?.match(NATIVE_THREAD_ID)?.[1];
    if (childThreadId !== null && sessionId && markdown.includes(sessionId)) {
      sessions.set(sessionId, childThreadId);
    }
  }
  if (sessions.size === 0) return { markdown, threadIds };

  const [bom, source] = splitLeadingBom(markdown);
  const edits: Array<{
    readonly start: number;
    readonly end: number;
    readonly threadId: ThreadId;
  }> = [];
  const visit = (node: Nodes) => {
    // A link inside a link's text would not be a link.
    if (node.type === "link" || node.type === "linkReference") return;
    if (node.type === "inlineCode") {
      const threadId = sessions.get(node.value.trim());
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (threadId !== undefined && start !== undefined && end !== undefined) {
        edits.push({ start, end, threadId });
        threadIds.add(threadId);
      }
      return;
    }
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(parser.parse(source));
  if (edits.length === 0) return { markdown, threadIds };

  let linked = bom;
  let offset = 0;
  for (const { start, end, threadId } of edits) {
    linked += source.slice(offset, start) + formatThreadLink({ environmentId, threadId });
    offset = end;
  }
  return { markdown: linked + source.slice(offset), threadIds };
}

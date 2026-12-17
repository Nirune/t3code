import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, OrchestrationV2ThreadProjection, ThreadId } from "@t3tools/contracts";
import { parseThreadLinkHref } from "@t3tools/shared/threadLinks";
import { Atom } from "effect/reactivity";

import { contextChipPresentation } from "../../lib/composerChipPresentation";
import { CONTEXT_CHIP_ICON_SOURCES } from "../../lib/contextChipIcons.generated";
import { linkSubagentSessions } from "../../lib/subagentSessionLinks";
import type { MarkdownLinkCustomization } from "../../native/SelectableMarkdownText.types";
import { environmentThreadDetails } from "../../state/threads";

const NO_SUBAGENTS = Atom.make<Pick<OrchestrationV2ThreadProjection, "runs" | "subagents"> | null>(
  null,
).pipe(Atom.withLabel("mobile-subagent-session-links:empty"));

const SUBAGENT_SESSION_CHIP: MarkdownLinkCustomization = {
  icon: CONTEXT_CHIP_ICON_SOURCES.bot,
  chip: { accent: contextChipPresentation("thread").accent, tintsIcon: true },
};

/**
 * Links the subagent session ids a reply mentions to the subagents' threads (see
 * `linkSubagentSessions`), and gives those links a bot chip. Off while `threadId` is undefined.
 */
export function useSubagentSessionLinks(
  markdown: string,
  environmentId: EnvironmentId,
  threadId: ThreadId | undefined,
) {
  const source = useAtomValue(
    threadId === undefined
      ? NO_SUBAGENTS
      : environmentThreadDetails.subagentsSourceAtom(scopeThreadRef(environmentId, threadId)),
  );
  const linked = linkSubagentSessions(markdown, environmentId, source?.subagents ?? []);
  return {
    markdown: linked.markdown,
    chip: (href: string): MarkdownLinkCustomization | undefined => {
      if (linked.threadIds.size === 0) return undefined;
      const link = parseThreadLinkHref(href);
      return link !== null && linked.threadIds.has(link.threadId)
        ? SUBAGENT_SESSION_CHIP
        : undefined;
    },
  };
}

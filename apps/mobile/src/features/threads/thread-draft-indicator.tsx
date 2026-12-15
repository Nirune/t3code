import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { composerDraftsAtom } from "../../state/use-composer-drafts";

// One atom per thread, so a keystroke in one composer only re-renders the row whose answer flips.
const threadHasDraftAtom = Atom.family((threadKey: string) =>
  Atom.make((get) => {
    const draft = get(composerDraftsAtom)[threadKey];
    return draft !== undefined && (draft.text.trim().length > 0 || draft.attachments.length > 0);
  }),
);

const threadDraftPreviewAtom = Atom.family((threadKey: string) =>
  Atom.make((get) => {
    const draft = get(composerDraftsAtom)[threadKey];
    if (draft === undefined) return null;
    const firstLine = draft.text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    return firstLine ?? null;
  }),
);

/** Whether the thread's composer holds a message that was never sent. */
export function useThreadHasDraft(environmentId: EnvironmentId, threadId: ThreadId): boolean {
  return useAtomValue(threadHasDraftAtom(scopedThreadKey({ environmentId, threadId })));
}

/** First non-empty line of the thread's unsent draft text, or null. */
export function useThreadDraftPreview(
  environmentId: EnvironmentId,
  threadId: ThreadId,
): string | null {
  return useAtomValue(threadDraftPreviewAtom(scopedThreadKey({ environmentId, threadId })));
}

/** A document glyph and "Draft", at the row's muted colors, for a thread with an unsent message. */
export function ThreadDraftBadge(props: {
  readonly selected?: boolean;
  readonly textClassName: string;
}) {
  const gt = useGT();
  return (
    <View className="flex-row items-center gap-1">
      <SymbolView
        name="doc.text"
        size={11}
        tintColorClassName={
          props.selected ? "accent-user-bubble-foreground-muted" : "accent-foreground-muted"
        }
        type="monochrome"
      />
      <Text className={cn("text-xs", props.textClassName)} numberOfLines={1}>
        {gt({ context: "label on a thread row that has an unsent message" })`Draft`}
      </Text>
    </View>
  );
}

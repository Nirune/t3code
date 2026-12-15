import { useAtomValue } from "@effect/atom-react";
import { AuthTerminalReadScope, type EnvironmentId, type ThreadId } from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { useEnvironmentScope } from "../../state/session";
import { terminalEnvironment } from "../../state/terminal";

const EMPTY_COUNT_ATOM = Atom.make(0);

// Derived per thread so a terminal change in one thread only re-renders that row.
const threadRunningTerminalCountAtom = Atom.family((key: string) => {
  const [environmentId, threadId] = JSON.parse(key) as [EnvironmentId, ThreadId];
  return Atom.make((get) => {
    const metadata = get(terminalEnvironment.metadata({ environmentId, input: null }));
    if (!AsyncResult.isSuccess(metadata)) return 0;
    let count = 0;
    for (const terminal of metadata.value) {
      if (
        terminal.threadId === threadId &&
        terminal.status === "running" &&
        terminal.hasRunningSubprocess
      ) {
        count += 1;
      }
    }
    return count;
  });
});

/** Number of live terminals with an active subprocess running in this thread. */
export function useThreadRunningTerminalCount(
  environmentId: EnvironmentId,
  threadId: ThreadId,
): number {
  const canRead = useEnvironmentScope(environmentId, AuthTerminalReadScope);
  return useAtomValue(
    canRead
      ? threadRunningTerminalCountAtom(JSON.stringify([environmentId, threadId]))
      : EMPTY_COUNT_ATOM,
  );
}

/** Terminal glyph (plus count when > 1) shown beside Draft for threads with active terminal commands. */
export function ThreadRunningTerminalBadge(props: {
  readonly count: number;
  readonly selected?: boolean;
}) {
  if (props.count <= 0) return null;
  return (
    <View className="flex-row items-center gap-0.5">
      <SymbolView
        name="terminal"
        size={12}
        tintColorClassName={
          props.selected ? "accent-user-bubble-foreground-muted" : "accent-adaptive-emerald-600-400"
        }
        type="monochrome"
      />
      {props.count > 1 ? (
        <Text
          className={cn(
            "font-mono text-xs tabular-nums",
            props.selected ? "text-user-bubble-foreground-muted" : "text-adaptive-emerald-600-400",
          )}
          numberOfLines={1}
        >
          {props.count}
        </Text>
      ) : null}
    </View>
  );
}

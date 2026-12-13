import type { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import * as Haptics from "expo-haptics";
import { useGT } from "gt-react-native";
import { useEffect, useRef, useState } from "react";
import { View, type TextInputInstance } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { IconButton } from "../../components/ui/IconButton";
import { SearchField } from "../../components/ui/SearchField";
import { environmentThreadDetails } from "../../state/threads";
import { setThreadFindQuery } from "../../native/threadFindHighlight";
import { closeThreadFind } from "./threadFind";
import { requestThreadMessageJump } from "./threadMessageJump";
import { searchThreadMessages } from "./threadMessageSearch";

/**
 * Find in the open thread: matches run newest first, the arrows walk to older and newer ones, and
 * each stop scrolls the feed there, and the query is reported so every message paints its matches.
 */
export function ThreadFindBar(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly threadKey: string;
  readonly top: number;
}) {
  const gt = useGT();
  const inputRef = useRef<TextInputInstance | null>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  // The live items: the quiet structure drops assistant text.
  const items = useAtomValue(
    environmentThreadDetails.visibleTurnItemsAtom({
      environmentId: props.environmentId,
      threadId: props.threadId,
    }),
  );
  const ids = (query.trim() === "" ? [] : searchThreadMessages(items, query)).map(
    (hit) => hit.messageId,
  );
  const current = Math.min(index, ids.length - 1);

  const goTo = (messageId: MessageId | undefined) => {
    if (messageId !== undefined) requestThreadMessageJump(props.threadKey, messageId);
  };
  const changeQuery = (text: string) => {
    setQuery(text);
    setThreadFindQuery(text);
    setIndex(0);
    goTo(text.trim() === "" ? undefined : searchThreadMessages(items, text)[0]?.messageId);
  };
  const step = (delta: 1 | -1) => {
    if (ids.length === 0) return;
    void Haptics.selectionAsync();
    const next = (current + delta + ids.length) % ids.length;
    setIndex(next);
    goTo(ids[next]);
  };
  const { threadKey } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the matches stop painting and the bar closes when it unmounts, such as on a thread switch
  useEffect(
    () => () => {
      setThreadFindQuery("");
      closeThreadFind(threadKey);
    },
    [threadKey],
  );
  const close = () => {
    setThreadFindQuery("");
    closeThreadFind(props.threadKey);
  };

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-3 flex-row items-center gap-1 rounded-3xl border border-border-subtle bg-sheet py-1 pl-1 pr-2"
      style={{ top: props.top }}
    >
      <IconButton accessibilityLabel={gt`Close find`} icon="xmark" onPress={close} />
      <SearchField
        inputRef={inputRef}
        accessibilityLabel={gt`Find in thread`}
        clearAccessibilityLabel={gt`Clear search`}
        placeholder={gt`Find in thread`}
        value={query}
        onChangeText={changeQuery}
        onSubmit={() => step(1)}
      />
      <Text className="min-w-10 text-center text-xs text-foreground-muted">
        {query.trim() === "" ? "" : `${ids.length === 0 ? 0 : current + 1}/${ids.length}`}
      </Text>
      <IconButton
        accessibilityLabel={gt`Older match`}
        icon="chevron.up"
        disabled={ids.length < 2}
        onPress={() => step(1)}
      />
      <IconButton
        accessibilityLabel={gt`Newer match`}
        icon="chevron.down"
        disabled={ids.length < 2}
        onPress={() => step(-1)}
      />
    </View>
  );
}

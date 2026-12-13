import type { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import * as Haptics from "expo-haptics";
import { useGT } from "gt-react-native";
import { useNavigation } from "@react-navigation/native";
import { useResolveClassNames } from "uniwind";
import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View, type TextInputInstance } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { IconButton } from "../../components/ui/IconButton";
import { SearchField } from "../../components/ui/SearchField";
import { environmentThreadDetails } from "../../state/threads";
import {
  setThreadFindColors,
  setThreadFindQuery,
  subscribeThreadFindQuery,
  threadFindQuery,
  withAlpha,
} from "../../native/threadFindHighlight";
import {
  closeThreadFind,
  setThreadFindMatch,
  subscribeThreadFind,
  threadFindMatch,
} from "./threadFind";
import { requestThreadMessageJump } from "./threadMessageJump";
import { searchThreadMessages } from "./threadMessageSearch";

/**
 * Find in the open thread: matches run newest first, the arrows walk to older and newer ones, and
 * each stop scrolls the feed there. The query lives in a store so every message paints its matches
 * and the match list sheet, opened from the counter, edits the same search.
 */
export function ThreadFindBar(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly threadKey: string;
  readonly top: number;
  readonly history:
    | {
        readonly hasMoreHistory: boolean;
        readonly loading: boolean;
        readonly error: string | null;
        readonly onLoadEarlier: () => void;
      }
    | undefined;
}) {
  const gt = useGT();
  const inputRef = useRef<TextInputInstance | null>(null);
  const navigation = useNavigation();
  // Matches get a neutral tint of the theme's text color; the current message's get its accent.
  const soft = StyleSheet.flatten(useResolveClassNames("text-foreground"))?.color;
  const strong = StyleSheet.flatten(useResolveClassNames("text-primary"))?.color;
  const query = useSyncExternalStore(subscribeThreadFindQuery, threadFindQuery);
  const currentMatch = useSyncExternalStore(subscribeThreadFind, threadFindMatch);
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
  const matchIndex = ids.findIndex((id) => id === currentMatch);
  const current = matchIndex < 0 ? 0 : matchIndex;

  const goTo = (messageId: MessageId | undefined) => {
    if (messageId === undefined) return;
    setThreadFindMatch(messageId);
    requestThreadMessageJump(props.threadKey, messageId);
  };
  const changeQuery = (text: string) => {
    setThreadFindQuery(text);
    goTo(text.trim() === "" ? undefined : searchThreadMessages(items, text)[0]?.messageId);
  };
  const step = (delta: 1 | -1) => {
    if (ids.length === 0) return;
    void Haptics.selectionAsync();
    goTo(ids[(current + delta + ids.length) % ids.length]);
  };
  const { threadKey, history } = props;
  // Only the loaded part of a long thread can be searched, so a query pages in the older messages.
  const searchingOlder =
    query.trim() !== "" && history?.hasMoreHistory === true && history.error === null;
  const loadNextPage = searchingOlder && history?.loading === false;
  const loadEarlier = useEffectEvent(() => history?.onLoadEarlier());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pages in older messages one after another while a query is typed, so the search covers the whole thread
  useEffect(() => {
    if (loadNextPage) loadEarlier();
  }, [loadNextPage]);
  const softColor = typeof soft === "string" ? withAlpha(soft, 0.16) : "";
  const strongColor = typeof strong === "string" ? withAlpha(strong, 0.45) : "";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publishes the active theme's highlight colors to the markdown views
  useEffect(() => {
    setThreadFindColors(softColor, strongColor);
  }, [softColor, strongColor]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the matches stop painting and the bar closes when it unmounts, such as on a thread switch
  useEffect(
    () => () => {
      setThreadFindQuery("");
      closeThreadFind(threadKey);
    },
    [threadKey],
  );
  const openList = () =>
    navigation.navigate("ThreadMessageSearch", {
      environmentId: props.environmentId,
      threadId: props.threadId,
    });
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
      {query.trim() === "" ? (
        <IconButton accessibilityLabel={gt`List messages`} icon="list.number" onPress={openList} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={gt`List messages`}
          hitSlop={8}
          className="min-w-10 items-center"
          onPress={openList}
        >
          <Text className="text-xs text-foreground-muted">
            {`${ids.length === 0 ? 0 : current + 1}/${ids.length}${searchingOlder ? "+" : ""}`}
          </Text>
        </Pressable>
      )}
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

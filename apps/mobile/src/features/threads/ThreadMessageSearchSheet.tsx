import { LegendList } from "@legendapp/list/react-native";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import * as Haptics from "expo-haptics";
import { T, useGT } from "gt-react-native";
import { useRef, useSyncExternalStore } from "react";
import { Pressable, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text } from "../../components/ui/AppText";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SearchField } from "../../components/ui/SearchField";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { environmentThreadDetails } from "../../state/threads";
import {
  setThreadFindQuery,
  subscribeThreadFindQuery,
  threadFindQuery,
} from "../../native/threadFindHighlight";
import { setThreadFindMatch } from "./threadFind";
import { requestThreadMessageJump } from "./threadMessageJump";
import { searchThreadMessages, type ThreadMessageHit } from "./threadMessageSearch";

type ThreadMessageSearchTarget = {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
};

/**
 * The list behind the find bar: the thread's prompts, or the messages matching the shared query.
 * The one tapped becomes the bar's current match and the thread scrolls to it.
 */
export function ThreadMessageSearchSheet({ route }: StaticScreenProps<ThreadMessageSearchTarget>) {
  const gt = useGT();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInputInstance | null>(null);
  const query = useSyncExternalStore(subscribeThreadFindQuery, threadFindQuery);
  const target = route.params;
  // The live items: the quiet structure drops assistant text.
  const items = useAtomValue(environmentThreadDetails.visibleTurnItemsAtom(target));
  const hits = searchThreadMessages(items, query);

  const open = (hit: ThreadMessageHit) => {
    void Haptics.selectionAsync();
    setThreadFindMatch(hit.messageId);
    requestThreadMessageJump(scopedThreadKey(target.environmentId, target.threadId), hit.messageId);
    navigation.goBack();
  };

  return (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader title={gt`Search in thread`} onClose={() => navigation.goBack()} />
      <ScreenContent>
        <View className="px-5 pb-2 pt-2">
          <SearchField
            inputRef={inputRef}
            accessibilityLabel={gt`Search in thread`}
            clearAccessibilityLabel={gt`Clear search`}
            placeholder={gt`Search messages`}
            value={query}
            onChangeText={setThreadFindQuery}
            autoFocus={query === ""}
          />
        </View>
        <LegendList
          renderScrollComponent={NativeScrollView}
          className="flex-1"
          data={hits}
          estimatedItemSize={72}
          keyExtractor={(hit) => hit.messageId}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          ListEmptyComponent={
            <Text className="px-5 pt-6 text-center text-sm text-foreground-muted">
              {query.trim() === "" ? <T>No prompts yet.</T> : <T>No messages match.</T>}
            </Text>
          }
          renderItem={({ item: hit }) => (
            <Pressable
              accessibilityRole="button"
              className="gap-0.5 border-b border-border-subtle px-5 py-3 active:bg-subtle-strong"
              onPress={() => open(hit)}
            >
              {query.trim() === "" ? null : (
                <Text className="text-xs text-foreground-muted">
                  {hit.role === "user" ? <T>You</T> : <T>Assistant</T>}
                </Text>
              )}
              <Text className="text-sm text-foreground" numberOfLines={3}>
                {hit.snippet}
              </Text>
            </Pressable>
          )}
        />
      </ScreenContent>
    </View>
  );
}

import { useAtomValue } from "@effect/atom-react";
import { LegendList } from "@legendapp/list/react-native";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import * as Haptics from "expo-haptics";
import { T, useGT, useLocale } from "gt-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Pressable, ToastAndroid, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SearchField } from "../../components/ui/SearchField";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { canSaveToDocuments, saveToDocuments } from "../../lib/saveToDocuments";
import { shareFileFromSource } from "../../lib/shareFileFromSource";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { useThreadShell } from "../../state/entities";
import {
  environmentThreadDetails,
  threadEnvironment,
  useEnvironmentThread,
} from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  exportFileName,
  listExportMessages,
  threadToMarkdown,
  type ExportMessage,
} from "./threadExport";

type ThreadExportTarget = {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
};

// A stuck load (one that changes nothing) must not loop for ever.
const MAX_HISTORY_LOADS = 300;

// Module level: the React Compiler cannot compile a component holding `import()`.
async function writeExportFile(title: string, chosen: ReadonlyArray<ExportMessage>) {
  const { Directory, File, Paths } = await import("expo-file-system");
  const directory = new Directory(Paths.cache, "thread-exports");
  directory.create({ idempotent: true, intermediates: true });
  const file = new File(directory, exportFileName(title));
  file.create({ overwrite: true });
  file.write(threadToMarkdown(title, chosen));
  return file;
}

/**
 * Picks messages of the open thread and shares them as a Markdown file. Every message starts
 * selected, so exporting the whole thread is one tap; search narrows the list, select all and
 * none act on what is listed, and Range selects from one tapped message to the next.
 */
export function ThreadExportSheet({ route }: StaticScreenProps<ThreadExportTarget>) {
  const gt = useGT();
  const locale = useLocale();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInputInstance | null>(null);
  const target = route.params;
  const thread = useThreadShell(target);
  const items = useAtomValue(environmentThreadDetails.visibleTurnItemsAtom(target));
  const history = useEnvironmentThread(target.environmentId, target.threadId).history;
  const loadEarlier = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    label: "load earlier thread history",
    reportFailure: false,
  });
  const messages = listExportMessages(items);

  const [query, setQuery] = useState("");
  const [deselected, setDeselected] = useState<ReadonlySet<string>>(new Set());
  const [range, setRange] = useState<{ readonly on: boolean; readonly anchor: string | null }>({
    on: false,
    anchor: null,
  });
  const [sharing, setSharing] = useState(false);
  // Only what has loaded can be exported, so the rest of the history pages in: gaps a find jump
  // left, then the older pages, then turns whose replies the server held back.
  const loadsRef = useRef(0);
  const workRequestedRef = useRef(new Set<string>());
  const loadNext = useEffectEvent(() => {
    // A stuck load (one that changes nothing) must not loop for ever.
    if (history.loading || history.error !== null || loadsRef.current >= MAX_HISTORY_LOADS) return;
    const gap = history.gaps?.[0];
    const held = items.find(
      ({ item }) =>
        item.deferredWork?.deferredTurn === true && !workRequestedRef.current.has(item.id),
    );
    const input = gap
      ? { gapSeamItemId: gap.seamItemId }
      : history.hasMoreHistory
        ? {}
        : held
          ? { workAnchorId: held.item.id }
          : null;
    if (input === null) return;
    loadsRef.current += 1;
    if (!gap && !history.hasMoreHistory && held) workRequestedRef.current.add(held.item.id);
    void loadEarlier({
      environmentId: target.environmentId,
      input: { threadId: target.threadId, ...input },
    });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the thread's history page after page, so the list covers all of it
  useEffect(() => {
    loadNext();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- each page that finishes loading must start the next
  }, [history.loading, history.error, history.hasMoreHistory, history.gaps?.length, items.length]);
  const loadingHistory =
    history.error === null &&
    (history.loading || history.hasMoreHistory || (history.gaps?.length ?? 0) > 0);

  const needle = query.trim().toLowerCase();
  const shown =
    needle === ""
      ? messages
      : messages.filter((message) => message.text.toLowerCase().includes(needle));
  const selectedCount = messages.filter((message) => !deselected.has(message.messageId)).length;

  const setSelected = (ids: ReadonlyArray<string>, selected: boolean) =>
    setDeselected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (selected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  const press = (message: ExportMessage) => {
    void Haptics.selectionAsync();
    if (!range.on) {
      setSelected([message.messageId], deselected.has(message.messageId));
      return;
    }
    if (range.anchor === null) {
      setRange({ on: true, anchor: message.messageId });
      return;
    }
    const from = messages.findIndex((entry) => entry.messageId === range.anchor);
    const to = messages.findIndex((entry) => entry.messageId === message.messageId);
    const [start, end] = from <= to ? [from, to] : [to, from];
    setDeselected(
      new Set(
        messages.filter((_, index) => index < start || index > end).map((entry) => entry.messageId),
      ),
    );
    setRange({ on: false, anchor: null });
  };

  // The chosen messages as a Markdown file in the cache, which sharing and saving both read.
  const writeFile = () =>
    writeExportFile(
      thread?.title ?? "",
      messages.filter((message) => !deselected.has(message.messageId)),
    );
  const exportAs =
    (deliver: (file: { readonly uri: string; readonly name: string }) => Promise<void>) =>
    async () => {
      setSharing(true);
      try {
        await deliver(await writeFile());
      } catch (error) {
        Dialog.alert(gt`Could not export`, error instanceof Error ? error.message : String(error));
      }
      setSharing(false);
    };
  const share = exportAs((file) =>
    shareFileFromSource(
      file.uri,
      { mimeType: "text/markdown", dialogTitle: gt`Export as Markdown` },
      "thread-export",
    ),
  );
  const save = exportAs(async (file) => {
    await saveToDocuments(file.uri, "text/markdown", file.name);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    ToastAndroid.show(gt`Saved to ${{ folder: "Documents/T3 Code" }}`, ToastAndroid.SHORT);
  });

  const formatTime = (at: number | null) =>
    at === null
      ? ""
      : new Date(at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });

  return (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader title={gt`Export as Markdown`} onClose={() => navigation.goBack()} />
      <ScreenContent>
        <View className="gap-2 px-5 pb-2 pt-2">
          <SearchField
            inputRef={inputRef}
            autoFocus={false}
            accessibilityLabel={gt`Search messages`}
            clearAccessibilityLabel={gt`Clear search`}
            placeholder={gt`Search messages`}
            value={query}
            onChangeText={setQuery}
          />
          <View className="flex-row items-center gap-2">
            <Button
              size="compact"
              tone="secondary"
              label={gt`Select all`}
              onPress={() =>
                setSelected(
                  shown.map((message) => message.messageId),
                  true,
                )
              }
            />
            <Button
              size="compact"
              tone="secondary"
              label={gt`Select none`}
              onPress={() =>
                setSelected(
                  shown.map((message) => message.messageId),
                  false,
                )
              }
            />
            <Button
              size="compact"
              tone={range.on ? "primary" : "secondary"}
              label={gt`Range`}
              onPress={() => setRange((current) => ({ on: !current.on, anchor: null }))}
            />
          </View>
          {range.on ? (
            <Text className="text-xs text-foreground-muted">
              {range.anchor === null ? <T>Tap the first message.</T> : <T>Now tap the last one.</T>}
            </Text>
          ) : loadingHistory ? (
            <Text className="text-xs text-foreground-muted">
              <T>Loading earlier messages…</T>
            </Text>
          ) : null}
        </View>
        <LegendList
          renderScrollComponent={NativeScrollView}
          className="flex-1"
          data={shown}
          extraData={{ deselected, anchor: range.anchor }}
          estimatedItemSize={72}
          keyExtractor={(message) => message.messageId}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          contentContainerStyle={{ paddingBottom: 8 }}
          ListEmptyComponent={
            <Text className="px-5 pt-6 text-center text-sm text-foreground-muted">
              <T>No messages match.</T>
            </Text>
          }
          renderItem={({ item: message }) => {
            const selected = !deselected.has(message.messageId);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                className={
                  range.anchor === message.messageId
                    ? "flex-row items-center gap-3 border-b border-border-subtle bg-subtle-strong px-5 py-3"
                    : "flex-row items-center gap-3 border-b border-border-subtle px-5 py-3 active:bg-subtle-strong"
                }
                onPress={() => press(message)}
              >
                <SymbolView
                  name={selected ? "checkmark.circle.fill" : "circle"}
                  size={22}
                  tintColorClassName={selected ? "accent-focus" : "accent-foreground-muted"}
                />
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-xs text-foreground-muted">
                    {message.role === "user" ? gt`You` : gt`Assistant`}
                    {message.at === null ? "" : ` · ${formatTime(message.at)}`}
                  </Text>
                  <Text className="text-sm text-foreground" numberOfLines={2}>
                    {message.text.trim() || message.attachments.join(", ")}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
        <View
          className="border-t border-border-subtle px-5 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="flex-row gap-2">
            {canSaveToDocuments() ? (
              <Button
                tone="secondary"
                label={gt`Save`}
                icon="arrow.down"
                disabled={selectedCount === 0 || sharing}
                onPress={() => void save()}
              />
            ) : null}
            <View className="flex-1">
              <Button
                label={gt`Share ${{ count: selectedCount }} selected`}
                disabled={selectedCount === 0}
                loading={sharing}
                onPress={() => void share()}
              />
            </View>
          </View>
        </View>
      </ScreenContent>
    </View>
  );
}

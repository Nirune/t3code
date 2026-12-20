import { useAtomValue } from "@effect/atom-react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { threadHasUnseenCompletion } from "@t3tools/client-runtime/state/thread-list";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  IDLE_THREAD_SELECTION,
  type ThreadSelectionState,
} from "@t3tools/client-runtime/state/thread-selection";
import { AsyncResult } from "effect/reactivity";
import { part, plural, useGT, useMessages } from "gt-react-native";
import { useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../components/ui/AppBar";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { useContentTopInset } from "../../components/ui/useBarInset";
import { relativeTime } from "../../lib/time";
import { uuidv4 } from "../../lib/uuid";
import { mobilePreferencesAtom } from "../../state/preferences";
import { steadyNavigationThreadShellsAtom } from "../../state/threads";
import { threadListEnvironmentsAtom } from "../../state/presentation";
import { threadRowPermissionsAtom } from "../../state/thread-row-permissions-atom";
import { WorkspaceBrandTitle } from "../layout/workspace/WorkspaceBrandTitle";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { useWorkspaceTabControls } from "../layout/workspace/WorkspaceTabsContext";
import { useThreadListActions } from "../home/useThreadListActions";
import { ThreadUndoNotice } from "../home/ThreadUndoNotice";
import { openSettings } from "../settings/settings-navigation";
import { cn } from "../../lib/cn";
import { classifyChatThreadTone } from "../threads/chat-list-helpers";
import { ThreadListRow } from "../threads/thread-list-items";
import { resolveThreadListRowStatus } from "../threads/threadList";
import { useThreadRowLayout, useThreadSwipes } from "../threads/thread-row-layout";
import { useThreadRowProviderInstanceResolver } from "../threads/thread-provider-instance";
import { useThreadListNow } from "../threads/use-thread-list-now";
import { useThreadListSnoozePresets } from "../threads/useThreadList";
import { useQueuedThreadKeys } from "../../state/use-thread-outbox";
import { usePendingNewTasks, type PendingNewTask } from "../../state/use-pending-new-tasks";
import { usePendingTaskListActions } from "../home/usePendingTaskListActions";
import { useOpenThreadPullRequests } from "../threads/use-open-thread-pull-requests";
import { useThreadListSelection } from "../threads/ThreadListSelectionBar";
import { SwipeableScrollGateProvider, useSwipeableScrollGate } from "../home/thread-swipe-actions";
import type { ThreadPrPresentation } from "../../state/thread-pr-presentation";
import type { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { BotAvatar } from "./BotAvatar";
import { botWorkspaceKey, indexBotsByWorkspace, type Bot } from "./bots";
import { useOpenBot } from "./useOpenBot";

interface BotThreadEntry {
  readonly thread: EnvironmentThreadShell;
  readonly bot: Bot;
  readonly timestamp: string;
}

function BotTile(props: {
  readonly bot: Bot;
  readonly chatCount: number;
  readonly onOpen: (bot: Bot) => void;
  readonly onEdit: (bot: Bot) => void;
}) {
  const gt = useGT();
  const chatSummary =
    props.chatCount > 0
      ? gt`${plural(
          { count: props.chatCount },
          {
            one: part`${{ count: props.chatCount }} chat`,
            other: part`${{ count: props.chatCount }} chats`,
          },
        )}`
      : gt`Tap to chat`;
  const subtitle = props.bot.model?.model
    ? props.chatCount > 0
      ? `${props.bot.model.model} · ${chatSummary}`
      : props.bot.model.model
    : chatSummary;

  return (
    <View className="w-1/2 p-1.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.bot.name}
        onPress={() => props.onOpen(props.bot)}
        onLongPress={() => props.onEdit(props.bot)}
        className="min-h-[118px] justify-between rounded-2xl border border-border-subtle bg-grouped-card p-3.5 active:bg-subtle"
      >
        <View className="flex-row items-start justify-between gap-2">
          <BotAvatar shape={props.bot.avatar} color={props.bot.color} size={38} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={gt`Edit ${{ name: props.bot.name }}`}
            onPress={(event) => {
              event.stopPropagation();
              props.onEdit(props.bot);
            }}
            hitSlop={8}
            className="h-8 w-8 items-center justify-center rounded-full active:bg-subtle"
          >
            <SymbolView name="slider.horizontal.3" size={16} className="text-foreground-muted" />
          </Pressable>
        </View>
        <View className="mt-3 gap-0.5">
          <Text className="text-base font-t3-semibold text-foreground" numberOfLines={1}>
            {props.bot.name}
          </Text>
          <Text className="text-xs text-foreground-muted" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/** Dedicated Bots hub: saved personas in a 2-column grid with recent bot chats underneath. */
export function BotsScreen(props: { readonly sidebar?: boolean }) {
  const gt = useGT();
  const m = useMessages();
  const navigation = useNavigation<NativeStackNavigationProp<ReactNavigation.RootParamList>>();
  const selectDetail = useSelectWorkspaceDetail();
  const openBot = useOpenBot();
  const insets = useSafeAreaInsets();
  const contentTopInset = useContentTopInset();
  const workspace = useWorkspaceTabControls();
  const rowLayout = useThreadRowLayout();
  const threadSwipes = useThreadSwipes();
  const threadActions = useThreadListActions();
  const listEnvironments = useAtomValue(threadListEnvironmentsAtom);
  const rowPermissionsByEnvironmentId = useAtomValue(threadRowPermissionsAtom);
  const resolveProviderInstance = useThreadRowProviderInstanceResolver(
    listEnvironments.providersByEnvironmentId,
  );
  const openThreadPullRequests = useOpenThreadPullRequests();
  const queuedThreadKeys = useQueuedThreadKeys();
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);
  const { swipeEnabled, scrollGateHandlers } = useSwipeableScrollGate();
  const preferences = useAtomValue(mobilePreferencesAtom);
  const allThreads = useAtomValue(steadyNavigationThreadShellsAtom);
  const allPendingTasks = usePendingNewTasks();
  const { openPendingTask, confirmDeletePendingTask } = usePendingTaskListActions((params) =>
    selectDetail({ name: "Thread", params }),
  );
  const [collapsedBotIds, setCollapsedBotIds] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );
  const [selection, setSelection] = useState<ThreadSelectionState>(IDLE_THREAD_SELECTION);
  const [noticeClearance, setNoticeClearance] = useState(0);

  const bots = useMemo(
    () => (AsyncResult.isSuccess(preferences) ? (preferences.value.bots ?? []) : []),
    [preferences],
  );
  const botByWorkspace = useMemo(() => indexBotsByWorkspace(bots), [bots]);

  const { chatCountByBotId, recentThreads } = useMemo(() => {
    const counts = new Map<string, number>();
    const matched: BotThreadEntry[] = [];
    for (const thread of allThreads) {
      if (thread.archivedAt !== null) continue;
      const bot = botByWorkspace.get(
        botWorkspaceKey(String(thread.environmentId), String(thread.projectId)),
      );
      if (!bot) continue;
      counts.set(bot.id, (counts.get(bot.id) ?? 0) + 1);
      matched.push({
        thread,
        bot,
        timestamp: resolveThreadActivityTimestamp(thread) ?? thread.createdAt,
      });
    }
    matched.sort((left, right) => {
      const leftPinned = left.thread.pinnedAt;
      const rightPinned = right.thread.pinnedAt;
      if (leftPinned !== null || rightPinned !== null) {
        if (leftPinned === null) return 1;
        if (rightPinned === null) return -1;
        const pinCompare = rightPinned.localeCompare(leftPinned);
        if (pinCompare !== 0) return pinCompare;
      }
      return right.timestamp.localeCompare(left.timestamp);
    });
    return { chatCountByBotId: counts, recentThreads: matched };
  }, [allThreads, botByWorkspace]);
  const now = useThreadListNow(recentThreads.map(({ thread }) => thread));
  const { presetsByEnvironment: resolvedSnoozePresets } = useThreadListSnoozePresets(
    listEnvironments.snoozePresetsByEnvironmentId,
    now,
  );
  const visibleThreads = useMemo(() => recentThreads.map(({ thread }) => thread), [recentThreads]);
  const { selectionMode, selectedThreadKeys, startSelection, toggleSelection, selectionBar } =
    useThreadListSelection({
      selection,
      onSelectionChange: setSelection,
      visibleThreads,
      active: true,
      now,
      listEnvironments,
      rowPermissionsByEnvironmentId,
      resolvedSnoozePresets,
      queuedThreadKeys,
      actions: threadActions,
    });
  // Home hides bot workspaces from its drafts, so this is the only place a bot's draft shows up.
  const pendingTasksByBotId = useMemo(() => {
    const grouped = new Map<string, PendingNewTask[]>();
    for (const task of allPendingTasks) {
      const bot = botByWorkspace.get(
        botWorkspaceKey(String(task.environmentId), String(task.projectId)),
      );
      if (!bot) continue;
      grouped.set(bot.id, [...(grouped.get(bot.id) ?? []), task]);
    }
    return grouped;
  }, [allPendingTasks, botByWorkspace]);
  const { recentThreadsByBotId } = useMemo(() => {
    const grouped = new Map<string, BotThreadEntry[]>();
    for (const entry of recentThreads) {
      const entries = grouped.get(entry.bot.id) ?? [];
      entries.push(entry);
      grouped.set(entry.bot.id, entries);
    }
    return { recentThreadsByBotId: grouped };
  }, [recentThreads]);

  const editBot = (bot: Bot | null) => {
    void navigation.navigate("BotEditor", bot ? { botId: bot.id } : {});
  };

  const openThread = (thread: EnvironmentThreadShell) => {
    selectDetail({
      name: "Thread",
      params: { environmentId: String(thread.environmentId), threadId: String(thread.id) },
    });
  };

  const toggleBotFolder = (botId: string) => {
    setCollapsedBotIds((current) => {
      const next = new Set(current);
      if (next.has(botId)) next.delete(botId);
      else next.add(botId);
      return next;
    });
  };
  const handleSwipeableClose = (methods: SwipeableMethods) => {
    if (openSwipeableRef.current === methods) openSwipeableRef.current = null;
  };
  const handleSwipeableWillOpen = (methods: SwipeableMethods) => {
    if (openSwipeableRef.current !== methods) {
      openSwipeableRef.current?.close();
      openSwipeableRef.current = methods;
    }
  };
  const openThreadPullRequest = (thread: EnvironmentThreadShell, pr: ThreadPrPresentation) =>
    openThreadPullRequests(thread, pr);
  const bottomPadding =
    Math.max(insets.bottom + 24, workspace?.bottomClearance ?? 0, 24) + noticeClearance;

  const body = (
    <View className="flex-1">
      <SwipeableScrollGateProvider enabled={swipeEnabled}>
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          {...scrollGateHandlers}
          onScrollBeginDrag={(event) => {
            openSwipeableRef.current?.close();
            scrollGateHandlers.onScrollBeginDrag(event);
          }}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingTop: Platform.OS === "ios" ? contentTopInset + 12 : 12,
            paddingBottom: bottomPadding,
          }}
        >
          <View className={props.sidebar ? "px-2.5" : "px-3"}>
            <View className="mb-1.5 flex-row items-center justify-between px-1.5">
              <Text className="text-xs font-t3-semibold uppercase tracking-wide text-foreground-muted">
                {gt({ context: "section header for saved bots grid" })`Saved bots`}
              </Text>
              {bots.length > 0 ? (
                <Text className="text-xs font-t3-medium text-primary">
                  {gt`${plural(
                    { count: bots.length },
                    {
                      one: part`${{ count: bots.length }} active`,
                      other: part`${{ count: bots.length }} active`,
                    },
                  )}`}
                </Text>
              ) : null}
            </View>

            <View className="flex-row flex-wrap">
              {bots.map((bot) => (
                <BotTile
                  key={bot.id}
                  bot={bot}
                  chatCount={chatCountByBotId.get(bot.id) ?? 0}
                  onOpen={(target) => void openBot(target)}
                  onEdit={editBot}
                />
              ))}
              <View className="w-1/2 p-1.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={gt`New bot`}
                  onPress={() => editBot(null)}
                  className="min-h-[118px] items-center justify-center gap-2 rounded-2xl border border-dashed border-foreground/20 bg-grouped-card/40 p-3.5 active:bg-subtle"
                >
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-subtle">
                    <SymbolView name="plus" size={18} className="text-foreground-muted" />
                  </View>
                  <Text className="text-sm font-t3-medium text-foreground-muted">{gt`New bot`}</Text>
                </Pressable>
              </View>
            </View>

            <View className="mb-1 mt-5 flex-row items-center justify-between px-1.5">
              <Text className="text-xs font-t3-semibold uppercase tracking-wide text-foreground-muted">
                {gt({ context: "section header for recent bot threads" })`Recent bot chats`}
              </Text>
              {selectionMode ? (
                <Text className="text-xs font-t3-medium text-foreground-muted">
                  {gt`${plural(
                    { count: selectedThreadKeys.size },
                    {
                      one: part`${{ count: selectedThreadKeys.size }} selected`,
                      other: part`${{ count: selectedThreadKeys.size }} selected`,
                    },
                  )}`}
                </Text>
              ) : null}
            </View>
          </View>

          {recentThreads.length === 0 && pendingTasksByBotId.size === 0 ? (
            <View className="mx-4 mt-1 rounded-2xl border border-border-subtle bg-grouped-card px-4 py-5">
              <Text className="text-sm text-foreground-muted">
                {bots.length === 0
                  ? gt`Create your first bot above to start chatting with a saved persona.`
                  : gt`Tap any bot above to start a new chat.`}
              </Text>
            </View>
          ) : (
            <View>
              {bots.map((bot) => {
                const entries = recentThreadsByBotId.get(bot.id) ?? [];
                const pendingTasks = pendingTasksByBotId.get(bot.id) ?? [];
                if (entries.length === 0 && pendingTasks.length === 0) return null;
                const collapsed = collapsedBotIds.has(bot.id);
                let needsYou = 0;
                let working = 0;
                let ready = 0;
                for (const { thread } of entries) {
                  const status = resolveThreadListRowStatus(thread);
                  const unread = status === "ready" && threadHasUnseenCompletion(thread);
                  const tone = classifyChatThreadTone(status, unread);
                  if (tone === "attention" || tone === "failed") needsYou += 1;
                  else if (tone === "working" || tone === "waiting") working += 1;
                  else if (tone === "ready") ready += 1;
                }
                const summaryParts: Array<{
                  readonly key: string;
                  readonly text: string;
                  readonly className: string;
                }> = [];
                if (needsYou > 0) {
                  summaryParts.push({
                    key: "needsYou",
                    text: `${needsYou} ${gt`Needs you`}`,
                    className: "text-warning-foreground",
                  });
                }
                if (working > 0) {
                  summaryParts.push({
                    key: "working",
                    text: `${working} ${gt`Working`}`,
                    className: "text-primary-text",
                  });
                }
                if (ready > 0) {
                  summaryParts.push({
                    key: "ready",
                    text: `${ready} ${gt`Ready`}`,
                    className: "text-adaptive-emerald-600-400",
                  });
                }
                return (
                  <View key={bot.id}>
                    <View className="mt-2 flex-row items-center px-4 py-1.5">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={bot.name}
                        accessibilityState={{ expanded: !collapsed }}
                        onPress={() => toggleBotFolder(bot.id)}
                        className="min-h-[44px] flex-1 flex-row items-center gap-3 pr-2"
                        style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
                      >
                        <View className="size-[40px] shrink-0 items-center justify-center">
                          <BotAvatar shape={bot.avatar} color={bot.color} size={32} />
                        </View>
                        <View className="min-w-0 flex-1 gap-0.5">
                          <Text
                            className="text-[15px] font-t3-semibold text-foreground"
                            numberOfLines={1}
                          >
                            {bot.name}
                          </Text>
                          {summaryParts.length > 0 ? (
                            <View className="flex-row flex-wrap items-center gap-1">
                              {summaryParts.map((partItem, index) => (
                                <View key={partItem.key} className="flex-row items-center gap-1">
                                  {index > 0 ? (
                                    <Text className="text-xs text-foreground-muted">·</Text>
                                  ) : null}
                                  <Text
                                    className={cn("text-xs font-t3-medium", partItem.className)}
                                    numberOfLines={1}
                                  >
                                    {partItem.text}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          ) : (
                            <Text className="text-xs text-foreground-muted" numberOfLines={1}>
                              {gt`${plural(
                                { count: entries.length },
                                {
                                  one: part`${{ count: entries.length }} chat`,
                                  other: part`${{ count: entries.length }} chats`,
                                },
                              )}`}
                            </Text>
                          )}
                        </View>
                        <Text className="shrink-0 text-xs tabular-nums text-foreground-muted">
                          {entries.length}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={gt`Tap to chat`}
                        className="h-10 w-8 items-center justify-center"
                        onPress={() => void openBot(bot)}
                        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                      >
                        <SymbolView
                          name="plus"
                          size={14}
                          tintColorClassName="accent-foreground-muted"
                          type="monochrome"
                        />
                      </Pressable>
                      <Pressable
                        accessibilityElementsHidden
                        importantForAccessibility="no"
                        className="h-10 w-7 items-center justify-center"
                        onPress={() => toggleBotFolder(bot.id)}
                        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                      >
                        <SymbolView
                          name="chevron.down"
                          size={12}
                          tintColorClassName="accent-foreground-muted"
                          type="monochrome"
                          style={{ transform: [{ rotate: collapsed ? "-90deg" : "0deg" }] }}
                        />
                      </Pressable>
                    </View>
                    {!collapsed ? (
                      <View>
                        {pendingTasks.map((pendingTask) => (
                          <View key={pendingTask.key}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={pendingTask.title}
                              onPress={() => openPendingTask(pendingTask)}
                              onLongPress={() => confirmDeletePendingTask(pendingTask)}
                              className="flex-row items-center gap-2.5 py-2 pl-[68px] pr-4 active:bg-subtle"
                            >
                              <Text
                                className="min-w-0 flex-1 text-[14.5px] font-t3-medium text-foreground"
                                numberOfLines={1}
                              >
                                {pendingTask.title}
                              </Text>
                              <View className="flex-row items-center gap-1">
                                <SymbolView
                                  name="square.and.pencil"
                                  size={12}
                                  tintColorClassName="accent-adaptive-amber-700-300"
                                  type="monochrome"
                                  weight="semibold"
                                />
                                <Text className="text-xs font-t3-bold text-adaptive-amber-700-300">
                                  {gt`Draft`}
                                </Text>
                              </View>
                            </Pressable>
                            <View className="ml-[68px] h-px bg-border-subtle opacity-45" />
                          </View>
                        ))}
                        {entries.map(({ thread, timestamp }, index) => {
                          const threadKey = scopedThreadKey(thread.environmentId, thread.id);
                          const permissions = rowPermissionsByEnvironmentId.get(
                            thread.environmentId,
                          );
                          return (
                            <ThreadListRow
                              key={threadKey}
                              thread={thread}
                              variant="folder"
                              rowLayout={rowLayout}
                              threadSwipes={threadSwipes}
                              pane="screen"
                              selected={false}
                              selectionMode={selectionMode}
                              multiSelected={selectedThreadKeys.has(threadKey)}
                              onStartMultiSelect={startSelection}
                              onToggleMultiSelect={toggleSelection}
                              showTrailingDivider={index < entries.length - 1}
                              hasQueuedMessages={queuedThreadKeys.has(threadKey)}
                              snoozed={thread.snoozedUntil !== null && thread.snoozedUntil > now}
                              pinned={thread.pinnedAt !== null}
                              wokeAt={null}
                              timeLabel={relativeTime(timestamp, undefined, m)}
                              snoozePresetMinute={`${now.slice(0, 16)}:00.000Z`}
                              resolvedSnoozePresets={resolvedSnoozePresets.get(
                                thread.environmentId,
                              )}
                              snoozePresets={listEnvironments.snoozePresetsByEnvironmentId.get(
                                thread.environmentId,
                              )}
                              project={null}
                              projectIconFallbacks={undefined}
                              providerInstance={resolveProviderInstance(thread)}
                              providers={listEnvironments.providersByEnvironmentId.get(
                                thread.environmentId,
                              )}
                              environmentLabel={null}
                              environmentMachine={listEnvironments.machineByEnvironmentId.get(
                                thread.environmentId,
                              )}
                              onSelectThread={openThread}
                              onOpenThreadPullRequests={openThreadPullRequest}
                              onDeleteThread={threadActions.confirmDeleteThread}
                              onNewThreadOnBranch={(target) =>
                                selectDetail({
                                  name: "Thread",
                                  params: {
                                    draft: {
                                      requestId: uuidv4(),
                                      environmentId: String(target.environmentId),
                                      projectId: String(target.projectId),
                                      branch: target.branch,
                                      worktreePath: target.worktreePath,
                                    },
                                  },
                                })
                              }
                              onRenameThread={threadActions.renameThread}
                              onRegenerateThreadTitle={threadActions.regenerateThreadTitle}
                              onSettleThread={threadActions.settleThread}
                              onSnoozeThread={(target, snoozedUntil) => {
                                void threadActions.snoozeThread(target, snoozedUntil);
                              }}
                              onUnsnoozeThread={threadActions.unsnoozeThread}
                              onUnsettleThread={threadActions.unsettleThread}
                              onArchiveThread={threadActions.archiveThread}
                              onPinThread={threadActions.pinThread}
                              onUnpinThread={threadActions.unpinThread}
                              onSetThreadAutoSettle={threadActions.setThreadAutoSettle}
                              settlementSupported={listEnvironments.settlementEnvironmentIds.has(
                                thread.environmentId,
                              )}
                              snoozeSupported={listEnvironments.snoozeEnvironmentIds.has(
                                thread.environmentId,
                              )}
                              pinningSupported={listEnvironments.pinningEnvironmentIds.has(
                                thread.environmentId,
                              )}
                              autoSettleOptOutSupported={listEnvironments.autoSettleOptOutEnvironmentIds.has(
                                thread.environmentId,
                              )}
                              titleRegenerationSupported={listEnvironments.titleRegenerationEnvironmentIds.has(
                                thread.environmentId,
                              )}
                              canOperateThread={permissions?.canOperateThread ?? false}
                              triageOnly={permissions?.triageOnly ?? false}
                              canShareWithGuest={permissions?.canShareWithGuest ?? false}
                              canMoveThreads={permissions?.canMoveThreads ?? false}
                              canGroupThreads={permissions?.canGroupThreads ?? false}
                              onSwipeableClose={handleSwipeableClose}
                              onSwipeableWillOpen={handleSwipeableWillOpen}
                              activationKey={threadKey}
                            />
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SwipeableScrollGateProvider>
      <ThreadUndoNotice
        visible
        onOpenThread={(params) => selectDetail({ name: "Thread", params })}
        onClearanceChange={setNoticeClearance}
        selectionBar={selectionBar}
      />
    </View>
  );

  if (Platform.OS !== "android") {
    return <View className="flex-1 bg-screen">{body}</View>;
  }

  return (
    <View className="flex-1 bg-header">
      <AppBar
        title="T3 Code"
        titleContent={
          <WorkspaceBrandTitle
            accessibilityLabel={gt`T3 Code, Bots`}
            onOpenEnvironments={() => openSettings(navigation, "SettingsEnvironments")}
          />
        }
      />
      <ScreenContent surface="screen">{body}</ScreenContent>
    </View>
  );
}

import { useAtomValue } from "@effect/atom-react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { AsyncResult } from "effect/reactivity";
import { part, plural, useGT, useMessages } from "gt-react-native";
import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../components/ui/AppBar";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { useContentTopInset } from "../../components/ui/useBarInset";
import { relativeTime } from "../../lib/time";
import { mobilePreferencesAtom } from "../../state/preferences";
import { steadyNavigationThreadShellsAtom } from "../../state/threads";
import { WorkspaceBrandTitle } from "../layout/workspace/WorkspaceBrandTitle";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { useWorkspaceTabControls } from "../layout/workspace/WorkspaceTabsContext";
import { openSettings } from "../settings/settings-navigation";
import { BotAvatar } from "./BotAvatar";
import { botWorkspaceKey, indexBotsByWorkspace, type Bot } from "./bots";
import { useOpenBot } from "./useOpenBot";

const INITIAL_RECENT_LIMIT = 10;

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
  const preferences = useAtomValue(mobilePreferencesAtom);
  const allThreads = useAtomValue(steadyNavigationThreadShellsAtom);
  const [showAllRecent, setShowAllRecent] = useState(false);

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
    matched.sort((left, right) => right.timestamp.localeCompare(left.timestamp));
    return { chatCountByBotId: counts, recentThreads: matched };
  }, [allThreads, botByWorkspace]);

  const editBot = (bot: Bot | null) => {
    void navigation.navigate("BotEditor", bot ? { botId: bot.id } : {});
  };

  const openThread = (thread: EnvironmentThreadShell) => {
    selectDetail({
      name: "Thread",
      params: { environmentId: String(thread.environmentId), threadId: String(thread.id) },
    });
  };

  const visibleRecent = showAllRecent
    ? recentThreads
    : recentThreads.slice(0, INITIAL_RECENT_LIMIT);
  const hiddenCount = Math.max(0, recentThreads.length - visibleRecent.length);
  const bottomPadding = Math.max(insets.bottom + 24, workspace?.bottomClearance ?? 0, 24);

  const body = (
    <ScrollView
      className="flex-1"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingTop: Platform.OS === "ios" ? contentTopInset + 12 : 12,
        paddingBottom: bottomPadding,
        paddingHorizontal: props.sidebar ? 10 : 12,
      }}
    >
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

      <View className="mb-2 mt-5 flex-row items-center justify-between px-1.5">
        <Text className="text-xs font-t3-semibold uppercase tracking-wide text-foreground-muted">
          {gt({ context: "section header for recent bot threads" })`Recent bot chats`}
        </Text>
      </View>

      {recentThreads.length === 0 ? (
        <View className="mx-1.5 rounded-2xl border border-border-subtle bg-grouped-card px-4 py-5">
          <Text className="text-sm text-foreground-muted">
            {bots.length === 0
              ? gt`Create your first bot above to start chatting with a saved persona.`
              : gt`Tap any bot above to start a new chat.`}
          </Text>
        </View>
      ) : (
        <View className="mx-1.5 overflow-hidden rounded-2xl border border-border-subtle bg-grouped-card">
          {visibleRecent.map(({ thread, bot, timestamp }, index) => (
            <Pressable
              key={`${thread.environmentId}:${thread.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${thread.title}, ${bot.name}`}
              onPress={() => openThread(thread)}
              className={`flex-row items-center gap-3 px-3.5 py-3 active:bg-subtle ${
                index > 0 ? "border-t border-border-subtle" : ""
              }`}
            >
              <BotAvatar shape={bot.avatar} color={bot.color} size={28} />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-base font-t3-medium text-foreground" numberOfLines={1}>
                  {thread.title}
                </Text>
                <Text className="text-xs text-foreground-muted" numberOfLines={1}>
                  {bot.name}
                </Text>
              </View>
              <Text className="text-xs tabular-nums text-foreground-muted">
                {relativeTime(timestamp, undefined, m)}
              </Text>
            </Pressable>
          ))}
          {hiddenCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAllRecent(true)}
              className="flex-row items-center justify-center gap-1.5 border-t border-border-subtle py-3 active:bg-subtle"
            >
              <SymbolView name="chevron.down" size={13} className="text-foreground-muted" />
              <Text className="text-sm font-t3-medium text-foreground-muted">
                {gt`Show ${{ count: hiddenCount }} more`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </ScrollView>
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

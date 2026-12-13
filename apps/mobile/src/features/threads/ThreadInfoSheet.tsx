import { useAtomValue } from "@effect/atom-react";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { T, useGT, useLocale } from "gt-react-native";
import { Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../components/ui/AppBar";
import { Button } from "../../components/ui/Button";
import { AppText as Text } from "../../components/ui/AppText";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { scopedThreadKey } from "../../lib/scopedEntities";
import {
  getComposerDraftSnapshot,
  isComposerDraftEmpty,
  setComposerDraftText,
} from "../../state/use-composer-drafts";
import { useThreadShell } from "../../state/entities";
import { environmentServerConfigsAtom } from "../../state/server";
import { contextWarningLevel } from "./contextWarning";
import { useThreadContextWindow } from "./useThreadContextWindow";

type ThreadInfoTarget = {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
};

function InfoRow(props: {
  readonly label: string;
  readonly value: string;
  readonly first?: boolean;
}) {
  return (
    <View
      className={
        props.first
          ? "flex-row items-center justify-between gap-4 px-4 py-2.5"
          : "flex-row items-center justify-between gap-4 border-t border-border-subtle px-4 py-2.5"
      }
    >
      <Text className="text-sm text-foreground-muted">{props.label}</Text>
      <Text className="min-w-0 shrink text-sm font-t3-medium text-foreground" numberOfLines={1}>
        {props.value}
      </Text>
    </View>
  );
}

/** What a thread is running on and how full its context window is; opens from the thread title. */
export function ThreadInfoSheet({ route }: StaticScreenProps<ThreadInfoTarget>) {
  const gt = useGT();
  const locale = useLocale();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const target = route.params;
  const thread = useThreadShell(target);
  const configs = useAtomValue(environmentServerConfigsAtom);
  const { projection, snapshot } = useThreadContextWindow(target);
  const close = () => navigation.goBack();

  const selection = thread?.modelSelection ?? null;
  const provider =
    selection === null
      ? null
      : (configs
          .get(target.environmentId)
          ?.providers.find((entry) => entry.instanceId === selection.instanceId) ?? null);
  const number = new Intl.NumberFormat(locale);
  const count = (value: number | null | undefined) =>
    value === null || value === undefined ? null : number.format(value);
  const date = (value: unknown) =>
    new Date(
      DateTime.isDateTime(value) ? DateTime.toEpochMillis(value) : String(value),
    ).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const userMessages =
    projection?.visibleTurnItems.filter(({ item }) => item.type === "user_message").length ?? 0;
  const assistantMessages =
    projection?.visibleTurnItems.filter(({ item }) => item.type === "assistant_message").length ??
    0;
  const percent = snapshot?.usedPercentage ?? null;
  const warning = contextWarningLevel(percent);
  const canCompact =
    userMessages > 0 && provider?.slashCommands.some((command) => command.name === "compact");
  const draftKey = scopedThreadKey(target.environmentId, target.threadId);
  // The composer sends it: compaction can start a run, and the send path owns that.
  const composerBusy = !isComposerDraftEmpty(getComposerDraftSnapshot(draftKey));

  const rows: ReadonlyArray<readonly [string, string | null]> = [
    [
      gt`Provider`,
      provider === null
        ? (selection?.instanceId ?? null)
        : (provider.displayName ?? provider.instanceId),
    ],
    [
      gt`Model`,
      selection === null
        ? null
        : (provider?.models.find((model) => model.slug === selection.model)?.name ??
          selection.model),
    ],
    [gt`Context limit`, count(snapshot?.maxTokens)],
    [gt`Tokens used`, count(snapshot?.usedTokens)],
    [gt`Input tokens`, count(snapshot?.inputTokens)],
    [gt`Output tokens`, count(snapshot?.outputTokens)],
    [gt`Reasoning tokens`, count(snapshot?.reasoningOutputTokens)],
    [gt`Cached tokens`, count(snapshot?.cachedInputTokens)],
    [gt`Messages`, projection === null ? null : count(userMessages + assistantMessages)],
    [gt`User messages`, projection === null ? null : count(userMessages)],
    [gt`Assistant messages`, projection === null ? null : count(assistantMessages)],
    [gt`Session created`, projection === null ? null : date(projection.thread.createdAt)],
    [gt`Last activity`, thread === null ? null : date(thread.updatedAt)],
    [
      gt`Cost`,
      snapshot?.cost == null
        ? null
        : new Intl.NumberFormat(locale, {
            style: "currency",
            currency: snapshot.cost.currency,
          }).format(snapshot.cost.amount),
    ],
  ];
  const shownRows = rows.flatMap(([label, value]) => (value === null ? [] : [{ label, value }]));

  const content = (
    <ScrollView
      className="flex-1"
      contentInsetAdjustmentBehavior={Platform.OS === "ios" ? "automatic" : "never"}
      contentContainerClassName="gap-4 px-5 pt-4"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
    >
      <View className="gap-2 rounded-2xl bg-grouped-card px-4 py-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-sm font-t3-medium text-foreground">
            <T>Context</T>
          </Text>
          <Text className="text-sm text-foreground-muted">
            {percent !== null
              ? `${Math.round(percent)}%`
              : (count(snapshot?.usedTokens) ?? gt`None`)}
          </Text>
        </View>
        {percent !== null ? (
          <View className="h-1.5 overflow-hidden rounded-full bg-subtle-strong">
            <View
              className={
                warning === "critical"
                  ? "h-full rounded-full bg-danger"
                  : warning === "warn"
                    ? "h-full rounded-full bg-warning"
                    : "h-full rounded-full bg-primary"
              }
              style={{ width: `${Math.min(100, Math.max(2, percent))}%` }}
            />
          </View>
        ) : null}
        {canCompact ? (
          <Button
            size="compact"
            tone={warning === null ? "secondary" : "primary"}
            label={
              composerBusy ? gt`Empty the composer to compact` : gt`Put /compact in the composer`
            }
            disabled={composerBusy}
            onPress={() => {
              setComposerDraftText(draftKey, "/compact");
              close();
            }}
          />
        ) : null}
      </View>
      <View className="overflow-hidden rounded-2xl bg-grouped-card">
        {shownRows.map((row, index) => (
          <InfoRow key={row.label} label={row.label} value={row.value} first={index === 0} />
        ))}
      </View>
    </ScrollView>
  );
  const title = thread?.title ?? gt`Thread`;
  return Platform.OS === "ios" ? (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader presentation="native" title={title} onClose={close} />
      {content}
    </View>
  ) : (
    <View collapsable={false} className="flex-1 bg-header">
      <AppBar sheet title={title} hideBottomBorder onBack={close} />
      <ScreenContent>{content}</ScreenContent>
    </View>
  );
}

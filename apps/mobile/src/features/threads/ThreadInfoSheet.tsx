import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { providerClients } from "@t3tools/client-runtime/provider-clients";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { formatTokens } from "@t3tools/shared/usageFormat";
import { collectProviderUsageLimits } from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import * as DateTime from "effect/DateTime";
import { T, useGT, useLocale, useMessages } from "gt-react-native";
import { use, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { useNowMinuteMs } from "../../lib/clock";
import { cn } from "../../lib/cn";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { NativeStackScreenOptions } from "../../native/StackHeader";
import { useThreadShell } from "../../state/entities";
import { environmentServerConfigsAtom } from "../../state/server";
import {
  getComposerDraftSnapshot,
  isComposerDraftEmpty,
  setComposerDraftText,
} from "../../state/use-composer-drafts";
import { AccountLimits, ResetCredits } from "../usage/UsageLimitsSection";
import { refreshEnvironmentLimits } from "../usage/usageLimitsRefresh";
import { computeCacheHitPercent } from "./ComposerContextMeter";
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

function MetricTile(props: {
  readonly label: string;
  readonly value: string;
  readonly accent?: "success";
}) {
  return (
    <View className="min-w-0 flex-1 rounded-xl border border-border-subtle bg-subtle px-3 py-2">
      <Text className="text-2xs text-foreground-muted" numberOfLines={1}>
        {props.label}
      </Text>
      <Text
        className={cn(
          "mt-0.5 text-sm font-t3-semibold tabular-nums",
          props.accent === "success" ? "text-emerald-500" : "text-foreground",
        )}
        numberOfLines={1}
      >
        {props.value}
      </Text>
    </View>
  );
}

/** Thread context window, token/cache/cost metrics, live provider quota, and thread details. */
export function ThreadInfoSheet({ route }: StaticScreenProps<ThreadInfoTarget>) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const registry = use(RegistryContext);
  const target = route.params;
  const thread = useThreadShell(target);
  const configs = useAtomValue(environmentServerConfigsAtom);
  const { projection, snapshot } = useThreadContextWindow(target);
  const now = useNowMinuteMs(true);
  const [refreshingLimits, setRefreshingLimits] = useState(false);
  const close = () => navigation.goBack();

  const serverConfig = configs.get(target.environmentId) ?? null;
  const selection = thread?.modelSelection ?? null;
  const provider =
    selection === null
      ? null
      : (serverConfig?.providers.find((entry) => entry.instanceId === selection.instanceId) ??
        null);
  const activeProviderThread =
    projection?.providerThreads.find(
      (entry) => entry.id === projection.thread.activeProviderThreadId,
    ) ?? null;
  const threadUsageFallback = activeProviderThread?.contextUsage ?? null;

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
  const totalMessages = userMessages + assistantMessages;
  const percent = snapshot?.usedPercentage ?? null;
  const warning = contextWarningLevel(percent);
  const canCompact =
    userMessages > 0 && provider?.slashCommands.some((command) => command.name === "compact");
  const draftKey = scopedThreadKey(target.environmentId, target.threadId);
  // The composer sends it: compaction can start a run, and the send path owns that.
  const composerBusy = !isComposerDraftEmpty(getComposerDraftSnapshot(draftKey));

  const inputTokens = snapshot?.inputTokens ?? threadUsageFallback?.inputTokens ?? null;
  const outputTokens = snapshot?.outputTokens ?? threadUsageFallback?.outputTokens ?? null;
  const tokensTileValue =
    inputTokens !== null && outputTokens !== null
      ? `${formatTokens(inputTokens, locale)}↑ ${formatTokens(outputTokens, locale)}↓`
      : inputTokens !== null
        ? `${formatTokens(inputTokens, locale)}↑`
        : outputTokens !== null
          ? `${formatTokens(outputTokens, locale)}↓`
          : null;
  const cachePercent = computeCacheHitPercent(snapshot);
  const cost = snapshot?.cost ?? threadUsageFallback?.cost ?? null;
  const costValue =
    cost == null
      ? null
      : new Intl.NumberFormat(locale, {
          style: "currency",
          currency: cost.currency,
          maximumFractionDigits: cost.amount < 1 ? 3 : 2,
        }).format(cost.amount);

  const usedFormatted = snapshot !== null ? formatTokens(snapshot.usedTokens, locale) : null;
  const remainingFormatted =
    snapshot?.remainingTokens != null ? formatTokens(snapshot.remainingTokens, locale) : null;
  const maxFormatted =
    snapshot?.maxTokens != null && snapshot.maxTokens > 0
      ? formatTokens(snapshot.maxTokens, locale)
      : null;

  const metricTiles: Array<{
    readonly key: string;
    readonly label: string;
    readonly value: string;
    readonly accent?: "success";
  }> = [];
  if (tokensTileValue !== null) {
    metricTiles.push({ key: "tokens", label: gt`Tokens`, value: tokensTileValue });
  } else if (usedFormatted !== null) {
    metricTiles.push({ key: "used", label: gt`Used`, value: usedFormatted });
  }
  if (cachePercent !== null) {
    metricTiles.push({
      key: "cache",
      label: gt`Cache`,
      value: `${cachePercent}%`,
      accent: "success",
    });
  } else if (remainingFormatted !== null) {
    metricTiles.push({ key: "left", label: gt`Left`, value: remainingFormatted });
  }
  if (costValue !== null) {
    metricTiles.push({ key: "cost", label: gt`Cost`, value: costValue });
  } else if (projection !== null) {
    metricTiles.push({ key: "messages", label: gt`Messages`, value: number.format(totalMessages) });
  }

  const usageLimitsReport =
    selection !== null && serverConfig !== null
      ? collectProviderUsageLimits(
          selection.instanceId,
          serverConfig.providers,
          serverConfig.usageLimitSources ?? [],
          now,
          selection.model,
        )
      : null;
  // Show only the account backing this thread, not every sibling instance of the same driver.
  const activeAccount =
    usageLimitsReport === null
      ? null
      : (usageLimitsReport.accounts.find((entry) => entry.instanceId === selection?.instanceId) ??
        usageLimitsReport.accounts[0] ??
        null);

  const handleRefreshLimits = () => {
    if (refreshingLimits) return;
    setRefreshingLimits(true);
    void refreshEnvironmentLimits(registry, target.environmentId).finally(() =>
      setRefreshingLimits(false),
    );
  };

  const refreshLimitsButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={gt`Refresh usage limits`}
      accessibilityState={{ busy: refreshingLimits, disabled: refreshingLimits }}
      disabled={refreshingLimits}
      hitSlop={10}
      onPress={handleRefreshLimits}
      className="flex-row items-center gap-1 rounded-full px-2 py-1 active:opacity-60"
    >
      {refreshingLimits ? (
        <AppActivityIndicator size="small" colorClassName="accent-icon-muted" />
      ) : (
        <SymbolView
          name="arrow.clockwise"
          size={13}
          tintColorClassName="accent-icon-muted"
          type="monochrome"
        />
      )}
      <Text className="text-xs text-foreground-muted">
        <T>Refresh</T>
      </Text>
    </Pressable>
  );

  const updatedAgoLabel = (checkedAt: string): string | null => {
    const parsed = Date.parse(checkedAt);
    if (!Number.isFinite(parsed)) return null;
    const elapsedMs = Math.max(0, now - parsed);
    if (elapsedMs < 60_000) return gt`Updated just now`;
    const duration = formatDuration(elapsedMs, m);
    return gt`Updated ${{ duration }} ago`;
  };

  const detailRows: ReadonlyArray<readonly [string, string | null]> = [
    [gt`Thread`, thread?.title ?? null],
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
    [gt`Reasoning tokens`, count(snapshot?.reasoningOutputTokens)],
    [
      gt`Messages`,
      projection === null
        ? null
        : `${number.format(totalMessages)} (${number.format(userMessages)} / ${number.format(assistantMessages)})`,
    ],
    [gt`Session created`, projection === null ? null : date(projection.thread.createdAt)],
    [gt`Last activity`, thread === null ? null : date(thread.updatedAt)],
  ];
  const shownRows = detailRows.flatMap(([label, value]) =>
    value === null ? [] : [{ label, value }],
  );

  const activeAccountDriverLabel = activeAccount
    ? (providerClients.get(activeAccount.driver)?.label ?? activeAccount.driver)
    : null;
  const activeAccountResetCreditInput = activeAccount
    ? (activeAccount.resetCreditInput ??
      (activeAccount.instanceId ? { instanceId: activeAccount.instanceId } : undefined))
    : undefined;
  const activeAccountUpdated = activeAccount
    ? updatedAgoLabel(activeAccount.limits.checkedAt)
    : null;
  const activeAccountFootLabel =
    provider?.displayName?.trim() ||
    (activeAccount && String(activeAccount.instanceId ?? "") !== String(activeAccount.driver)
      ? activeAccount.instanceId
      : activeAccount?.plan) ||
    null;

  const content = (
    <ScrollView
      className="flex-1"
      contentInsetAdjustmentBehavior={Platform.OS === "ios" ? "automatic" : "never"}
      contentContainerClassName="gap-4 px-5 pt-2"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
    >
      <View className="gap-3 rounded-2xl bg-grouped-card p-4">
        <View className="flex-row items-baseline justify-between gap-3">
          <Text
            className={cn(
              "text-xl font-t3-semibold tabular-nums",
              warning === "critical"
                ? "text-danger-foreground"
                : warning === "warn"
                  ? "text-warning-foreground"
                  : "text-foreground",
            )}
          >
            {percent !== null
              ? gt`${{ percent: Math.round(percent) }}% used`
              : usedFormatted !== null
                ? gt`${{ tokens: usedFormatted }} tokens`
                : gt`No context usage yet`}
          </Text>
          {usedFormatted !== null && maxFormatted !== null ? (
            <Text className="text-xs tabular-nums text-foreground-muted">
              {gt`${{ used: usedFormatted }} / ${{ max: maxFormatted }} tokens`}
            </Text>
          ) : null}
        </View>
        {percent !== null ? (
          <View className="h-2 overflow-hidden rounded-full bg-subtle-strong">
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
        {metricTiles.length > 0 ? (
          <View className="flex-row gap-2">
            {metricTiles.map((tile) => (
              <MetricTile
                key={tile.key}
                label={tile.label}
                value={tile.value}
                accent={tile.accent}
              />
            ))}
          </View>
        ) : null}
        {canCompact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: composerBusy }}
            disabled={composerBusy}
            onPress={() => {
              setComposerDraftText(draftKey, "/compact");
              close();
            }}
            className={cn(
              "w-full items-center justify-center rounded-xl border py-2.5 active:opacity-75 disabled:opacity-50",
              warning === null ? "border-border-subtle bg-subtle" : "border-primary bg-primary",
            )}
          >
            <Text
              className={cn(
                "text-sm font-t3-semibold",
                warning === null ? "text-foreground" : "text-primary-foreground",
              )}
            >
              {composerBusy ? gt`Empty the composer to compact` : gt`Put /compact in the composer`}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {activeAccount !== null && activeAccountDriverLabel !== null ? (
        <View className="overflow-hidden rounded-2xl bg-grouped-card">
          <AccountLimits
            dense
            first
            driver={activeAccount.driver}
            accentColor={activeAccount.accentColor}
            label={activeAccountDriverLabel}
            instanceLabel={activeAccountDriverLabel}
            detail={activeAccount.plan}
            limits={activeAccount.limits}
            now={now}
            trailing={refreshLimitsButton}
            footer={
              <View className="gap-2">
                {activeAccountResetCreditInput && activeAccount.limits.resetCredits ? (
                  <ResetCredits
                    dense
                    environmentId={target.environmentId}
                    input={activeAccountResetCreditInput}
                    credits={activeAccount.limits.resetCredits}
                    now={now}
                  />
                ) : null}
                {activeAccountFootLabel || activeAccountUpdated ? (
                  <View className="flex-row items-center justify-between gap-3 border-t border-border-subtle pt-2">
                    <Text
                      className="min-w-0 shrink text-xs text-foreground-tertiary"
                      numberOfLines={1}
                    >
                      {activeAccountFootLabel ?? ""}
                    </Text>
                    <Text className="shrink-0 text-xs text-foreground-tertiary">
                      {activeAccountUpdated ?? ""}
                    </Text>
                  </View>
                ) : null}
              </View>
            }
          />
          {usageLimitsReport?.notices.map((notice) => (
            <Text
              key={notice}
              className="border-t border-border-subtle px-4 py-3 text-xs text-foreground-muted"
            >
              {notice}
            </Text>
          ))}
        </View>
      ) : null}

      <View className="gap-1.5">
        <Text className="px-1 text-xs font-t3-medium text-foreground-muted">
          <T>Thread details</T>
        </Text>
        <View className="overflow-hidden rounded-2xl bg-grouped-card">
          {shownRows.map((row, index) => (
            <InfoRow key={row.label} label={row.label} value={row.value} first={index === 0} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
  const title = gt`Context & Usage`;
  return Platform.OS === "ios" ? (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader presentation="native" title={title} onClose={close} />
      {content}
    </View>
  ) : (
    <View collapsable={false} className="flex-1 bg-sheet">
      <NativeStackScreenOptions options={{ headerShown: false }} />
      <View className="flex-row items-center justify-between px-5 pb-2 pt-3">
        <Text className="text-lg font-t3-semibold text-foreground">{title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={gt`Close`}
          hitSlop={10}
          onPress={close}
          className="size-8 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView
            name="xmark"
            size={16}
            tintColorClassName="accent-icon-muted"
            type="monochrome"
          />
        </Pressable>
      </View>
      {content}
    </View>
  );
}

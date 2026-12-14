import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { formatTokens } from "@t3tools/shared/usageFormat";
import { useGT, useLocale } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { contextWarningLevel } from "./contextWarning";

const METER_BAR_HEIGHTS = [5, 7.5, 10, 12.5] as const;

export function contextMeterLitBars(
  usedPercentage: number | null,
  usedTokens: number | null,
): number {
  if (usedPercentage !== null) {
    if (usedPercentage >= 85) return 4;
    if (usedPercentage >= 55) return 3;
    if (usedPercentage >= 25) return 2;
    return usedPercentage > 0 ? 1 : 0;
  }
  return usedTokens !== null && usedTokens > 0 ? 1 : 0;
}

export function computeCacheHitPercent(snapshot: ContextWindowSnapshot | null): number | null {
  if (snapshot === null) return null;
  const cached = snapshot.lastCachedInputTokens ?? snapshot.cachedInputTokens;
  const input = snapshot.lastInputTokens ?? snapshot.inputTokens;
  if (cached == null || cached <= 0) return null;
  if (input == null || input <= 0) return null;
  // Some providers report inputTokens excluding cached reads; keep the ratio bounded to 100%.
  const denominator = cached > input ? input + cached : input;
  return Math.min(100, Math.round((cached / denominator) * 100));
}

export function ComposerContextMeter(props: {
  readonly snapshot: ContextWindowSnapshot | null;
  readonly onPress: () => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { snapshot } = props;
  if (snapshot === null) return null;

  const percent = snapshot.usedPercentage;
  const usedTokens = snapshot.usedTokens;
  if (percent === null && usedTokens <= 0) return null;

  const roundedPercent = percent !== null ? Math.round(percent) : null;
  const warning = contextWarningLevel(percent);
  const litBars = contextMeterLitBars(percent, usedTokens);
  const label = roundedPercent !== null ? `${roundedPercent}%` : formatTokens(usedTokens, locale);
  const litBarClass =
    warning === "critical" ? "bg-danger" : warning === "warn" ? "bg-warning" : "bg-primary";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        roundedPercent !== null
          ? gt`Context window, ${{ percent: roundedPercent }}% used`
          : gt`Context window, ${{ tokens: label }} tokens used`
      }
      onPress={props.onPress}
      className="h-[38px] shrink-0 flex-row items-center gap-1.5 rounded-full border border-composer-border bg-composer-surface px-2.5 active:opacity-70"
    >
      <View className="flex-row items-end gap-[2px]" style={{ height: 13 }}>
        {METER_BAR_HEIGHTS.map((height, index) => (
          <View
            key={height}
            className={cn(
              "w-[3px] rounded-full",
              index < litBars ? litBarClass : "bg-subtle-strong",
            )}
            style={{ height }}
          />
        ))}
      </View>
      <Text
        className={cn(
          "text-xs font-t3-semibold tabular-nums",
          warning === "critical"
            ? "text-danger-foreground"
            : warning === "warn"
              ? "text-warning-foreground"
              : "text-foreground",
        )}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

import { useGT } from "gt-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";

export type ReasoningSliderChoice = {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
};

export type ReasoningSliderRowProps = {
  readonly label: string;
  readonly choices: ReadonlyArray<ReasoningSliderChoice>;
  readonly currentId: string | undefined;
  /** Overrides the displayed value label (e.g. "Ultrathink" when set via prompt). */
  readonly valueLabelOverride?: string;
  /** Disables interaction when "ultrathink" is hardcoded inside the prompt body. */
  readonly lockedByPrompt?: boolean;
  readonly onSelect: (id: string) => void;
  readonly isLast?: boolean;
};

export function clampSliderIndex(raw: number, count: number): number {
  if (count <= 1) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(raw)));
}

export function resolveCurrentSliderIndex(
  choices: ReadonlyArray<ReasoningSliderChoice>,
  currentId: string | undefined,
): number {
  if (choices.length === 0) return 0;
  if (currentId !== undefined) {
    const found = choices.findIndex((choice) => choice.id === currentId);
    if (found >= 0) return found;
  }
  return 0;
}

export function ReasoningSliderFrame(props: {
  readonly label: string;
  readonly valueLabel: string;
  readonly choices: ReadonlyArray<ReasoningSliderChoice>;
  readonly displayedIndex: number;
  readonly lockedByPrompt?: boolean;
  readonly isLast?: boolean;
  readonly onSelectIndex: (index: number) => void;
  readonly slider: ReactNode;
}) {
  const gt = useGT();
  const showAllTickLabels = props.choices.length <= 4;
  const endpointChoices =
    props.choices.length >= 2
      ? [
          { choice: props.choices[0]!, index: 0 },
          { choice: props.choices[props.choices.length - 1]!, index: props.choices.length - 1 },
        ]
      : [];
  const tickItems = showAllTickLabels
    ? props.choices.map((choice, index) => ({ choice, index }))
    : endpointChoices;

  return (
    <View
      className={cn(
        "bg-grouped-card px-4 pb-3 pt-2.5",
        !props.isLast && "border-b border-border-subtle",
        props.lockedByPrompt && "opacity-60",
      )}
    >
      <View className="flex-row items-center justify-between gap-2">
        <Text className="min-w-0 shrink text-sm font-t3-medium text-foreground" numberOfLines={1}>
          {props.label}
        </Text>
        <Text className="text-sm font-t3-semibold text-primary-text" numberOfLines={1}>
          {props.valueLabel}
        </Text>
      </View>

      {props.slider}

      {props.lockedByPrompt ? (
        <Text className="text-xs text-foreground-muted">
          {gt`Remove "ultrathink" from your prompt to change this.`}
        </Text>
      ) : (
        <View className="flex-row items-center justify-between gap-1">
          {tickItems.map(({ choice, index }) => {
            const active = index === props.displayedIndex;
            return (
              <Pressable
                key={choice.id}
                accessibilityRole="button"
                accessibilityLabel={`${props.label}: ${choice.label}`}
                accessibilityState={{ selected: active }}
                hitSlop={6}
                onPress={() => props.onSelectIndex(index)}
                className="py-0.5 active:opacity-70"
              >
                <Text
                  className={cn(
                    "text-2xs",
                    active ? "font-t3-medium text-foreground" : "text-foreground-muted",
                  )}
                  numberOfLines={1}
                >
                  {choice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

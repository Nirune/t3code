import { Slider } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { View } from "react-native";

import { NativeThemeHost } from "../../components/ui/NativeThemeHost.android";
import { useControlTheme } from "../../components/ui/useControlTheme";
import {
  clampSliderIndex,
  ReasoningSliderFrame,
  resolveCurrentSliderIndex,
  type ReasoningSliderRowProps,
} from "./ThreadSettingsReasoningSlider.shared";

export type {
  ReasoningSliderChoice,
  ReasoningSliderRowProps,
} from "./ThreadSettingsReasoningSlider.shared";

export function ThreadSettingsReasoningSliderRow(props: ReasoningSliderRowProps) {
  const { colors } = useControlTheme();
  const count = props.choices.length;
  const maxIndex = Math.max(0, count - 1);
  const currentIndex = resolveCurrentSliderIndex(props.choices, props.currentId);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const draftIndex = useRef<number | null>(null);

  const displayedIndex = clampSliderIndex(dragIndex ?? currentIndex, count);
  const displayedChoice = props.choices[displayedIndex];
  const valueLabel =
    dragIndex !== null
      ? (displayedChoice?.label ?? "")
      : (props.valueLabelOverride ?? displayedChoice?.label ?? "");

  const commitIndex = (index: number) => {
    if (props.lockedByPrompt) return;
    const clamped = clampSliderIndex(index, count);
    const choice = props.choices[clamped];
    if (!choice) return;
    if (choice.id === props.currentId && !props.valueLabelOverride) return;
    void Haptics.selectionAsync().catch(() => undefined);
    props.onSelect(choice.id);
  };

  return (
    <ReasoningSliderFrame
      label={props.label}
      valueLabel={valueLabel}
      choices={props.choices}
      displayedIndex={displayedIndex}
      lockedByPrompt={props.lockedByPrompt}
      isLast={props.isLast}
      onSelectIndex={commitIndex}
      slider={
        <View
          accessible
          accessibilityLabel={props.label}
          accessibilityRole="adjustable"
          accessibilityState={{ disabled: Boolean(props.lockedByPrompt) }}
          accessibilityValue={{
            min: 0,
            max: maxIndex,
            now: displayedIndex,
            text: valueLabel,
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === "increment") commitIndex(displayedIndex + 1);
            else if (nativeEvent.actionName === "decrement") commitIndex(displayedIndex - 1);
          }}
        >
          <View importantForAccessibility="no-hide-descendants">
            <NativeThemeHost key={`${props.label}:${count}`} style={{ height: 42, width: "100%" }}>
              <Slider
                min={0}
                max={maxIndex}
                value={displayedIndex}
                steps={Math.max(0, count - 2)}
                enabled={!props.lockedByPrompt}
                modifiers={[fillMaxWidth()]}
                colors={{
                  thumbColor: colors["--color-primary"],
                  activeTrackColor: colors["--color-primary"],
                  inactiveTrackColor: colors["--color-secondary"],
                }}
                onValueChange={(raw) => {
                  const snapped = clampSliderIndex(raw, count);
                  if (snapped !== draftIndex.current) {
                    draftIndex.current = snapped;
                    setDragIndex(snapped);
                    void Haptics.selectionAsync().catch(() => undefined);
                  }
                }}
                onValueChangeFinished={() => {
                  const next = draftIndex.current;
                  draftIndex.current = null;
                  setDragIndex(null);
                  if (next !== null) commitIndex(next);
                }}
              />
            </NativeThemeHost>
          </View>
        </View>
      }
    />
  );
}
